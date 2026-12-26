// The sheets of a profile: whatever the owner's colour, every sheet shows and
// its text reads. By calculation, over 4,096 colours, both themes, 1 to 12
// sheets.  Run: bun test src/features/profile/tones.test.ts
import { describe, expect, test } from "bun:test";
import { contrast, SURFACES, tones } from "./tones";

const all = Array.from({ length: 4096 }, (_, v) => "#" + [v >> 8, (v >> 4) & 15, v & 15].map((x) => x.toString(16).repeat(2)).join(""));

describe("tones of a pile", () => {
  test("text reads on every sheet and the first sheet shows against the page", () => {
    let text = 99;
    let edge = 99;
    for (const colour of all) {
      for (const theme of ["dark", "light"] as const) {
        for (const n of [1, 2, 5, 12]) {
          const pile = tones(colour, theme, n);
          edge = Math.min(edge, contrast(pile[0]!.fill, SURFACES[theme]));
          for (const sheet of pile) text = Math.min(text, contrast(sheet.fill, sheet.ink));
        }
      }
    }
    expect(text).toBeGreaterThanOrEqual(4.5);
    expect(edge).toBeGreaterThanOrEqual(1.5);
  });

  test("a sheet too close to the one above it gets a line, and only then", () => {
    for (const colour of ["#e3a72f", "#14161c", "#f7f3e8", "#101418"]) {
      for (const theme of ["dark", "light"] as const) {
        const pile = tones(colour, theme, 7);
        pile.forEach((sheet, i) => expect(sheet.line).toBe(i > 0 && contrast(sheet.fill, pile[i - 1]!.fill) < 1.14));
      }
    }
  });

  test("black or white text, whichever reads better", () => {
    expect(tones("#f7f3e8", "dark", 1)[0]!.ink).toBe("#000000");
    expect(tones("#14161c", "light", 1)[0]!.ink).toBe("#ffffff");
  });
});
