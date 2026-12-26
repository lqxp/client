/**
 * SN Pro is the only text font the client ships. The build fails on any
 * other font file in dist/ or any @font-face for another family; the unit
 * test runs the same checks on the sources. Two exceptions: KaTeX's math
 * fonts, as KaTeX's own files, declared only in the stylesheet of
 * the lazy math chunk (src/features/richmath/mathRender.ts), so they draw
 * formulas and nothing else; and the Noto Color Emoji COLRv1 font
 * (OFL), exactly one file, declared with a unicode-range limited to emoji.
 */
import fs from "node:fs";
import path from "node:path";

const EMOJI_FILE = /^noto-color-emoji-[\w-]+\.woff2$/;
const FONT_FILE = /\.(woff2?|ttf|otf|eot)$/i;
const SN_PRO_FILE = /^sn-pro-[\w-]+\.woff2$/;
const KATEX_FILE = /^KaTeX_[A-Za-z0-9]+-[A-Za-z]+-[\w-]+\.(woff2|woff|ttf)$/;
const KATEX_FAMILY = /^KaTeX_[A-Za-z0-9]+$/;
const MATH_CHUNK_CSS = /(^|\/)mathRender-[\w-]+\.css$/;
const FONT_FACE = /@font-face\s*\{([^}]*)\}/g;
const FAMILY = /font-family\s*:\s*(["']?)([^;"'}]+)\1/;

export function fontFileProblems(files: readonly string[]): string[] {
  const fonts = files.filter((f) => FONT_FILE.test(f));
  const emoji = fonts.filter((f) => EMOJI_FILE.test(path.basename(f)));
  return [
    ...fonts
      .filter((f) => !SN_PRO_FILE.test(path.basename(f)) && !KATEX_FILE.test(path.basename(f)) && !EMOJI_FILE.test(path.basename(f)))
      .map((f) => `font file other than SN Pro: ${f}`),
    ...emoji.slice(1).map((f) => `second emoji font file: ${f}`)
  ];
}

export function fontFaceProblems(css: string, where: string): string[] {
  const problems: string[] = [];
  for (const [, body = ""] of css.matchAll(FONT_FACE)) {
    const family = FAMILY.exec(body)?.[2]?.trim();
    if (family === "SN Pro") continue;
    if (family === "Noto Color Emoji") {
      if (!/unicode-range\s*:/.test(body)) problems.push(`${where}: @font-face for Noto Color Emoji without unicode-range`);
      continue;
    }
    if (family !== undefined && KATEX_FAMILY.test(family)) {
      if (!MATH_CHUNK_CSS.test(where)) problems.push(`${where}: @font-face for ${family} outside the math chunk`);
      continue;
    }
    problems.push(`${where}: @font-face for ${family ?? "an unnamed family"}`);
  }
  return problems;
}

export function listFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, out);
    else out.push(full);
  }
  return out;
}

/** Checks a finished build directory: font files and every stylesheet. */
export function buildFontProblems(outDir: string): string[] {
  const files = listFiles(outDir);
  return [
    ...fontFileProblems(files),
    ...files.filter((f) => f.endsWith(".css")).flatMap((f) => fontFaceProblems(fs.readFileSync(f, "utf8"), path.relative(outDir, f))),
  ];
}
