// Vault sealing and its envelope (WebCrypto AES-GCM). Adding a field must
// never break decrypting an existing vault, in either direction.
// Run: bun test src/qxp2/vault.test.ts
import { describe, expect, test } from "bun:test";
import {
  ENVELOPE_VERSION,
  SEALED_FORMAT,
  VaultFormatError,
  decodeEnvelope,
  encodeEnvelope,
  newVaultKey,
  openPage,
  openVaultRecord,
  PAGE_FORMAT,
  sealPage,
  sealVault,
  VAULT_TAG
} from "./vault";

const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

async function encryptRaw(key: CryptoKey, format: number, plain: Uint8Array, aadFormat = format): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = new TextEncoder().encode(`qxp-store/state/v${aadFormat}`);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, new Uint8Array(plain)));
  return new Uint8Array([format, ...iv, ...ct]);
}

describe("vault sealing (current format)", () => {
  test("round trip, fresh IV each time, key not extractable", async () => {
    const key = await newVaultKey();
    expect(key.extractable).toBe(false);
    const coreState = crypto.getRandomValues(new Uint8Array(4096));
    const a = await sealVault(key, { coreState, savedAtMs: 1_760_000_000_000, label: "alice" });
    const b = await sealVault(key, { coreState, savedAtMs: 1_760_000_000_000, label: "alice" });
    expect(a[0]).toBe(SEALED_FORMAT);
    expect(same(a, b)).toBe(false);
    const opened = await openVaultRecord(key, a);
    expect(same(opened.contents.coreState, coreState)).toBe(true);
    expect(opened.contents.savedAtMs).toBe(1_760_000_000_000);
    await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
  });

  test("tampering, truncation, another key and unknown formats are refused", async () => {
    const key = await newVaultKey();
    const sealed = await sealVault(key, { coreState: new Uint8Array([1, 2, 3]), savedAtMs: null, label: null });
    for (const index of [1, 13, sealed.length - 1]) {
      const bad = sealed.slice();
      bad[index] = (bad[index] ?? 0) ^ 1;
      await expect(openVaultRecord(key, bad)).rejects.toThrow();
    }
    await expect(openVaultRecord(key, sealed.subarray(0, 20))).rejects.toThrow(VaultFormatError);
    await expect(openVaultRecord(await newVaultKey(), sealed)).rejects.toThrow();
    for (const format of [0, 4, 255]) {
      const relabelled = sealed.slice();
      relabelled[0] = format;
      await expect(openVaultRecord(key, relabelled)).rejects.toThrow(VaultFormatError);
    }
  });
});

describe("vault envelope", () => {
  test("the format byte is bound to the body: a body relabelled or sealed under another label fails", async () => {
    const key = await newVaultKey();
    const sealed = await sealVault(key, { coreState: new Uint8Array([9]), savedAtMs: null, label: null });
    for (const format of [2, 3]) {
      const relabelled = sealed.slice();
      relabelled[0] = format;
      await expect(openVaultRecord(key, relabelled)).rejects.toThrow(VaultFormatError);
    }
    const otherLabel = await encryptRaw(key, SEALED_FORMAT, encodeEnvelope([{ tag: VAULT_TAG.coreState, value: new Uint8Array([9]) }]), 2);
    await expect(openVaultRecord(key, otherLabel)).rejects.toThrow();
  });

  test("a field added by a newer version is skipped, kept, and written back", async () => {
    const key = await newVaultKey();
    const coreState = new Uint8Array([1, 2, 3, 4]);
    const future = { tag: 77, value: new TextEncoder().encode("field of a later version") };
    const fromNewer = await encryptRaw(
      key,
      SEALED_FORMAT,
      encodeEnvelope([{ tag: VAULT_TAG.coreState, value: coreState }, future])
    );
    const opened = await openVaultRecord(key, fromNewer);
    expect(same(opened.contents.coreState, coreState)).toBe(true);
    expect(opened.extra.map((f) => f.tag)).toEqual([77]);
    // Saving again (this version) does not drop the newer field.
    const again = await openVaultRecord(key, await sealVault(key, opened.contents, opened.extra));
    expect(again.extra).toHaveLength(1);
    expect(same(again.extra[0]?.value ?? new Uint8Array(), future.value)).toBe(true);
  });

  test("an envelope without the optional fields opens", async () => {
    const key = await newVaultKey();
    const sealed = await encryptRaw(key, SEALED_FORMAT, encodeEnvelope([{ tag: VAULT_TAG.coreState, value: new Uint8Array([5]) }]));
    expect((await openVaultRecord(key, sealed)).contents).toEqual({ coreState: new Uint8Array([5]), savedAtMs: null, label: null });
  });

  test("malformed envelopes are refused: no state, duplicate or zero tag, truncated, unknown version", async () => {
    const key = await newVaultKey();
    const core = { tag: VAULT_TAG.coreState, value: new Uint8Array([1]) };
    const cases: Uint8Array[] = [
      encodeEnvelope([{ tag: VAULT_TAG.savedAtMs, value: new Uint8Array(8) }]),
      new Uint8Array([ENVELOPE_VERSION, 1, 0, 1, 0, 0, 0, 7, 1, 0, 1, 0, 0, 0, 8]),
      new Uint8Array([ENVELOPE_VERSION, 0, 0, 0, 0, 0, 0]),
      encodeEnvelope([core]).subarray(0, 5),
      new Uint8Array([ENVELOPE_VERSION, 1, 0, 200, 0, 0, 0, 1]),
      new Uint8Array([2, ...encodeEnvelope([core]).subarray(1)]),
      encodeEnvelope([core, { tag: VAULT_TAG.savedAtMs, value: new Uint8Array(3) }])
    ];
    for (const plain of cases) await expect(openVaultRecord(key, await encryptRaw(key, SEALED_FORMAT, plain))).rejects.toThrow(VaultFormatError);
  });

  test("envelope encoding refuses duplicate and out-of-range tags", () => {
    const v = new Uint8Array();
    expect(() => encodeEnvelope([{ tag: 1, value: v }, { tag: 1, value: v }])).toThrow(VaultFormatError);
    expect(() => encodeEnvelope([{ tag: 0, value: v }])).toThrow(VaultFormatError);
    expect(() => encodeEnvelope([{ tag: 0x10000, value: v }])).toThrow(VaultFormatError);
    expect(decodeEnvelope(encodeEnvelope([{ tag: 3, value: new Uint8Array([7]) }]))).toEqual([{ tag: 3, value: new Uint8Array([7]) }]);
  });
});

describe("message page records", () => {
  const place = { account: "0123456789abcdef0123456789abcdef", conversation: "c_1-AZ", index: 3 };

  test("round trip, fresh IV, format byte first", async () => {
    const key = await newVaultKey();
    const blob = crypto.getRandomValues(new Uint8Array(3000));
    const a = await sealPage(key, place, blob);
    const b = await sealPage(key, place, blob);
    expect(a[0]).toBe(PAGE_FORMAT);
    expect(same(a, b)).toBe(false);
    expect(same(await openPage(key, place, a), blob)).toBe(true);
  });

  test("a record moved to another account, conversation or index does not open", async () => {
    const key = await newVaultKey();
    const sealed = await sealPage(key, place, new Uint8Array([1, 2, 3]));
    for (const moved of [
      { ...place, account: "fedcba9876543210fedcba9876543210" },
      { ...place, conversation: "c_2-AZ" },
      { ...place, index: 4 }
    ]) {
      await expect(openPage(key, moved, sealed)).rejects.toThrow();
    }
    await expect(openPage(await newVaultKey(), place, sealed)).rejects.toThrow();
  });

  test("tampered, truncated and unknown-format records are refused", async () => {
    const key = await newVaultKey();
    const sealed = await sealPage(key, place, new Uint8Array(64));
    for (const index of [1, 13, sealed.length - 1]) {
      const bad = sealed.slice();
      bad[index] = (bad[index] ?? 0) ^ 1;
      await expect(openPage(key, place, bad)).rejects.toThrow();
    }
    await expect(openPage(key, place, sealed.subarray(0, 28))).rejects.toThrow(VaultFormatError);
    for (const format of [0, 2, 255]) {
      const relabelled = sealed.slice();
      relabelled[0] = format;
      await expect(openPage(key, place, relabelled)).rejects.toThrow(VaultFormatError);
    }
    await expect(sealPage(key, { ...place, index: -1 }, new Uint8Array(1))).rejects.toThrow(VaultFormatError);
    await expect(sealPage(key, { ...place, index: 2 ** 32 }, new Uint8Array(1))).rejects.toThrow(VaultFormatError);
  });
});
