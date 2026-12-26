import { describe, expect, test } from "bun:test";
import { clampPan, clampZoom, MAX_ZOOM, zoomAt, zoomStep } from "./screenZoom";

describe("screen zoom", () => {
  test("zoom stays between 1 and the maximum", () => {
    expect(clampZoom(0.2)).toBe(1);
    expect(clampZoom(99)).toBe(MAX_ZOOM);
    expect(clampZoom(2.5)).toBe(2.5);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  test("steps go up and down by a quarter turn of the scale and stop at the ends", () => {
    expect(zoomStep(1, 1)).toBe(1.5);
    expect(zoomStep(1.5, -1)).toBe(1);
    expect(zoomStep(1, -1)).toBe(1);
    expect(zoomStep(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
  });

  test("the picture never leaves the tile: pan is bounded by the extra size", () => {
    expect(clampPan({ x: 500, y: -500 }, 2, { width: 400, height: 200 })).toEqual({ x: 200, y: -100 });
    expect(clampPan({ x: 30, y: 10 }, 1, { width: 400, height: 200 })).toEqual({ x: 0, y: 0 });
  });

  test("zooming at a point keeps the point under the finger", () => {
    // Zoom 1 -> 2 at the tile's right edge pulls the picture left by half its width.
    const next = zoomAt({ zoom: 1, x: 0, y: 0 }, 2, { x: 200, y: 0 }, { width: 400, height: 200 });
    expect(next).toEqual({ zoom: 2, x: -200, y: 0 });
    // Back to 1 resets the pan.
    expect(zoomAt(next, 1, { x: 0, y: 0 }, { width: 400, height: 200 })).toEqual({ zoom: 1, x: 0, y: 0 });
  });
});
