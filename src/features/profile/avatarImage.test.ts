// Run: bun test src/features/profile/avatarImage.test.ts
import { describe, expect, test } from "bun:test";
import { AVATAR_MAX_PX, encodingSteps, isWebp, squareCrop } from "./avatarImage";

describe("squareCrop", () => {
  test("keeps the centre of a landscape picture", () => {
    expect(squareCrop(4000, 3000)).toEqual({ sx: 500, sy: 0, side: 3000 });
  });

  test("keeps the centre of a portrait picture", () => {
    expect(squareCrop(301, 900)).toEqual({ sx: 0, sy: 299, side: 301 });
  });

  test("leaves a square as it is", () => {
    expect(squareCrop(512, 512)).toEqual({ sx: 0, sy: 0, side: 512 });
  });
});

describe("encodingSteps", () => {
  test("starts at the core's bound and shrinks", () => {
    const steps = encodingSteps(3000);
    expect(steps[0]).toEqual({ px: AVATAR_MAX_PX, quality: 0.86 });
    expect(steps.every((s) => s.px <= AVATAR_MAX_PX)).toBe(true);
    expect(steps.map((s) => s.px)).toEqual([512, 512, 512, 384, 384, 384, 256, 256, 256, 128, 128, 128]);
  });

  test("never upscales a small picture", () => {
    expect(new Set(encodingSteps(200).map((s) => s.px))).toEqual(new Set([200, 128]));
    expect(new Set(encodingSteps(90).map((s) => s.px))).toEqual(new Set([90]));
  });
});

describe("isWebp", () => {
  const riff = (kind: string) => new Uint8Array([...new TextEncoder().encode("RIFF"), 0, 0, 0, 0, ...new TextEncoder().encode(kind)]);

  test("accepts a RIFF WEBP header", () => {
    expect(isWebp(riff("WEBP"))).toBe(true);
  });

  test("refuses a PNG a browser fell back to, and other RIFF files", () => {
    expect(isWebp(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]))).toBe(false);
    expect(isWebp(riff("WAVE"))).toBe(false);
    expect(isWebp(new Uint8Array(4))).toBe(false);
  });
});
