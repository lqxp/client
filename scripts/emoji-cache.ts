/**
 * Where the emoji sources and packed bundles live: outside every repository
 * (they are large and their licences differ from ours). `QXP_EMOJI_CACHE`
 * wins; otherwise the first `assets-cache/noto-anim` found above `from`.
 */
import fs from "node:fs";
import path from "node:path";

export function emojiCacheDir(from: string): string {
  const configured = process.env["QXP_EMOJI_CACHE"];
  if (configured) return path.resolve(configured);
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "assets-cache", "noto-anim");
    if (fs.existsSync(candidate)) return candidate;
    if (path.dirname(dir) === dir) throw new Error(`no assets-cache/noto-anim above ${from}: create it or set QXP_EMOJI_CACHE, then run \`bun scripts/gen-emoji.ts fetch && bun scripts/gen-emoji.ts pack\``);
  }
}
