/**
 * Hard limits of the on-device renderers. Over any of them the
 * message shows the source with a short note instead of a drawing.
 */
export const MATH_LIMITS = {
  /** Longest formula source, in UTF-16 units. */
  maxChars: 2000,
  /** Deepest nesting of groups, `\left…\right` and environments. */
  maxDepth: 24,
  /** Most commands, `^` and `_` in one formula (unbraced chains nest too). */
  maxCommands: 400,
  /** KaTeX `maxExpand`: macro expansions per formula. */
  maxExpand: 300,
  /** KaTeX `maxSize`: any user-given size is capped to this many em. */
  maxSize: 10,
  /** Most elements in one rendered formula. */
  maxNodes: 6000,
  /** A formula that took longer than this is replaced by its source. */
  maxMs: 250,
  /** Most formulas and diagrams drawn in one message; the rest stay source. */
  maxPerMessage: 40,
} as const;

export type MathRefusal = "tooLong" | "tooComplex" | "unsupported" | "tooSlow";

const OPEN = /\\begin\b|\\left\b|\{/y;
const CLOSE = /\\end\b|\\right\b|\}/y;

/** The checks done before KaTeX sees the source: length and nesting. */
export function precheckTex(tex: string): MathRefusal | null {
  if (tex.length > MATH_LIMITS.maxChars) return "tooLong";
  let depth = 0;
  let commands = 0;
  for (let i = 0; i < tex.length; i++) {
    const c = tex[i];
    if (c === "\\" && (tex[i + 1] === "{" || tex[i + 1] === "}" || tex[i + 1] === "\\")) {
      i++;
      continue;
    }
    OPEN.lastIndex = i;
    CLOSE.lastIndex = i;
    if (OPEN.test(tex)) {
      depth++;
      if (depth > MATH_LIMITS.maxDepth) return "tooComplex";
    } else if (CLOSE.test(tex)) depth--;
    if (c === "\\" || c === "^" || c === "_") {
      if (++commands > MATH_LIMITS.maxCommands) return "tooComplex";
    }
  }
  return null;
}
