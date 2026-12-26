/**
 * What the composer does with a picked file before the worker sees it.
 * Only raster images can be cleaned of hidden details (re-encoded by the
 * worker); every other file, an SVG or a HEIC photo included, needs the
 * user to accept that its hidden details stay, and keeps only its name.
 */
import { MAX_ATTACHMENT_BYTES, MAX_FILE_NAME_BYTES } from "@/qxp2/protocol";

/** Types the browser decodes on a canvas in Chromium and Firefox. */
const CLEANABLE = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/avif"]);

export type PickedKind = "image" | "file";

export function pickedKind(type: string): PickedKind {
  return CLEANABLE.has(type.toLowerCase()) ? "image" : "file";
}

export function tooLarge(size: number): boolean {
  return size > MAX_ATTACHMENT_BYTES;
}

function unsafe(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x20 || (code >= 0x7f && code <= 0x9f) || char === "/" || char === "\\";
}

/**
 * The name a file keeps: no path, no control character, at most 128 UTF-8
 * bytes cut on a character boundary; `null` when nothing is left (the core
 * refuses an empty name, "." and "..").
 */
export function fileName(name: string): string | null {
  const encoder = new TextEncoder();
  let out = "";
  let bytes = 0;
  for (const char of [...name].filter((c) => !unsafe(c)).join("").trim()) {
    bytes += encoder.encode(char).length;
    if (bytes > MAX_FILE_NAME_BYTES) break;
    out += char;
  }
  return out === "" || out === "." || out === ".." ? null : out;
}
