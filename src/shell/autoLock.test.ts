// Auto-lock rule. Run: bun test src/shell/autoLock.test.ts
import { describe, expect, test } from "bun:test";
import { shouldLock } from "./autoLockRule";

describe("auto-lock", () => {
  test("locks only after the chosen idle time, never when off", () => {
    expect(shouldLock(null, 0, 10 ** 12)).toBe(false);
    expect(shouldLock(5, 0, 5 * 60_000 - 1)).toBe(false);
    expect(shouldLock(5, 0, 5 * 60_000)).toBe(true);
    expect(shouldLock(1, 1000, 61_000)).toBe(true);
  });
});
