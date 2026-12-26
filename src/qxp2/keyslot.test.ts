// Key slots of the vault: Argon2id (hash-wasm) and WebCrypto wraps.
// Run: bun test src/qxp2/keyslot.test.ts
import { describe, expect, test } from "bun:test";
import { argon2id } from "hash-wasm";
import { decodeSlot, importDek, newDek, newDeviceKey, openWraps, passphraseWrap, requireIntact, SlotError, webauthnWrap, withCheck, type Wrap } from "./keyslot";
import { acceptablePassphrase, passphraseBits } from "./passphrase";

/** Small Argon2id cost for tests (the decoder accepts ≥ 8 MiB). */
const FAST = { memoryKiB: 8 * 1024, iterations: 1, parallelism: 1 } as const;
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const OTHER = "fedcba9876543210fedcba9876543210";
const PASS = "correct horse battery staple";

const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

describe("Argon2id implementation (known answer)", () => {
  test("matches an independent implementation", async () => {
    // $argon2id$v=19$m=19456,t=2,p=1$cXhwMWUyZXNhbHRmaXhlZA$r9x88VBi4MTBiB0rioKJV8vW64IIIDLAGWKChVFZKGk
    const hash = await argon2id({
      password: "qxp1 legacy password",
      salt: Buffer.from("cXhwMWUyZXNhbHRmaXhlZA", "base64"),
      iterations: 2,
      parallelism: 1,
      memorySize: 19456,
      hashLength: 32,
      outputType: "binary"
    });
    expect(Buffer.from(hash).toString("base64").replace(/=+$/, "")).toBe("r9x88VBi4MTBiB0rioKJV8vW64IIIDLAGWKChVFZKGk");
  });
});

describe("passphrase floor", () => {
  test("short, uniform or single-class passphrases are refused; long mixed ones pass", () => {
    for (const weak of ["", "password", "aaaaaaaaaaaaaaaaaaaaaa", "123456789012", "abcdefghijk"]) expect(acceptablePassphrase(weak)).toBe(false);
    for (const ok of [PASS, "Tr0ub4dor&3-xyz", "vélo rouge sous la pluie"]) expect(acceptablePassphrase(ok)).toBe(true);
    expect(passphraseBits("aaaa")).toBeLessThan(passphraseBits("abcd"));
  });

  test("a weak passphrase is never used to wrap", async () => {
    await expect(passphraseWrap(ACCOUNT, newDek(), "short", FAST)).rejects.toThrow(SlotError);
  });
});

describe("wraps", () => {
  test("passphrase: round trip; wrong passphrase, other account or tampering fail", async () => {
    const dek = newDek();
    const wrap = await passphraseWrap(ACCOUNT, dek, PASS, FAST);
    expect(wrap.kind).toBe("passphrase");
    expect(same((await openWraps(ACCOUNT, [wrap], { kind: "passphrase", passphrase: PASS })).dek, dek)).toBe(true);
    // Unicode normalization: the same passphrase typed with a decomposed accent opens it.
    const accented = await passphraseWrap(ACCOUNT, dek, "vélo rouge sous la pluie", FAST);
    expect(same((await openWraps(ACCOUNT, [accented], { kind: "passphrase", passphrase: "vélo rouge sous la pluie" })).dek, dek)).toBe(true);
    await expect(openWraps(ACCOUNT, [wrap], { kind: "passphrase", passphrase: `${PASS}!` })).rejects.toThrow(SlotError);
    await expect(openWraps(OTHER, [wrap], { kind: "passphrase", passphrase: PASS })).rejects.toThrow(SlotError);
    const bad: Wrap = { ...wrap, sealed: wrap.sealed.slice() };
    bad.sealed[20] = (bad.sealed[20] ?? 0) ^ 1;
    await expect(openWraps(ACCOUNT, [bad], { kind: "passphrase", passphrase: PASS })).rejects.toThrow(SlotError);
  });

  test("a wrap damaged on disk is told from a wrong secret; one without a check is tried as before", async () => {
    const wrap = await passphraseWrap(ACCOUNT, newDek(), PASS, FAST);
    if (wrap.kind !== "passphrase") throw new Error("passphrase wrap");
    await requireIntact([wrap], "passphrase");
    const flip = (bytes: Uint8Array) => bytes.map((b, i) => (i === 3 ? b ^ 1 : b));
    const damaged: Wrap[] = [
      { ...wrap, sealed: flip(wrap.sealed) },
      { ...wrap, kdf: { ...wrap.kdf, salt: flip(wrap.kdf.salt) } },
      { ...wrap, kdf: { ...wrap.kdf, iterations: 2 } }
    ];
    for (const bad of damaged) {
      await expect(requireIntact([bad], "passphrase")).rejects.toThrow("format");
      // Another that is whole may still open.
      await requireIntact([bad, wrap], "passphrase");
    }
    const { check: _, ...before } = wrap;
    await requireIntact([{ ...before, sealed: flip(wrap.sealed) }], "passphrase");
    expect(await withCheck(before)).toEqual(wrap);
    const read = decodeSlot({ v: 1, mode: "sealed", wraps: [before, wrap], failures: 0, maxFailures: null });
    expect(read).toEqual({ v: 1, mode: "sealed", wraps: [before, wrap], failures: 0, maxFailures: null });
  });

  test("webauthn PRF: round trip; another PRF output or a relabelled wrap fail", async () => {
    const dek = newDek();
    const secret = crypto.getRandomValues(new Uint8Array(32));
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const wrap = await webauthnWrap(ACCOUNT, dek, new Uint8Array([1, 2, 3]), salt, secret);
    expect(same((await openWraps(ACCOUNT, [wrap], { kind: "webauthn", secret })).dek, dek)).toBe(true);
    await expect(openWraps(ACCOUNT, [wrap], { kind: "webauthn", secret: crypto.getRandomValues(new Uint8Array(32)) })).rejects.toThrow(SlotError);
    await expect(openWraps(ACCOUNT, [wrap], { kind: "webauthn", secret: new Uint8Array(16) })).rejects.toThrow(SlotError);
    // The wrap kind is bound: a PRF wrap presented as a passphrase wrap does not open.
    const relabelled = { kind: "passphrase", kdf: { ...FAST, salt: new Uint8Array(16) }, sealed: wrap.sealed } satisfies Wrap;
    await expect(openWraps(ACCOUNT, [relabelled], { kind: "passphrase", passphrase: PASS })).rejects.toThrow(SlotError);
  });

  test("either wrap opens the same key; a missing kind is reported as such", async () => {
    const dek = newDek();
    const secret = crypto.getRandomValues(new Uint8Array(32));
    const wraps = [await passphraseWrap(ACCOUNT, dek, PASS, FAST), await webauthnWrap(ACCOUNT, dek, new Uint8Array([9]), crypto.getRandomValues(new Uint8Array(32)), secret)];
    expect(same((await openWraps(ACCOUNT, wraps, { kind: "webauthn", secret })).dek, dek)).toBe(true);
    expect(same((await openWraps(ACCOUNT, wraps, { kind: "passphrase", passphrase: PASS })).dek, dek)).toBe(true);
    const missing = await openWraps(ACCOUNT, wraps.slice(0, 1), { kind: "webauthn", secret }).then(
      () => null,
      (error: unknown) => error
    );
    expect(missing instanceof SlotError && missing.reason === "noWrap").toBe(true);
  });

  test("the data key in use is not extractable", async () => {
    const key = await importDek(newDek());
    expect(key.extractable).toBe(false);
    await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
    await expect(importDek(new Uint8Array(16))).rejects.toThrow(SlotError);
  });
});

describe("stored slots (format v1)", () => {
  test("device and sealed slots decode; hostile shapes are refused", async () => {
    const key = await newDeviceKey();
    expect(decodeSlot({ v: 1, mode: "device", key })).toEqual({ v: 1, mode: "device", key });
    const wrap = await passphraseWrap(ACCOUNT, newDek(), PASS, FAST);
    if (wrap.kind !== "passphrase") throw new Error("passphrase wrap expected");
    const sealed = { v: 1, mode: "sealed", wraps: [wrap], failures: 2, maxFailures: 10 };
    const decoded = decodeSlot(sealed);
    expect(decoded.mode).toBe("sealed");
    const hostile: unknown[] = [
      null,
      { v: 2, mode: "device", key },
      { v: 1, mode: "device", key: "not a key" },
      { v: 1, mode: "sealed", wraps: [], failures: 0, maxFailures: null },
      { ...sealed, failures: -1 },
      { ...sealed, maxFailures: 1 },
      { ...sealed, wraps: [{ ...wrap, kdf: { ...wrap.kdf, memoryKiB: 4 * 1024 * 1024 } }] },
      { ...sealed, wraps: [{ ...wrap, kdf: { ...wrap.kdf, iterations: 0 } }] },
      { ...sealed, wraps: [{ ...wrap, sealed: new Uint8Array(10) }] },
      { ...sealed, wraps: [{ kind: "webauthn", sealed: wrap.sealed, credentialId: new Uint8Array(), prfSalt: new Uint8Array(32) }] },
      { ...sealed, wraps: [{ ...wrap, kind: "pin" }] }
    ];
    for (const value of hostile) expect(() => decodeSlot(value)).toThrow(SlotError);
  });

  test("a slot of a later version of the app is not a damaged one", () => {
    expect(() => decodeSlot({ v: 2, mode: "sealed", wraps: "a shape of its own" })).toThrow("newer");
    for (const v of [0, "2", null, undefined]) expect(() => decodeSlot({ v, mode: "device" })).toThrow("format");
  });
});
