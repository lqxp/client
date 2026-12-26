import { expect, test } from "bun:test";
import table from "./chatColour.json";
import { ACCENT_COLOURS, channels, mix, pickColour, sheetOf, noViolet, codeColours } from "./chatColour";
import { ACCENTS } from "@/features/chat/types";

const luminance = (hex: string): number => channels(hex).reduce((sum, v, i) => sum + (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4) * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
const contrast = (a: string, b: string): number => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
const INKS = { dark: { ink: "#ffffff", quiet: 0.82, shade: "#000000", strong: 0.26 }, light: { ink: "#000000", quiet: 0.74, shade: "#ffffff", strong: 0.55 } } as const;
const THEMES = ["dark", "light"] as const;

/** Colours one step apart are the same: the table was rounded by another language. */
const near = (a: string, b: string): boolean => channels(a).every((v, i) => Math.abs(v - (channels(b)[i] ?? 999)) <= 1);

test("the table shared with the app", () => {
  for (const c of table.colors) {
    const bytes = c.pixels.flatMap(([colour, count]) => Array.from({ length: Number(count) }, () => (typeof colour === "string" ? [...channels(colour), 255] : [0, 0, 0, 0])).flat());
    const picked = pickColour(bytes) ?? "";
    expect([c.name, picked, near(picked, c.picked)]).toEqual([c.name, picked, true]);
    const sheet = sheetOf(c.picked);
    for (const theme of THEMES) {
      const { ink, quiet, shade, strong } = INKS[theme];
      expect([c.name, theme, near(sheet[theme], c[theme].sheet)]).toEqual([c.name, theme, true]);
      expect(near(mix(ink, sheet[theme], quiet), c[theme].quiet)).toBe(true);
      expect(near(mix(shade, sheet[theme], strong), c[theme].hollow)).toBe(true);
    }
  }
  expect(ACCENT_COLOURS).toEqual(table.avatars);
  expect(ACCENTS.every((accent) => accent in ACCENT_COLOURS)).toBe(true);
});

test("4,096 colours: every text reads, none is violet", () => {
  let least = 99;
  for (let v = 0; v < 4096; v++) {
    const hex = "#" + [...v.toString(16).padStart(3, "0")].map((x) => x + x).join("");
    const sheet = sheetOf(hex);
    for (const theme of THEMES) {
      const { ink, quiet, shade, strong } = INKS[theme];
      const ground = sheet[theme];
      const hollow = mix(shade, ground, strong);
      least = Math.min(least, contrast(ink, ground), contrast(mix(ink, ground, quiet), ground), contrast(ink, hollow), contrast(mix(ink, ground, quiet), hollow));
      const [r = 0, g = 0, b = 0] = channels(ground);
      // Violet: blue with more red than green. A step of rounding, or a grey, is none.
      expect([hex, theme, b > r && r > g + 8]).toEqual([hex, theme, false]);
    }
  }
  expect(least).toBeGreaterThanOrEqual(4.5);
});

test("a picture with nothing opaque has no colour", () => expect(pickColour([1, 2, 3, 0])).toBeNull());

test("a picture's violet is turned before it is offered, other colours are untouched", () => {
  for (let v = 0; v < 4096; v++) {
    const hex = "#" + [...v.toString(16).padStart(3, "0")].map((x) => x + x).join("");
    const [r = 0, g = 0, b = 0] = channels(noViolet(hex));
    expect([hex, b > r && r > g + 8]).toEqual([hex, false]);
  }
  expect(noViolet("#c81e1e")).toBe("#c81e1e");
});

test("a code's ink on its ground is 7:1 or more for every colour of the table, and never violet", () => {
  const hexes = [...Object.values(table.avatars), ...table.colors.map((c) => c.picked), "#000000", "#ffffff", "#8000ff", "#c030a0"];
  for (const hex of hexes) {
    const { ground, ink } = codeColours(hex);
    expect([hex, contrast(ground, ink) >= 7]).toEqual([hex, true]);
    for (const one of [ground, ink]) expect([hex, one, noViolet(one)]).toEqual([hex, one, one]);
  }
});

test("a code's colours are those of the approved pictures", () => {
  const near = (a: string, b: string): boolean => [1, 3, 5].every((at) => Math.abs(Number.parseInt(a.slice(at, at + 2), 16) - Number.parseInt(b.slice(at, at + 2), 16)) <= 12);
  const green = codeColours("#00695c");
  expect([green.ground, near(green.ground, "#8fe3d2"), near(green.ink, "#00201b")]).toEqual([green.ground, true, true]);
});
