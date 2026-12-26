/**
 * The Noto Color Emoji COLRv1 font (OFL 1.1): the one font besides SN Pro.
 * It comes from the cache next to the animation cache, never from git, and its
 * SHA-256 is pinned in scripts/data/noto-color-emoji.sha256; a build with any
 * other bytes fails. Only the woff2 is shipped.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const PIN = path.join(import.meta.dirname, "data", "noto-color-emoji.sha256");

export function emojiFontDir(animCache: string): string {
  return path.join(path.dirname(animCache), "noto-color-emoji");
}

export function emojiFontProblems(dir: string): string[] {
  const pins = fs.readFileSync(PIN, "utf8").split("\n").filter((l) => /^[0-9a-f]{64}  /.test(l));
  const want = pins.map((l) => l.slice(66)).find((n) => n.endsWith(".woff2"));
  const hash = pins.find((l) => l.endsWith(`  ${want}`))?.slice(0, 64);
  const file = path.join(dir, "noto-color-emoji.woff2");
  if (!fs.existsSync(file)) return ["noto-color-emoji.woff2: missing"];
  const actual = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  return actual === hash ? [] : [`noto-color-emoji.woff2: hash differs from the pin (${actual})`];
}
