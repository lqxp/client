/** The periodic moderator fallback cannot duplicate or outlive its screen. */
import { expect, test } from "bun:test";
import { startModeratorRefresh, stopModeratorRefresh } from "./moderatorTimer";

test("one timer, cleanup, and one restart", () => {
  const originalSet = globalThis.setInterval;
  const originalClear = globalThis.clearInterval;
  let started = 0;
  let cleared = 0;
  globalThis.setInterval = (() => {
    started += 1;
    return 1 as never;
  }) as typeof setInterval;
  globalThis.clearInterval = () => {
    cleared += 1;
  };
  try {
    startModeratorRefresh(() => false, () => undefined);
    startModeratorRefresh(() => false, () => undefined);
    startModeratorRefresh(() => false, () => undefined);
    expect(started).toBe(1);
    stopModeratorRefresh();
    stopModeratorRefresh();
    expect(cleared).toBe(1);
    startModeratorRefresh(() => false, () => undefined);
    expect(started).toBe(2);
    stopModeratorRefresh();
    expect(cleared).toBe(2);
  } finally {
    stopModeratorRefresh();
    globalThis.setInterval = originalSet;
    globalThis.clearInterval = originalClear;
  }
});
