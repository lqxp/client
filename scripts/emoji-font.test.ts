import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { emojiFontDir, emojiFontProblems } from "./emoji-font";

describe("emoji font pin", () => {
  test("a file with another hash is refused, a missing one too", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "emojifont-"));
    expect(emojiFontProblems(dir)).toEqual(["noto-color-emoji.woff2: missing"]);
    writeFileSync(path.join(dir, "noto-color-emoji.woff2"), "x");
    expect(emojiFontProblems(dir)[0]).toContain("hash differs");
  });

  test("the cache directory sits next to the animation cache", () => {
    expect(emojiFontDir("/a/assets-cache/noto-anim")).toBe("/a/assets-cache/noto-color-emoji");
  });
});
