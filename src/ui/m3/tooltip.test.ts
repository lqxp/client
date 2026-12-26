// The shared tooltip's placement: above its trigger, flipped below when the
// top has no room, shifted to stay inside the window, never outside it.
// Run: bun test src/ui/m3/tooltip.test.ts
import { describe, expect, test } from "bun:test";
import { placeTooltip } from "./tooltip";

const view = { width: 400, height: 300 };
const tip = { width: 120, height: 30 };
const rect = (left: number, top: number, width = 40, height = 40) => ({ left, top, right: left + width, bottom: top + height, width, height });

describe("placeTooltip", () => {
  test("centred above the trigger when it fits", () => {
    expect(placeTooltip(rect(180, 100), tip, view)).toEqual({ x: 140, y: 66 });
  });

  test("flips below when the top has no room", () => {
    expect(placeTooltip(rect(180, 10), tip, view)).toEqual({ x: 140, y: 54 });
  });

  test("shifts inside the left and right edges", () => {
    expect(placeTooltip(rect(0, 100), tip, view).x).toBe(8);
    expect(placeTooltip(rect(370, 100), tip, view).x).toBe(400 - 8 - 120);
  });

  test("never leaves the window, even for a trigger off screen or a window smaller than the tip", () => {
    for (const r of [rect(-200, -200), rect(900, 900), rect(180, 280, 40, 40)]) {
      const p = placeTooltip(r, tip, view);
      expect(p.x).toBeGreaterThanOrEqual(8);
      expect(p.y).toBeGreaterThanOrEqual(8);
      expect(p.x + tip.width).toBeLessThanOrEqual(view.width - 8);
      expect(p.y + tip.height).toBeLessThanOrEqual(view.height - 8);
    }
    expect(placeTooltip(rect(10, 10), { width: 500, height: 30 }, view).x).toBe(8);
  });
});
