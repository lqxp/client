/**
 * KaTeX, bundled and loaded only with the first formula (its own chunk),
 * with every option that bounds it: no trust (\href,
 * \url, \includegraphics, \html* refused), strict, capped sizes and macro
 * expansion, a fresh macro table per formula so a \gdef never leaks into
 * another message. Its fonts come from our server with this chunk's CSS.
 * richmath.css also styles KaTeX's own `katex-display` box (made by KaTeX, not by us).
 */
import { render, renderToString, type KatexOptions } from "katex";
import "katex/dist/katex.min.css";
import { MATH_LIMITS, precheckTex, type MathRefusal } from "./limits";

function options(display: boolean, onTrust: () => void): KatexOptions {
  return {
    displayMode: display,
    throwOnError: true,
    strict: "error",
    trust: () => {
      onTrust();
      return false;
    },
    maxSize: MATH_LIMITS.maxSize,
    maxExpand: MATH_LIMITS.maxExpand,
    macros: {},
    globalGroup: false,
    output: "htmlAndMathml",
  };
}

function classify(e: unknown, trusted: boolean): MathRefusal {
  if (trusted) return "unsupported";
  // A stack overflow on deep input is a limit, like KaTeX's own expansion cap.
  if (e instanceof RangeError) return "tooComplex";
  const msg = e instanceof Error ? e.message : "";
  return /Too many expansions|maxExpand|too deep/i.test(msg) ? "tooComplex" : "unsupported";
}

function run<T>(tex: string, display: boolean, draw: (o: KatexOptions) => T): T | MathRefusal {
  const pre = precheckTex(tex);
  if (pre) return pre;
  let trusted = false;
  try {
    const out = draw(options(display, () => (trusted = true)));
    return trusted ? "unsupported" : out;
  } catch (e) {
    return classify(e, trusted);
  }
}

/** String output, for the unit tests of the options (no DOM there). */
export function typesetToString(tex: string, display: boolean): { html: string } | MathRefusal {
  return run(tex, display, (o) => {
    const html = renderToString(tex, o);
    if (html.split("<").length > MATH_LIMITS.maxNodes) throw new RangeError("output");
    return { html };
  });
}

/**
 * Draws `tex` into `target` (built with DOM calls by KaTeX, no HTML string
 * parsing). Returns why it did not when it did not; `target` is then empty.
 */
export function typeset(target: HTMLElement, tex: string, display: boolean): MathRefusal | null {
  const start = performance.now();
  const r = run(tex, display, (o) => {
    render(tex, target, o);
    return null;
  });
  let refusal: MathRefusal | null = r;
  if (refusal === null && target.getElementsByTagName("*").length > MATH_LIMITS.maxNodes) refusal = "tooComplex";
  if (refusal === null && performance.now() - start > MATH_LIMITS.maxMs) refusal = "tooSlow";
  if (refusal !== null) target.replaceChildren();
  return refusal;
}
