// The KaTeX side, run through the same options the bubble uses
// (string output here; the DOM output is checked in richmath.browser.test.ts).
import { describe, expect, test } from "bun:test";
import { MATH_LIMITS, precheckTex } from "./limits";
import { typesetToString } from "./mathRender";
import hostile from "./math-hostile-vectors.json";

function html(tex: string, display = false): string {
  const r = typesetToString(tex, display);
  if (typeof r !== "object") throw new Error(`refused ${tex}: ${r}`);
  return r.html;
}

const refusal = (tex: string, display = false): string | null => {
  const start = performance.now();
  const r = typesetToString(tex, display);
  expect(performance.now() - start).toBeLessThan(1500);
  return typeof r === "object" ? null : r;
};

describe("ordinary formulas render", () => {
  for (const tex of [
    "E = mc^2",
    String.raw`\frac{a}{b}`,
    String.raw`\sum_{i=1}^{n} i = \frac{n(n+1)}{2}`,
    String.raw`\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}`,
    String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`,
    String.raw`\mathbb{R} \to \mathcal{F}`,
    String.raw`\text{si } x > 0`,
    String.raw`\text{привет} + x`,
  ])
    test(tex, () => expect(html(tex, true)).toContain("katex"));
});

describe("trust-gated commands are refused, never rendered", () => {
  for (const tex of [
    String.raw`\href{https://evil.example}{x}`,
    String.raw`\href{javascript:alert(1)}{x}`,
    String.raw`\url{https://evil.example}`,
    String.raw`\includegraphics{https://evil.example/a.png}`,
    String.raw`\includegraphics[height=1em]{/a.png}`,
    String.raw`\htmlClass{x}{y}`,
    String.raw`\htmlId{x}{y}`,
    String.raw`\htmlData{a=b}{y}`,
    String.raw`\htmlStyle{background:url(https://evil.example)}{y}`,
    String.raw`\def\h{\href}\h{https://evil.example}{x}`,
  ])
    test(tex, () => expect(refusal(tex)).toBe("unsupported"));
  test("nothing of a refused formula reaches the output", () => {
    const r = typesetToString(String.raw`x + \href{https://evil.example}{y}`, false);
    expect(r).toBe("unsupported");
  });
});

describe("macro loops and bombs", () => {
  for (const tex of [
    String.raw`\def\a{\a\a}\a`,
    String.raw`\def\a{\a}\a`,
    String.raw`\newcommand{\a}{\a\a}\a`,
    String.raw`\gdef\x{\x x}\x`,
    String.raw`\def\a{xxxxxxxxxx}\def\b{\a\a\a\a\a\a\a\a\a\a}\def\c{\b\b\b\b\b\b\b\b\b\b}\def\d{\c\c\c\c\c\c\c\c\c\c}\d`,
  ])
    test(tex, () => expect(refusal(tex)).toBe("tooComplex"));

  test("a \\gdef in one formula does not leak into the next", () => {
    html(String.raw`\gdef\leak{LEAKED}x`);
    expect(refusal(String.raw`\leak`)).toBe("unsupported");
  });
});

describe("size and nesting limits", () => {
  test("too long a source", () => expect(refusal("x+".repeat(MATH_LIMITS.maxChars))).toBe("tooLong"));
  for (const [name, tex] of [
    ["braces", `${"{".repeat(500)}x${"}".repeat(500)}`],
    ["fractions", `${String.raw`\frac{`.repeat(100)}x${"}{1}".repeat(100)}`],
    ["left/right", `${String.raw`\left(`.repeat(100)}x${String.raw`\right)`.repeat(100)}`],
    ["environments", `${String.raw`\begin{matrix}`.repeat(60)}x${String.raw`\end{matrix}`.repeat(60)}`],
    ["unbraced superscripts", `${"x^".repeat(450)}x`],
  ] as const)
    test(`deep ${name}`, () => expect(refusal(tex)).toBe("tooComplex"));
  test("huge sizes are capped to maxSize, not drawn huge", () => {
    for (const tex of [String.raw`\rule{100000em}{1em}`, String.raw`\kern100000em x`, String.raw`\hspace{100000em}x`]) {
      // The source stays in the MathML annotation; the drawing is capped.
      const out = html(tex).replace(/<annotation[^]*?<\/annotation>/, "");
      expect(out).not.toContain("100000");
      expect(out).toContain(`${MATH_LIMITS.maxSize}em`);
    }
  });
  test("many glyphs stay under the output limit or are refused", () => {
    const row = String.raw`\sum\int\prod&`.repeat(30);
    const tex = String.raw`\begin{matrix}` + `${row}\\\\`.repeat(4) + String.raw`\end{matrix}`;
    const r = typesetToString(tex, true);
    if (typeof r === "object") expect(r.html.split("<").length).toBeLessThanOrEqual(MATH_LIMITS.maxNodes);
    else expect(r).toBe("tooComplex");
  });
});

describe("unicode tricks and broken input never throw", () => {
  for (const tex of ["‮x+y‬", "x​y﻿", "́́", "𝑥 + 💥", "\\\u0000", "x^{\u{10FFFF}}", "\\", "{", "}", "&", "#1", "^^", String.raw`\begin{array}{`, String.raw`\end{matrix}`]) {
    test(JSON.stringify(tex), () => {
      expect(() => typesetToString(tex, false)).not.toThrow();
      expect(() => typesetToString(tex, true)).not.toThrow();
    });
  }
});

describe("precheck", () => {
  test("escaped braces do not count as nesting", () => expect(precheckTex(String.raw`\{`.repeat(100))).toBeNull());
  test("ordinary formula passes", () => expect(precheckTex(String.raw`\frac{a}{b}`)).toBeNull());
});

describe("shared hostile vectors (also run by the app)", () => {
  for (const c of hostile.cases)
    test(JSON.stringify(c.tex).slice(0, 70), () => {
      const got = refusal(c.tex, true);
      expect(got).not.toBeNull();
      if (c.want !== "any") expect(got).toBe(c.want);
    });
});
