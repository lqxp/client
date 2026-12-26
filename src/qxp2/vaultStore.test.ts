// Pure parts of the vault store: the registry format (the IndexedDB side
// runs in Chromium: vault.browser.test.ts).
// Run: bun test src/qxp2/vaultStore.test.ts
import { describe, expect, test } from "bun:test";
import { decodeRegistry, emptyRegistry, isAccountId, newAccountId, StoreError } from "./vaultStore";

const A = "0123456789abcdef0123456789abcdef";
const B = "fedcba9876543210fedcba9876543210";

describe("registry (format v1)", () => {
  test("absent → empty; valid ones decode", () => {
    expect(decodeRegistry(undefined)).toEqual(emptyRegistry());
    const r = { v: 1, current: B, accounts: [{ id: A, createdMs: 1, autoLockMinutes: null }, { id: B, createdMs: 2, autoLockMinutes: 5 }] };
    expect(decodeRegistry(r)).toEqual(r);
  });

  test("hostile registries are refused", () => {
    const entry = { id: A, createdMs: 1, autoLockMinutes: null };
    for (const bad of [
      null,
      { v: 2, current: null, accounts: [] },
      { v: 1, current: B, accounts: [entry] },
      { v: 1, current: null, accounts: [entry, entry] },
      { v: 1, current: null, accounts: [{ ...entry, id: "../x" }] },
      { v: 1, current: null, accounts: [{ ...entry, autoLockMinutes: 7 }] },
      { v: 1, current: null, accounts: [{ ...entry, createdMs: "1" }] },
      { v: 1, current: null, accounts: "x" }
    ]) {
      expect(() => decodeRegistry(bad)).toThrow(StoreError);
    }
  });

  test("account ids are 128 random bits in hex", () => {
    const a = newAccountId();
    expect(isAccountId(a)).toBe(true);
    expect(a).not.toBe(newAccountId());
  });
});
