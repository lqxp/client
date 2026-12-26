/**
 * Mermaid-style diagrams, a small bounded subset drawn on the
 * device: `graph` / `flowchart` with a direction, nodes `id`, `id[rect]`,
 * `id(round)`, `id((circle))`, `id{diamond}`, labels optionally in quotes,
 * and edges `-->`, `---`, `-.->`, `-.-`, `==>`, `===` with an optional
 * `|label|`, chained on one line, statements split by newlines or `;`.
 *
 * Everything else is refused and the source is shown: `click`, `href`,
 * `call`, `style`, `classDef`, `:::`, `subgraph`, `%%{init}%%`
 * directives, other diagram kinds. Labels are plain text, never markup.
 * The app has the same parser in Kotlin; `diagram-vectors.json` holds the
 * cases both must agree on.
 */

export type Shape = "rect" | "round" | "circle" | "diamond";
export type Line = "solid" | "dotted" | "thick";

export interface DiagramNode {
  readonly id: string;
  readonly label: string;
  readonly shape: Shape;
}

export interface DiagramEdge {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly line: Line;
  readonly arrow: boolean;
}

export interface Diagram {
  readonly dir: "TD" | "LR" | "BT" | "RL";
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
}

export type DiagramRefusal = "tooBig" | "unsupported" | "empty";
export type ParsedDiagram = { readonly ok: Diagram } | { readonly refused: DiagramRefusal };

export const DIAGRAM_LIMITS = { maxChars: 4000, maxNodes: 50, maxEdges: 100, maxLabel: 80, maxId: 40 } as const;

const KEYWORDS = new Set(["click", "href", "call", "callback", "style", "classDef", "class", "linkStyle", "subgraph", "end", "direction"]);
const OPS: readonly (readonly [string, Line, boolean])[] = [
  ["-.->", "dotted", true],
  ["-.-", "dotted", false],
  ["-->", "solid", true],
  ["---", "solid", false],
  ["==>", "thick", true],
  ["===", "thick", false],
];
const OPENERS: readonly (readonly [string, string, Shape])[] = [
  ["((", "))", "circle"],
  ["(", ")", "round"],
  ["[", "]", "rect"],
  ["{", "}", "diamond"],
];
const ID_CHAR = /[A-Za-z0-9_]/;
const FORBIDDEN_IN_LABEL = /[[\](){}|"\n]/;

class Refused extends Error {
  constructor(readonly reason: DiagramRefusal) {
    super(reason);
  }
}

export function parseDiagram(src: string): ParsedDiagram {
  try {
    return { ok: parse(src) };
  } catch (e) {
    if (e instanceof Refused) return { refused: e.reason };
    throw e;
  }
}

function parse(raw: string): Diagram {
  if (raw.length > DIAGRAM_LIMITS.maxChars) throw new Refused("tooBig");
  const lines = raw.replace(/\r/g, "").split("\n");
  let i = 0;
  // Comments and blank lines before the header.
  for (; i < lines.length; i++) {
    const t = (lines[i] ?? "").trim();
    if (t.startsWith("%%{")) throw new Refused("unsupported");
    if (t !== "" && !t.startsWith("%%")) break;
  }
  const header = (lines[i] ?? "").trim();
  if (header === "") throw new Refused("empty");
  const m = /^(?:graph|flowchart)(?:\s+(TD|TB|LR|RL|BT))?\s*;?$/.exec(header);
  if (!m) throw new Refused("unsupported");
  const dir: Diagram["dir"] = m[1] === "LR" || m[1] === "RL" || m[1] === "BT" ? m[1] : "TD";
  const body = lines.slice(i + 1).join("\n");

  const nodes = new Map<string, { label: string; shape: Shape }>();
  const edges: DiagramEdge[] = [];
  let pos = 0;
  const at = (s: string): boolean => body.startsWith(s, pos);
  const skipSpaces = (): void => {
    while (body[pos] === " " || body[pos] === "\t") pos++;
  };
  const endOfStatement = (): boolean => pos >= body.length || body[pos] === "\n" || body[pos] === ";";
  const checkLabel = (label: string): string => {
    if (FORBIDDEN_IN_LABEL.test(label)) throw new Refused("unsupported");
    const t = label.trim();
    if (t.length > DIAGRAM_LIMITS.maxLabel) throw new Refused("tooBig");
    return t;
  };

  const readId = (): string => {
    const start = pos;
    while (pos < body.length && ID_CHAR.test(body[pos] ?? "")) pos++;
    const id = body.slice(start, pos);
    if (id === "") throw new Refused("unsupported");
    if (id.length > DIAGRAM_LIMITS.maxId) throw new Refused("tooBig");
    return id;
  };

  const readLabel = (closer: string): string => {
    let label: string;
    if (body[pos] === '"') {
      const end = body.indexOf('"', pos + 1);
      if (end < 0) throw new Refused("unsupported");
      label = body.slice(pos + 1, end);
      if (label.includes("\n")) throw new Refused("unsupported");
      pos = end + 1;
      if (!at(closer)) throw new Refused("unsupported");
      if (label.trim().length > DIAGRAM_LIMITS.maxLabel) throw new Refused("tooBig");
      label = label.trim();
    } else {
      const end = body.indexOf(closer, pos);
      if (end < 0) throw new Refused("unsupported");
      label = checkLabel(body.slice(pos, end));
      pos = end;
    }
    pos += closer.length;
    return label;
  };

  const readNode = (): string => {
    const id = readId();
    const opener = OPENERS.find(([o]) => at(o));
    if (opener) {
      pos += opener[0].length;
      nodes.set(id, { label: readLabel(opener[1]), shape: opener[2] });
    } else if (!nodes.has(id)) {
      nodes.set(id, { label: id, shape: "rect" });
    }
    if (nodes.size > DIAGRAM_LIMITS.maxNodes) throw new Refused("tooBig");
    return id;
  };

  while (pos < body.length) {
    skipSpaces();
    if (endOfStatement()) {
      pos++;
      continue;
    }
    if (at("%%")) {
      if (at("%%{")) throw new Refused("unsupported");
      const nl = body.indexOf("\n", pos);
      pos = nl < 0 ? body.length : nl;
      continue;
    }
    const word = /^[A-Za-z0-9_]*/.exec(body.slice(pos, pos + DIAGRAM_LIMITS.maxId + 1))?.[0] ?? "";
    if (KEYWORDS.has(word)) throw new Refused("unsupported");
    let from = readNode();
    for (;;) {
      skipSpaces();
      if (endOfStatement()) break;
      const op = OPS.find(([s]) => at(s));
      if (!op) throw new Refused("unsupported");
      pos += op[0].length;
      let label = "";
      if (body[pos] === "|") {
        const end = body.indexOf("|", pos + 1);
        if (end < 0) throw new Refused("unsupported");
        label = checkLabel(body.slice(pos + 1, end));
        pos = end + 1;
      }
      skipSpaces();
      const to = readNode();
      edges.push({ from, to, label, line: op[1], arrow: op[2] });
      if (edges.length > DIAGRAM_LIMITS.maxEdges) throw new Refused("tooBig");
      from = to;
    }
  }
  if (nodes.size === 0) throw new Refused("empty");
  return { dir, nodes: [...nodes].map(([id, n]) => ({ id, label: n.label, shape: n.shape })), edges };
}

export interface PlacedNode extends DiagramNode {
  /** Centre and size, in px. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PlacedEdge extends DiagramEdge {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface DiagramLayout {
  readonly nodes: readonly PlacedNode[];
  readonly edges: readonly PlacedEdge[];
  readonly width: number;
  readonly height: number;
}

const PAD_X = 14;
const NODE_H = 34;
const MAIN_GAP = 44;
const CROSS_GAP = 20;
const MARGIN = 6;

/**
 * Layered layout: ranks by longest path (edges that close a cycle are
 * reversed for ranking), one barycentre pass to order each rank, straight
 * edges clipped to the node outlines. `measure` gives a label's width in px.
 */
export function layoutDiagram(d: Diagram, measure: (label: string) => number): DiagramLayout {
  const n = d.nodes.length;
  const index = new Map(d.nodes.map((node, i) => [node.id, i]));
  const at = <T>(a: readonly T[], i: number): T => {
    const v = a[i];
    if (v === undefined) throw new RangeError(`index ${i}`);
    return v;
  };
  const out: number[][] = Array.from({ length: n }, () => []);
  for (const e of d.edges) {
    const a = index.get(e.from) ?? 0;
    const b = index.get(e.to) ?? 0;
    if (a !== b) at(out, a).push(b);
  }
  // Depth-first search; an edge to a node still on the stack closes a cycle
  // and is reversed for ranking.
  const state = new Array<number>(n).fill(0);
  const dag: number[][] = Array.from({ length: n }, () => []);
  for (let s = 0; s < n; s++) {
    if (state[s] !== 0) continue;
    const stack: [number, number][] = [[s, 0]];
    state[s] = 1;
    while (stack.length > 0) {
      const top = at(stack, stack.length - 1);
      const [v, k] = top;
      const next = at(out, v)[k];
      if (next === undefined) {
        state[v] = 2;
        stack.pop();
        continue;
      }
      top[1] = k + 1;
      if (state[next] === 1) at(dag, next).push(v);
      else {
        at(dag, v).push(next);
        if (state[next] === 0) {
          state[next] = 1;
          stack.push([next, 0]);
        }
      }
    }
  }
  // Longest path over the acyclic graph, in Kahn order.
  const indeg = new Array<number>(n).fill(0);
  for (const targets of dag) for (const t of targets) indeg[t] = at(indeg, t) + 1;
  const rank = new Array<number>(n).fill(0);
  const queue = [...Array(n).keys()].filter((v) => indeg[v] === 0);
  for (let q = 0; q < queue.length; q++) {
    const v = at(queue, q);
    for (const t of at(dag, v)) {
      rank[t] = Math.max(at(rank, t), at(rank, v) + 1);
      indeg[t] = at(indeg, t) - 1;
      if (indeg[t] === 0) queue.push(t);
    }
  }
  const ranks: number[][] = [];
  for (let v = 0; v < n; v++) (ranks[at(rank, v)] ??= []).push(v);
  // One barycentre pass: each rank follows the order of its predecessors.
  const order = new Array<number>(n).fill(0);
  const preds: number[][] = Array.from({ length: n }, () => []);
  for (let v = 0; v < n; v++) for (const t of at(dag, v)) at(preds, t).push(v);
  ranks.forEach((row, r) => {
    if (r > 0) {
      const bary = new Map(
        row.map((v) => {
          const p = at(preds, v);
          return [v, p.length > 0 ? p.reduce((s, u) => s + at(order, u), 0) / p.length : 0] as const;
        }),
      );
      row.sort((a, b) => (bary.get(a) ?? 0) - (bary.get(b) ?? 0));
    }
    row.forEach((v, i) => (order[v] = i));
  });

  const size = d.nodes.map((node) => {
    const w = Math.max(40, measure(node.label) + 2 * PAD_X);
    if (node.shape === "diamond") return { w: w * 1.5, h: NODE_H * 1.6 };
    if (node.shape === "circle") {
      const s = Math.max(w, NODE_H);
      return { w: s, h: s };
    }
    return { w, h: NODE_H };
  });
  const horizontal = d.dir === "LR" || d.dir === "RL";
  const mainSize = (v: number): number => (horizontal ? at(size, v).w : at(size, v).h);
  const crossSize = (v: number): number => (horizontal ? at(size, v).h : at(size, v).w);
  const rankMain = ranks.map((row) => Math.max(...row.map(mainSize)));
  const rowCross = ranks.map((row) => row.reduce((s, v) => s + crossSize(v), 0) + CROSS_GAP * (row.length - 1));
  const totalCross = Math.max(...rowCross);
  const totalMain = rankMain.reduce((s, m) => s + m, 0) + MAIN_GAP * (ranks.length - 1);
  const main = new Array<number>(n).fill(0);
  const cross = new Array<number>(n).fill(0);
  let m = 0;
  ranks.forEach((row, r) => {
    const thick = at(rankMain, r);
    let c = (totalCross - at(rowCross, r)) / 2;
    for (const v of row) {
      main[v] = m + thick / 2;
      cross[v] = c + crossSize(v) / 2;
      c += crossSize(v) + CROSS_GAP;
    }
    m += thick + MAIN_GAP;
  });
  const reversed = d.dir === "BT" || d.dir === "RL";
  const nodes: PlacedNode[] = d.nodes.map((node, v) => {
    const mm = reversed ? totalMain - at(main, v) : at(main, v);
    const cc = at(cross, v);
    return { ...node, x: MARGIN + (horizontal ? mm : cc), y: MARGIN + (horizontal ? cc : mm), w: at(size, v).w, h: at(size, v).h };
  });
  const edges: PlacedEdge[] = d.edges.map((e) => {
    const a = at(nodes, index.get(e.from) ?? 0);
    const b = at(nodes, index.get(e.to) ?? 0);
    if (a === b) return { ...e, x1: a.x + a.w / 2, y1: a.y, x2: a.x, y2: a.y - a.h / 2 };
    const [x1, y1] = clip(a, b.x, b.y);
    const [x2, y2] = clip(b, a.x, a.y);
    return { ...e, x1, y1, x2, y2 };
  });
  return {
    nodes,
    edges,
    width: 2 * MARGIN + (horizontal ? totalMain : totalCross),
    height: 2 * MARGIN + (horizontal ? totalCross : totalMain),
  };
}

/** Where the segment from the centre of `n` towards (tx, ty) leaves its outline. */
function clip(n: PlacedNode, tx: number, ty: number): [number, number] {
  const dx = tx - n.x;
  const dy = ty - n.y;
  if (dx === 0 && dy === 0) return [n.x, n.y];
  const hw = n.w / 2;
  const hh = n.h / 2;
  let t: number;
  if (n.shape === "diamond") t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  else if (n.shape === "circle") t = hw / Math.hypot(dx, dy);
  else t = Math.min(dx === 0 ? Infinity : hw / Math.abs(dx), dy === 0 ? Infinity : hh / Math.abs(dy));
  return [n.x + dx * t, n.y + dy * t];
}
