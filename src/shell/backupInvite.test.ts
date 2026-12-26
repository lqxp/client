// Countdown and day texts of short codes and backups. Run: bun test src/shell/backupInvite.test.ts
import { describe, expect, test } from "bun:test";
import { formatCountdown, formatDay, secondsLeft } from "./backupInvite";

describe("short code countdown", () => {
  test("seconds left round up and stop at zero", () => {
    expect(secondsLeft(10_000, 0)).toBe(10);
    expect(secondsLeft(10_000, 9_001)).toBe(1);
    expect(secondsLeft(10_000, 10_000)).toBe(0);
    expect(secondsLeft(10_000, 50_000)).toBe(0);
  });
  test("m:ss, zero padded, never negative", () => {
    expect(formatCountdown(600)).toBe("10:00");
    expect(formatCountdown(599)).toBe("9:59");
    expect(formatCountdown(61)).toBe("1:01");
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(-5)).toBe("0:00");
  });
});

describe("backup day", () => {
  test("day numbers are UTC dates", () => {
    expect(formatDay(0, "en-US")).toBe("January 1, 1970");
    // 2026-10-31 = day 20757.
    expect(formatDay(20_757, "en-US")).toBe("October 31, 2026");
  });
});
