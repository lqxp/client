import { describe, expect, test } from "bun:test";
import { BANNER_MAX_WIDTH_PX, bannerCrop, bannerSteps } from "./bannerImage";

describe("bannerCrop", () => {
  test("takes the centred 2:1 rectangle", () => {
    expect(bannerCrop(2000, 1000)).toEqual({ sx: 0, sy: 147, width: 2000, height: 705 });
    expect(bannerCrop(1000, 1000)).toEqual({ sx: 0, sy: 324, width: 1000, height: 352 });
    expect(bannerCrop(4000, 1000)).toEqual({ sx: 581, sy: 0, width: 2838, height: 1000 });
  });
});

describe("the card's shape", () => {
  test("a 1280x451 picture is kept whole", () => {
    expect(bannerCrop(1280, 451)).toEqual({ sx: 0, sy: 0, width: 1280, height: 451 });
  });
});

describe("bannerSteps", () => {
  test("never exceeds the core's width and never upscales", () => {
    expect(Math.max(...bannerSteps(5000).map((s) => s.w))).toBe(BANNER_MAX_WIDTH_PX);
    expect(Math.max(...bannerSteps(300).map((s) => s.w))).toBe(300);
  });
});
