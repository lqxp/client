/**
 * Browser page of richmath.browser.test.ts: messages marked the way the
 * Markdown renderer marks math and diagram nodes, ordinary and hostile,
 * drawn by hydrateRichMath. Development only (served by Vite in the test).
 */
// The app's stylesheets in main.ts order (layers, tokens with SN Pro, then the rest).
import "@/styles/layers.css";
import "@/styles/tokens.css";
import "@/styles.css";
import fr from "@/i18n/fr.json";
import { hydrateRichMath, richMathLabels, type RichMathLabels } from "../hydrate";

declare global {
  interface Window {
    __richmathDone?: boolean;
  }
}

const LABELS: RichMathLabels = {
  showSource: "Source",
  showDrawing: "Drawing",
  diagram: "Diagram",
  refused: {
    tooLong: "Too long to draw: source shown",
    tooComplex: "Too complex to draw: source shown",
    unsupported: "Not supported here: source shown",
    tooSlow: "Took too long to draw: source shown",
    tooBig: "Too big to draw: source shown",
    empty: "Nothing to draw",
    tooMany: "Too many in one message: source shown",
  },
};

type Part = string | { kind: "math-inline" | "math-block" | "diagram"; src: string };

function message(id: string, parts: Part[]): HTMLElement {
  const bubble = document.createElement("div");
  bubble.className = "bubble__text markdown";
  bubble.id = id;
  for (const p of parts) {
    if (typeof p === "string") {
      bubble.append(p);
      continue;
    }
    const el = document.createElement(p.kind === "math-inline" ? "code" : "pre");
    el.dataset.richmath = p.kind;
    el.textContent = p.src;
    bubble.append(el);
  }
  return bubble;
}

const m = (src: string): Part => ({ kind: "math-inline", src });
const b = (src: string): Part => ({ kind: "math-block", src });
const d = (src: string): Part => ({ kind: "diagram", src });

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
const shots = document.createElement("div");
shots.id = "shots";
const formulas = message("formulas", [
  "Euler: ",
  m(String.raw`e^{i\pi} + 1 = 0`),
  ", and the roots are",
  b(String.raw`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`),
  b(String.raw`\sum_{k=1}^{n} k^2 = \frac{n(n+1)(2n+1)}{6} \qquad \int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}`),
  b(String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix}^{-1} = \frac{1}{ad-bc}\begin{pmatrix} d & -b \\ -c & a \end{pmatrix}`),
  "Refused: ",
  m(String.raw`\href{https://evil.example}{click}`),
]);
const diagrams = message("diagrams", [
  d("flowchart TD\n  s[Message typed] --> e{Has math?}\n  e -->|yes| r((Drawn))\n  e -.->|no| t(Plain text)\n  r ==> f[Shown]\n  t --> f"),
  d('graph LR\nA["<img src=x onerror=alert(1)>"] --> B["<script>window.__pwned=1</script>"]'),
  d('graph LR\nA-->B\nclick A "https://evil.example"'),
]);
shots.append(formulas, diagrams);

const hostile = message("hostile", [
  m(String.raw`\url{https://evil.example/u}`),
  m(String.raw`\includegraphics{https://evil.example/i.png}`),
  m(String.raw`\htmlClass{evil}{x}`),
  m(String.raw`\htmlId{evil}{x}`),
  m(String.raw`\htmlData{evil=1}{x}`),
  m(String.raw`\htmlStyle{background:url(https://evil.example/s.png)}{x}`),
  m(String.raw`\def\a{\a\a}\a`),
  m(`${"{".repeat(300)}x${"}".repeat(300)}`),
  m("x+".repeat(1500)),
  m(String.raw`\rule{100000em}{1em}`),
  d("graph TD\nA-->B\nclick A call alert(1)"),
  d("%%{init: {\"securityLevel\": \"loose\"}}%%\ngraph TD\nA-->B"),
  d(`graph TD\n${Array.from({ length: 60 }, (_, i) => `n${i}`).join("\n")}`),
]);
const many = message("many", Array.from({ length: 45 }, (_, i) => m(`x_{${i}}`)));
root.append(shots, hostile, many);

// `?lang=fr`: the French labels of the app, for the screenshots.
const french = (key: string): string => String(key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], fr));
const labels = new URLSearchParams(location.search).get("lang") === "fr" ? richMathLabels(french) : LABELS;
if (labels !== LABELS) document.documentElement.lang = "fr";

void Promise.all([...root.querySelectorAll<HTMLElement>(".bubble__text")].map((el) => hydrateRichMath(el, labels))).then(() => {
  window.__richmathDone = true;
});
