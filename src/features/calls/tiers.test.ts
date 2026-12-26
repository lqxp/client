import { describe, expect, test } from "bun:test";
import { lowStreak, POOR_READINGS, tierFor, videoSlot, VIDEO_TIERS } from "./tiers";

describe("video tiers", () => {
  test("a slot is one frame of the tier at 30 frames per second", () => {
    expect(VIDEO_TIERS.map(videoSlot)).toEqual([625, 1667, 4167, 10417]);
  });

  test("the tier follows the estimate with headroom, never above it", () => {
    expect(tierFor(0)).toBe(150);
    expect(tierFor(499)).toBe(150);
    expect(tierFor(500)).toBe(400);
    expect(tierFor(1249)).toBe(400);
    expect(tierFor(1250)).toBe(1000);
    expect(tierFor(3125)).toBe(2500);
    expect(tierFor(100_000)).toBe(2500);
  });

  test("a weak connection needs several low readings in a row", () => {
    let streak = 0;
    // The estimate starts low, then climbs: never weak.
    for (const kbps of [100, 300, 600, 1500]) streak = lowStreak(streak, kbps);
    expect(streak).toBe(0);
    // Staying on the lowest tier (a 300 kbit/s start value) is not weak.
    for (let i = 0; i < 5; i++) streak = lowStreak(streak, 300);
    expect(streak).toBe(0);
    for (let i = 1; i < POOR_READINGS; i++) streak = lowStreak(streak, 120);
    expect(streak).toBeLessThan(POOR_READINGS);
    streak = lowStreak(streak, 120);
    expect(streak).toBe(POOR_READINGS);
  });
});
