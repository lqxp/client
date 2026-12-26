import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

/**
 * Size gate for the built CSS and JS. Small growth is printed as a warning;
 * one change that adds more than 5 KB gzip, or more than 10 % of the
 * baseline, fails: that is an accidental heavy import, not a feature.
 */
export const MAX_JUMP_BYTES = 5_000;
export const MAX_JUMP_RATIO = 0.1;

export type Sizes = { css: number; js: number };

export function judge(baseline: number, now: number): { delta: number; fail: boolean } {
  const delta = now - baseline;
  return { delta, fail: delta > MAX_JUMP_BYTES || delta > baseline * MAX_JUMP_RATIO };
}

/** gzip -9 bytes of every .css and .js file in `dir` (source maps excluded). */
export function measure(dir: string): Sizes {
  const sizes: Sizes = { css: 0, js: 0 };
  for (const name of fs.readdirSync(dir)) {
    const kind = name.endsWith(".css") ? "css" : name.endsWith(".js") ? "js" : undefined;
    if (!kind) continue;
    sizes[kind] += zlib.gzipSync(fs.readFileSync(path.join(dir, name)), { level: 9 }).length;
  }
  return sizes;
}
