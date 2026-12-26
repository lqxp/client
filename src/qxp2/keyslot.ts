/**
 * Key slots of the local vault ("Secrets locaux").
 *
 * Each account of this browser has its own data key (DEK, AES-256-GCM) that
 * seals its state. The slot says how the DEK is obtained:
 *
 *   device  a non-extractable WebCrypto key kept in IndexedDB (no user
 *           secret: protects against copies of the files and other origins,
 *           not against someone using this browser profile);
 *   sealed  the DEK is wrapped by one or more key-encryption keys, any of
 *           which opens it: a passphrase (Argon2id, m = 64 MiB) and/or a
 *           WebAuthn credential with the PRF extension (HKDF-SHA-256 of the
 *           authenticator's PRF output). Nothing that opens the DEK is
 *           stored.
 *
 * Crypto: WebCrypto (AES-GCM, HKDF) and Argon2id from `hash-wasm`; nothing
 * hand-rolled. Every wrap binds the account id, the slot version and the
 * wrap kind in its AAD, so a wrap cannot be moved to another account or
 * relabelled.
 *
 * Persisted shape (IndexedDB structured clone), versioned by `v`:
 *   v1 { v: 1, mode: "device", key: CryptoKey }
 *   v1 { v: 1, mode: "sealed", wraps: Wrap[], failures, maxFailures }
 * `decodeSlot` reads every version this build knows and refuses the rest.
 */

import { argon2id } from "hash-wasm";
import { acceptablePassphrase } from "./passphrase";

export const SLOT_VERSION = 1;

/** Argon2id parameters of new passphrase wraps (stored per wrap, so they can change later). */
export const ARGON2_DEFAULTS = { memoryKiB: 64 * 1024, iterations: 3, parallelism: 1 } as const;
/** Bounds accepted when reading a stored wrap (a tampered slot cannot ask for 4 GiB). */
const ARGON2_BOUNDS = { minMemoryKiB: 8 * 1024, maxMemoryKiB: 1024 * 1024, maxIterations: 16, maxParallelism: 8 } as const;

const DEK_LENGTH = 32;
const IV_LENGTH = 12;
const SALT_LENGTH = 16;
const PRF_SALT_LENGTH = 32;
const MAX_CREDENTIAL_ID = 1024;
const encoder = new TextEncoder();

export interface Argon2Params {
  memoryKiB: number;
  iterations: number;
  parallelism: number;
  salt: Uint8Array;
}

/**
 * `check`: SHA-256 of the wrap's other stored bytes. It tells a wrap damaged
 * on disk from a wrong secret, which look the same to AES-GCM; it says nothing
 * those bytes do not. Written with the wrap, or once the wrap itself has just
 * opened (absent from wraps older than it), and never again: a check made from
 * bytes nothing opened would vouch for damage.
 */
export type Wrap = { check?: Uint8Array } & (
  | { kind: "passphrase"; kdf: Argon2Params; sealed: Uint8Array }
  | { kind: "webauthn"; credentialId: Uint8Array; prfSalt: Uint8Array; sealed: Uint8Array }
);

export type WrapKind = Wrap["kind"];

export type KeySlot =
  | { v: 1; mode: "device"; key: CryptoKey }
  | {
      v: 1;
      mode: "sealed";
      wraps: Wrap[];
      /** Wrong unlock attempts since the last success (app-enforced limit, honest wording in the UI). */
      failures: number;
      /** Erase the account after this many wrong attempts in a row; `null`: never. */
      maxFailures: number | null;
    };

export class SlotError extends Error {
  constructor(readonly reason: "format" | "newer" | "credentials" | "noWrap" | "noPassphrase" | "weakPassphrase") {
    super(`keyslot: ${reason}`);
    this.name = "SlotError";
  }
}

/** A fresh non-extractable device key (mode `device`). */
export function newDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** A fresh random data key, as bytes (kept by the worker while unlocked, to add or remove wraps). */
export function newDek(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(DEK_LENGTH));
}

/** The DEK as a non-extractable key for sealing the state. */
export async function importDek(dek: Uint8Array): Promise<CryptoKey> {
  if (dek.length !== DEK_LENGTH) throw new SlotError("format");
  return crypto.subtle.importKey("raw", new Uint8Array(dek), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function aad(accountId: string, kind: WrapKind): Uint8Array<ArrayBuffer> {
  return encoder.encode(`qxp-store/slot/v${SLOT_VERSION}/${kind}/${accountId}`);
}

async function passphraseKek(passphrase: string, kdf: Argon2Params): Promise<CryptoKey> {
  const raw = await argon2id({
    password: encoder.encode(passphrase.normalize("NFKC")),
    salt: kdf.salt,
    iterations: kdf.iterations,
    parallelism: kdf.parallelism,
    memorySize: kdf.memoryKiB,
    hashLength: 32,
    outputType: "binary"
  });
  try {
    return await crypto.subtle.importKey("raw", new Uint8Array(raw), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  } finally {
    raw.fill(0);
  }
}

async function prfKek(secret: Uint8Array, prfSalt: Uint8Array): Promise<CryptoKey> {
  if (secret.length < 32) throw new SlotError("credentials");
  const base = await crypto.subtle.importKey("raw", new Uint8Array(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(prfSalt), info: encoder.encode("qxp-store/kek/webauthn-prf/v1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function seal(kek: CryptoKey, accountId: string, kind: WrapKind, dek: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(accountId, kind) }, kek, new Uint8Array(dek)));
  const out = new Uint8Array(IV_LENGTH + ct.length);
  out.set(iv);
  out.set(ct, IV_LENGTH);
  return out;
}

async function unseal(kek: CryptoKey, accountId: string, kind: WrapKind, sealed: Uint8Array): Promise<Uint8Array> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(sealed.subarray(0, IV_LENGTH)), additionalData: aad(accountId, kind) },
      kek,
      new Uint8Array(sealed.subarray(IV_LENGTH))
    );
    const dek = new Uint8Array(plain);
    if (dek.length !== DEK_LENGTH) throw new SlotError("format");
    return dek;
  } catch (error) {
    if (error instanceof SlotError) throw error;
    throw new SlotError("credentials");
  }
}

async function digestOf(wrap: Wrap): Promise<Uint8Array> {
  // Every field but the numbers has a fixed length, or comes last.
  const parts =
    wrap.kind === "passphrase"
      ? [encoder.encode(`${wrap.kdf.memoryKiB},${wrap.kdf.iterations},${wrap.kdf.parallelism},`), wrap.sealed, wrap.kdf.salt]
      : [wrap.sealed, wrap.prfSalt, wrap.credentialId];
  return new Uint8Array(await crypto.subtle.digest("SHA-256", await new Blob(parts.map((p) => new Uint8Array(p))).arrayBuffer()));
}

/** For a wrap just sealed, or just opened. */
export async function withCheck(wrap: Wrap): Promise<Wrap> {
  return { ...wrap, check: await digestOf(wrap) };
}

/** `SlotError("format")` when every wrap `kind` could open is damaged. */
export async function requireIntact(wraps: readonly Wrap[], kind: WrapKind): Promise<void> {
  const candidates = wraps.filter((w) => w.kind === kind);
  const intact = await Promise.all(candidates.map(async (w) => !w.check || w.check.join() === (await digestOf(w)).join()));
  if (candidates.length && !intact.includes(true)) throw new SlotError("format");
}

/** Wraps `dek` under a passphrase (refuses a passphrase below the floor). */
export async function passphraseWrap(accountId: string, dek: Uint8Array, passphrase: string, params: Omit<Argon2Params, "salt"> = ARGON2_DEFAULTS): Promise<Wrap> {
  if (!acceptablePassphrase(passphrase)) throw new SlotError("weakPassphrase");
  const kdf: Argon2Params = { ...params, salt: crypto.getRandomValues(new Uint8Array(SALT_LENGTH)) };
  return withCheck({ kind: "passphrase", kdf, sealed: await seal(await passphraseKek(passphrase, kdf), accountId, "passphrase", dek) });
}

/** Wraps `dek` under the PRF output of a WebAuthn credential evaluated at `prfSalt`. */
export async function webauthnWrap(accountId: string, dek: Uint8Array, credentialId: Uint8Array, prfSalt: Uint8Array, secret: Uint8Array): Promise<Wrap> {
  if (credentialId.length < 1 || credentialId.length > MAX_CREDENTIAL_ID || prfSalt.length !== PRF_SALT_LENGTH) throw new SlotError("format");
  return withCheck({
    kind: "webauthn",
    credentialId: new Uint8Array(credentialId),
    prfSalt: new Uint8Array(prfSalt),
    sealed: await seal(await prfKek(secret, prfSalt), accountId, "webauthn", dek)
  });
}

/** What the user presents to open a sealed slot. */
export type Unlock = { kind: "passphrase"; passphrase: string } | { kind: "webauthn"; secret: Uint8Array };

/** The DEK, and the wrap of the matching kind that opened it; `SlotError("credentials")` when wrong. */
export async function openWraps(accountId: string, wraps: readonly Wrap[], unlock: Unlock): Promise<{ dek: Uint8Array; wrap: Wrap }> {
  const candidates = wraps.filter((w) => w.kind === unlock.kind);
  if (!candidates.length) throw new SlotError("noWrap");
  for (const wrap of candidates) {
    try {
      if (wrap.kind === "passphrase" && unlock.kind === "passphrase") return { dek: await unseal(await passphraseKek(unlock.passphrase, wrap.kdf), accountId, "passphrase", wrap.sealed), wrap };
      if (wrap.kind === "webauthn" && unlock.kind === "webauthn") return { dek: await unseal(await prfKek(unlock.secret, wrap.prfSalt), accountId, "webauthn", wrap.sealed), wrap };
    } catch (error) {
      if (!(error instanceof SlotError) || error.reason !== "credentials") throw error;
    }
  }
  throw new SlotError("credentials");
}

export function newPrfSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(PRF_SALT_LENGTH));
}

type Fields = { readonly [key: string]: unknown };

function isFields(value: unknown): value is Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function bytes(value: unknown, min: number, max: number): Uint8Array {
  const out = value instanceof Uint8Array ? new Uint8Array(value) : value instanceof ArrayBuffer ? new Uint8Array(value) : null;
  if (!out || out.length < min || out.length > max) throw new SlotError("format");
  return out;
}

function int(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) throw new SlotError("format");
  return value;
}

function decodeWrap(value: unknown): Wrap {
  if (!isFields(value)) throw new SlotError("format");
  const sealed = bytes(value["sealed"], IV_LENGTH + DEK_LENGTH + 16, IV_LENGTH + DEK_LENGTH + 16);
  const check = value["check"] === undefined ? {} : { check: bytes(value["check"], 32, 32) };
  if (value["kind"] === "passphrase") {
    const kdf = value["kdf"];
    if (!isFields(kdf)) throw new SlotError("format");
    return {
      kind: "passphrase",
      ...check,
      sealed,
      kdf: {
        memoryKiB: int(kdf["memoryKiB"], ARGON2_BOUNDS.minMemoryKiB, ARGON2_BOUNDS.maxMemoryKiB),
        iterations: int(kdf["iterations"], 1, ARGON2_BOUNDS.maxIterations),
        parallelism: int(kdf["parallelism"], 1, ARGON2_BOUNDS.maxParallelism),
        salt: bytes(kdf["salt"], SALT_LENGTH, 64)
      }
    };
  }
  if (value["kind"] === "webauthn") {
    return {
      kind: "webauthn",
      ...check,
      sealed,
      credentialId: bytes(value["credentialId"], 1, MAX_CREDENTIAL_ID),
      prfSalt: bytes(value["prfSalt"], PRF_SALT_LENGTH, PRF_SALT_LENGTH)
    };
  }
  throw new SlotError("format");
}

function isCryptoKey(value: unknown): value is CryptoKey {
  return typeof CryptoKey === "function" && value instanceof CryptoKey;
}

/** A stored slot of any known version; `SlotError("newer")` for one of a later version of the app, else `SlotError("format")`. */
export function decodeSlot(value: unknown): KeySlot {
  if (!isFields(value)) throw new SlotError("format");
  if (value["v"] !== SLOT_VERSION) throw new SlotError(typeof value["v"] === "number" && value["v"] > SLOT_VERSION ? "newer" : "format");
  if (value["mode"] === "device") {
    const key = value["key"];
    if (!isCryptoKey(key)) throw new SlotError("format");
    return { v: 1, mode: "device", key };
  }
  if (value["mode"] === "sealed") {
    const wraps = value["wraps"];
    if (!Array.isArray(wraps) || wraps.length < 1 || wraps.length > 8) throw new SlotError("format");
    const max = value["maxFailures"];
    return {
      v: 1,
      mode: "sealed",
      wraps: wraps.map(decodeWrap),
      failures: int(value["failures"], 0, 1_000_000),
      maxFailures: max === null ? null : int(max, 3, 100)
    };
  }
  throw new SlotError("format");
}

/** Allowed values of the "erase after N wrong attempts" setting. */
export const MAX_FAILURE_CHOICES = [5, 10, 20] as const;
