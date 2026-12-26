/**
 * Turns the math and diagram nodes of a rendered message into drawings.
 * The Markdown renderer marks them `data-richmath="math-inline"`,
 * `"math-block"` or `"diagram"`, with the source as their text. KaTeX and
 * the diagram code load on first use (own chunks). Each drawing
 * keeps its source a tap away ("show source"); a refused one shows the
 * source with a short note saying why.
 */
import "./richmath.css";
import { MATH_LIMITS, type MathRefusal } from "./limits";
import type { DiagramRefusal } from "./diagram";

export type RichRefusal = MathRefusal | DiagramRefusal | "tooMany";

export interface RichMathLabels {
  readonly showSource: string;
  readonly showDrawing: string;
  readonly diagram: string;
  readonly refused: Readonly<Record<RichRefusal, string>>;
}

export const RICHMATH_SELECTOR = "[data-richmath]";
const KINDS = new Set(["math-inline", "math-block", "diagram"]);

function note(text: string, block: boolean): HTMLElement {
  const n = document.createElement(block ? "div" : "span");
  n.className = "richmath__note";
  n.textContent = text;
  return n;
}

function source(text: string, block: boolean): HTMLElement {
  const code = document.createElement("code");
  code.className = block ? "richmath__src richmath__src--block" : "richmath__src";
  code.textContent = text;
  return code;
}

/** Wrapper holding drawing and source; the toggle swaps which one shows. */
function toggleable(out: Element, src: string, block: boolean, labels: RichMathLabels): HTMLElement {
  const wrap = document.createElement(block ? "div" : "span");
  wrap.className = block ? "richmath richmath--block" : "richmath richmath--inline";
  const code = source(src, block);
  code.hidden = true;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "codeblock__copy richmath__toggle";
  button.setAttribute("aria-pressed", "false");
  button.textContent = labels.showSource;
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    const showing = code.hidden;
    code.hidden = !showing;
    (out as HTMLElement).hidden = showing;
    button.setAttribute("aria-pressed", String(showing));
    button.textContent = showing ? labels.showDrawing : labels.showSource;
  });
  wrap.append(out, code, button);
  return wrap;
}

function refused(src: string, block: boolean, why: RichRefusal, labels: RichMathLabels): HTMLElement {
  const wrap = document.createElement(block ? "div" : "span");
  wrap.className = block ? "richmath richmath--block richmath--refused" : "richmath richmath--inline richmath--refused";
  wrap.append(source(src, block), note(labels.refused[why], block));
  return wrap;
}

/** Draws every marked node under `root`; safe to call again (drawn nodes lose the mark). */
export async function hydrateRichMath(root: HTMLElement, labels: RichMathLabels): Promise<void> {
  const found = [...root.querySelectorAll<HTMLElement>(RICHMATH_SELECTOR)].filter((e) => KINDS.has(e.dataset.richmath ?? ""));
  if (found.length === 0) return;
  const needsMath = found.some((e) => e.dataset.richmath !== "diagram");
  const needsDiagram = found.some((e) => e.dataset.richmath === "diagram");
  const [math, diagram] = await Promise.all([needsMath ? import("./mathRender") : null, needsDiagram ? import("./diagramRender") : null]);
  found.forEach((el, i) => {
    if (!el.isConnected) return;
    const kind = el.dataset.richmath;
    const src = el.textContent ?? "";
    const block = kind !== "math-inline";
    if (i >= MATH_LIMITS.maxPerMessage) {
      el.replaceWith(refused(src, block, "tooMany", labels));
      return;
    }
    if (kind === "diagram") {
      const svg = diagram?.drawDiagram(src, labels.diagram) ?? "unsupported";
      const out = document.createElement("div");
      out.className = "richmath__out richmath__out--diagram";
      if (typeof svg === "string") el.replaceWith(refused(src, true, svg, labels));
      else {
        out.append(svg);
        el.replaceWith(toggleable(out, src, true, labels));
      }
      return;
    }
    const out = document.createElement(block ? "div" : "span");
    out.className = "richmath__out";
    // typeset returns null when drawn: `??` would turn that success into a refusal.
    const why = math ? math.typeset(out, src, block) : "unsupported";
    el.replaceWith(why === null ? toggleable(out, src, block, labels) : refused(src, block, why, labels));
  });
}

/** The labels from the app's translations (`useI18n().t`). */
export function richMathLabels(t: (key: string) => string): RichMathLabels {
  return {
    showSource: t("richmath.showSource"),
    showDrawing: t("richmath.showDrawing"),
    diagram: t("richmath.diagram"),
    refused: {
      tooLong: t("richmath.refused.tooLong"),
      tooComplex: t("richmath.refused.tooComplex"),
      unsupported: t("richmath.refused.unsupported"),
      tooSlow: t("richmath.refused.tooSlow"),
      tooBig: t("richmath.refused.tooBig"),
      empty: t("richmath.refused.empty"),
      tooMany: t("richmath.refused.tooMany"),
    },
  };
}
