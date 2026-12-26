/**
 * Encrypted local vault of the qxp.2 client (IndexedDB `qxp-store`).
 * The client state (MLS secrets, identity key, session key, tokens)
 * is stored encrypted with AES-256-GCM (WebCrypto) under a non-extractable
 * key that never leaves the browser's key store.
 *
 * Limit: the key lives in the same browser profile
 * as the data; this protects against copies of the IndexedDB files and
 * against other origins, not against code running in this origin.
 *
 * State record: format(1)=1 ‖ iv(12) ‖ AES-GCM(envelope,
 *   aad "qxp-store/state/v1"), where the envelope is
 *   version(1)=1 ‖ { tag(u16 LE) ‖ length(u32 LE) ‖ value }*. The messages
 *   live in page records beside the state (below).
 *
 * Page record (one per message page of the core, `exportMessagePages`):
 *   format(1)=1 ‖ iv(12) ‖ AES-GCM(page blob, aad "qxp-store/page/v1" ‖
 *   account ‖ 0 ‖ conversation ‖ 0 ‖ index(u32 LE)), so a record copied
 *   under another account, conversation or index does not open.
 *
 * Media record (one per piece of an entry of the core's media cache,
 *   `exportMediaBlobs`): the core's blob as it is, under [account, media id,
 *   piece]. The core sealed it
 *   under a key of the client state, so it opens only with that state; the
 *   vault does not wrap it again.
 *
 * Fields of the envelope are tagged: a later version adds a tag, and every
 * version skips tags it does not know, so adding a field never breaks
 * decrypting an existing vault (in either direction). Tags are unique and
 * the core state (tag 1) is mandatory. The format byte is bound into the
 * AAD: a body cannot be relabelled as another format.
 */

export { VAULT_DB } from "./lockPictureKey";
/** IndexedDB schema version (stores keys, state, meta, pages, media). */
export const VAULT_DB_VERSION = 1;

/** Format byte of a state record. */
export const SEALED_FORMAT = 1;
/** Format byte of a page record. */
export const PAGE_FORMAT = 1;
/** Version byte at the start of a v2 envelope. */
export const ENVELOPE_VERSION = 1;

/** Tags of the envelope fields. Never reuse a number. */
export const VAULT_TAG = {
  /** `QxpClient.exportState()` bytes. */
  coreState: 1,
  /** When this device last saved (ms since epoch, u64 LE): local display only. */
  savedAtMs: 2,
  /** Login of the account (UTF-8), shown by the account switcher once opened. */
  label: 3
} as const;

const MAX_LABEL_BYTES = 256;

const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const encoder = new TextEncoder();

const STATE_AAD = encoder.encode(`qxp-store/state/v${SEALED_FORMAT}`);

/** What the vault holds once opened. */
export interface VaultContents {
  coreState: Uint8Array;
  savedAtMs: number | null;
  label: string | null;
}

export interface OpenedVault {
  contents: VaultContents;
  /** Fields of a newer version, carried over when saving. */
  extra: EnvelopeField[];
}

export class VaultFormatError extends Error {
  constructor(readonly reason: "unknownFormat" | "newerFormat" | "truncated" | "envelope") {
    super(`vault: ${reason}`);
    this.name = "VaultFormatError";
  }
}

/** WebCrypto opened a record under this key and found other bytes than were sealed. */
export function isUndecryptable(error: unknown): boolean {
  return error instanceof DOMException && error.name === "OperationError";
}

/** A fresh non-extractable AES-256-GCM key. */
export async function newVaultKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** One envelope field, as written. Unknown tags of newer versions are kept as such. */
export interface EnvelopeField {
  tag: number;
  value: Uint8Array;
}

export function encodeEnvelope(fields: readonly EnvelopeField[]): Uint8Array {
  const seen = new Set<number>();
  let size = 1;
  for (const field of fields) {
    if (!Number.isInteger(field.tag) || field.tag < 1 || field.tag > 0xffff || seen.has(field.tag)) throw new VaultFormatError("envelope");
    seen.add(field.tag);
    size += 6 + field.value.length;
  }
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  out[0] = ENVELOPE_VERSION;
  let offset = 1;
  for (const field of fields) {
    view.setUint16(offset, field.tag, true);
    view.setUint32(offset + 2, field.value.length, true);
    out.set(field.value, offset + 6);
    offset += 6 + field.value.length;
  }
  return out;
}

export function decodeEnvelope(bytes: Uint8Array): EnvelopeField[] {
  if (bytes.length < 1 || bytes[0] !== ENVELOPE_VERSION) throw new VaultFormatError("envelope");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fields: EnvelopeField[] = [];
  const seen = new Set<number>();
  let offset = 1;
  while (offset < bytes.length) {
    if (offset + 6 > bytes.length) throw new VaultFormatError("truncated");
    const tag = view.getUint16(offset, true);
    const length = view.getUint32(offset + 2, true);
    const start = offset + 6;
    if (tag === 0 || seen.has(tag) || start + length > bytes.length) throw new VaultFormatError(start + length > bytes.length ? "truncated" : "envelope");
    seen.add(tag);
    fields.push({ tag, value: bytes.slice(start, start + length) });
    offset = start + length;
  }
  return fields;
}

function u64(value: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, BigInt(Math.max(0, Math.floor(value))), true);
  return out;
}

/** The fields of this version; `extra` carries fields of newer versions through a rewrite. */
export function contentsToFields(contents: VaultContents, extra: readonly EnvelopeField[] = []): EnvelopeField[] {
  const known = new Set<number>(Object.values(VAULT_TAG));
  return [
    { tag: VAULT_TAG.coreState, value: contents.coreState },
    ...(contents.savedAtMs === null ? [] : [{ tag: VAULT_TAG.savedAtMs, value: u64(contents.savedAtMs) }]),
    ...(contents.label === null ? [] : [{ tag: VAULT_TAG.label, value: encoder.encode(contents.label.slice(0, MAX_LABEL_BYTES)) }]),
    ...extra.filter((f) => !known.has(f.tag))
  ];
}

export function fieldsToContents(fields: readonly EnvelopeField[]): VaultContents {
  const core = fields.find((f) => f.tag === VAULT_TAG.coreState);
  if (!core) throw new VaultFormatError("envelope");
  const saved = fields.find((f) => f.tag === VAULT_TAG.savedAtMs);
  let savedAtMs: number | null = null;
  if (saved) {
    if (saved.value.length !== 8) throw new VaultFormatError("envelope");
    savedAtMs = Number(new DataView(saved.value.buffer, saved.value.byteOffset, 8).getBigUint64(0, true));
  }
  const label = fields.find((f) => f.tag === VAULT_TAG.label);
  if (label && label.value.length > MAX_LABEL_BYTES * 4) throw new VaultFormatError("envelope");
  let text: string | null = null;
  if (label) {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(label.value);
    } catch {
      throw new VaultFormatError("envelope");
    }
  }
  return { coreState: core.value, savedAtMs, label: text };
}

async function encrypt(key: CryptoKey, format: number, additionalData: Uint8Array<ArrayBuffer>, plain: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const ciphertext = new Uint8Array(
    // Copied into a fresh ArrayBuffer-backed view (WebCrypto BufferSource).
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, new Uint8Array(plain))
  );
  const out = new Uint8Array(1 + IV_LENGTH + ciphertext.length);
  out[0] = format;
  out.set(iv, 1);
  out.set(ciphertext, 1 + IV_LENGTH);
  return out;
}

/** Seals contents in the current format (`extra`: newer fields to carry over). */
export async function sealVault(key: CryptoKey, contents: VaultContents, extra: readonly EnvelopeField[] = []): Promise<Uint8Array> {
  return encrypt(key, SEALED_FORMAT, STATE_AAD, encodeEnvelope(contentsToFields(contents, extra)));
}

async function decrypt(key: CryptoKey, additionalData: Uint8Array<ArrayBuffer>, sealed: Uint8Array): Promise<Uint8Array> {
  const iv = new Uint8Array(sealed.subarray(1, 1 + IV_LENGTH));
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData }, key, new Uint8Array(sealed.subarray(1 + IV_LENGTH))));
}

/** Opens a sealed state record; throws on tampering. */
export async function openVaultRecord(key: CryptoKey, sealed: Uint8Array): Promise<OpenedVault> {
  if (sealed.length < 1 + IV_LENGTH + TAG_LENGTH) throw new VaultFormatError("truncated");
  if (sealed[0] !== SEALED_FORMAT) throw new VaultFormatError((sealed[0] ?? 0) > SEALED_FORMAT ? "newerFormat" : "unknownFormat");
  const fields = decodeEnvelope(await decrypt(key, STATE_AAD, sealed));
  const known = new Set<number>(Object.values(VAULT_TAG));
  return { contents: fieldsToContents(fields), extra: fields.filter((f) => !known.has(f.tag)) };
}


/** Where a page record belongs; bound into its AAD. */
export interface PagePlace {
  account: string;
  conversation: string;
  index: number;
}

function pageAad(place: PagePlace): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(place.index) || place.index < 0 || place.index > 0xffffffff) throw new VaultFormatError("envelope");
  const head = encoder.encode(`qxp-store/page/v${PAGE_FORMAT}${place.account}\0${place.conversation}\0`);
  const out = new Uint8Array(head.length + 4);
  out.set(head);
  new DataView(out.buffer).setUint32(head.length, place.index, true);
  return out;
}

/** Seals one message page blob of the core for `place`. */
export async function sealPage(key: CryptoKey, place: PagePlace, blob: Uint8Array): Promise<Uint8Array> {
  return encrypt(key, PAGE_FORMAT, pageAad(place), blob);
}

/** Opens a page record; throws when it was tampered with or moved to another place. */
export async function openPage(key: CryptoKey, place: PagePlace, sealed: Uint8Array): Promise<Uint8Array> {
  if (sealed.length < 1 + IV_LENGTH + TAG_LENGTH) throw new VaultFormatError("truncated");
  if (sealed[0] !== PAGE_FORMAT) throw new VaultFormatError((sealed[0] ?? 0) > PAGE_FORMAT ? "newerFormat" : "unknownFormat");
  return decrypt(key, pageAad(place), sealed);
}
