/**
 * Draws a parsed diagram as SVG built element by element: labels go in
 * through `textContent` only, nothing links or loads, no script, no
 * `foreignObject`. Colours come from the stylesheet (current text colour).
 */
import { layoutDiagram, parseDiagram, type DiagramRefusal, type PlacedNode } from "./diagram";

const SVG = "http://www.w3.org/2000/svg";
const FONT_PX = 14;

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

let ctx: CanvasRenderingContext2D | null | undefined;
function measure(label: string): number {
  if (ctx === undefined) {
    ctx = document.createElement("canvas").getContext("2d");
    if (ctx) ctx.font = `${FONT_PX}px "SN Pro", sans-serif`;
  }
  return ctx ? ctx.measureText(label).width : label.length * FONT_PX * 0.6;
}

function shape(n: PlacedNode): SVGElement {
  const common = { class: "richmath-diagram__node" };
  switch (n.shape) {
    case "circle":
      return el("ellipse", { ...common, cx: n.x, cy: n.y, rx: n.w / 2, ry: n.h / 2 });
    case "diamond":
      return el("polygon", { ...common, points: `${n.x},${n.y - n.h / 2} ${n.x + n.w / 2},${n.y} ${n.x},${n.y + n.h / 2} ${n.x - n.w / 2},${n.y}` });
    case "round":
      return el("rect", { ...common, x: n.x - n.w / 2, y: n.y - n.h / 2, width: n.w, height: n.h, rx: n.h / 2 });
    case "rect":
      return el("rect", { ...common, x: n.x - n.w / 2, y: n.y - n.h / 2, width: n.w, height: n.h, rx: 6 });
  }
}

function text(x: number, y: number, label: string, cls: string): SVGTextElement {
  const t = el("text", { x, y, class: cls, "text-anchor": "middle", "dominant-baseline": "central" });
  t.textContent = label;
  return t;
}

/** The diagram as an `<svg>`, or why it is not drawn. */
export function drawDiagram(src: string, title: string): SVGSVGElement | DiagramRefusal {
  const parsed = parseDiagram(src);
  if ("refused" in parsed) return parsed.refused;
  const l = layoutDiagram(parsed.ok, measure);
  const svg = el("svg", { class: "richmath-diagram__svg", viewBox: `0 0 ${l.width} ${l.height}`, width: l.width, height: l.height, role: "img" });
  const t = el("title", {});
  t.textContent = title;
  svg.append(t);
  const defs = el("defs", {});
  // Ids are page-wide: each svg names its own arrow head.
  const id = `rmd-${crypto.randomUUID()}`;
  const marker = el("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" });
  marker.append(el("path", { d: "M0,0 L10,5 L0,10 z", class: "richmath-diagram__head" }));
  defs.append(marker);
  svg.append(defs);
  for (const e of l.edges) {
    const line = el("line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, class: `richmath-diagram__edge richmath-diagram__edge--${e.line}` });
    if (e.arrow) line.setAttribute("marker-end", `url(#${id})`);
    svg.append(line);
    if (e.label) {
      const mx = (e.x1 + e.x2) / 2;
      const my = (e.y1 + e.y2) / 2;
      const w = measure(e.label) + 8;
      svg.append(el("rect", { x: mx - w / 2, y: my - 10, width: w, height: 20, rx: 4, class: "richmath-diagram__edge-label-bg" }));
      svg.append(text(mx, my, e.label, "richmath-diagram__edge-label"));
    }
  }
  for (const n of l.nodes) {
    svg.append(shape(n));
    svg.append(text(n.x, n.y, n.label, "richmath-diagram__label"));
  }
  return svg;
}
