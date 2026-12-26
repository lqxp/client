import { describe, expect, test } from "bun:test";
import vectors from "./diagram-vectors.json";
import { DIAGRAM_LIMITS, layoutDiagram, parseDiagram, type Diagram } from "./diagram";

describe("diagram subset parser (shared vectors)", () => {
  for (const c of vectors.cases) {
    test(JSON.stringify(c.src).slice(0, 70), () => {
      const r = parseDiagram(c.src);
      if ("refused" in c) expect(r).toEqual({ refused: c.refused as "unsupported" });
      else expect(r).toEqual({ ok: c.ok as Diagram });
    });
  }
});

describe("diagram limits", () => {
  test("too many nodes", () => {
    const lines = Array.from({ length: DIAGRAM_LIMITS.maxNodes + 1 }, (_, i) => `n${i}`);
    expect(parseDiagram(`graph TD\n${lines.join("\n")}`)).toEqual({ refused: "tooBig" });
  });
  test("too many edges", () => {
    const lines = Array.from({ length: DIAGRAM_LIMITS.maxEdges + 1 }, (_, i) => `a${i % 5}-->b${i % 7}`);
    expect(parseDiagram(`graph TD\n${lines.join("\n")}`)).toEqual({ refused: "tooBig" });
  });
  test("too long a source", () => {
    expect(parseDiagram(`graph TD\nA[${"x".repeat(DIAGRAM_LIMITS.maxChars)}]`)).toEqual({ refused: "tooBig" });
  });
  test("too long a label", () => {
    expect(parseDiagram(`graph TD\nA[${"x".repeat(DIAGRAM_LIMITS.maxLabel + 1)}]`)).toEqual({ refused: "tooBig" });
  });
  test("a long chain parses in linear time", () => {
    const src = `graph LR\n${Array.from({ length: 40 }, (_, i) => `n${i}`).join(" --> ")}`;
    const start = performance.now();
    const r = parseDiagram(src);
    expect(performance.now() - start).toBeLessThan(50);
    expect("ok" in r && r.ok.edges.length).toBe(39);
  });
});

const measure = (s: string): number => s.length * 8;

function ok(src: string): Diagram {
  const r = parseDiagram(src);
  if (!("ok" in r)) throw new Error(`refused ${src}`);
  return r.ok;
}

describe("diagram layout", () => {
  test("top-down puts each step below the one before", () => {
    const l = layoutDiagram(ok("graph TD\nA-->B\nB-->C"), measure);
    const [a, b, c] = l.nodes;
    expect(a && b && c && a.y < b.y && b.y < c.y).toBe(true);
    expect(l.width).toBeGreaterThan(0);
    expect(l.height).toBeGreaterThan(0);
  });
  test("left-right and the reversed directions", () => {
    const lr = layoutDiagram(ok("graph LR\nA-->B"), measure).nodes;
    expect(lr[0]!.x).toBeLessThan(lr[1]!.x);
    const rl = layoutDiagram(ok("graph RL\nA-->B"), measure).nodes;
    expect(rl[0]!.x).toBeGreaterThan(rl[1]!.x);
    const bt = layoutDiagram(ok("graph BT\nA-->B"), measure).nodes;
    expect(bt[0]!.y).toBeGreaterThan(bt[1]!.y);
  });
  test("a cycle still lays out, every node inside the box", () => {
    const l = layoutDiagram(ok("graph TD\nA-->B\nB-->C\nC-->A"), measure);
    for (const n of l.nodes) {
      expect(n.x - n.w / 2).toBeGreaterThanOrEqual(0);
      expect(n.y - n.h / 2).toBeGreaterThanOrEqual(0);
      expect(n.x + n.w / 2).toBeLessThanOrEqual(l.width);
      expect(n.y + n.h / 2).toBeLessThanOrEqual(l.height);
    }
    expect(l.edges).toHaveLength(3);
  });
  test("nodes of one rank do not overlap", () => {
    const l = layoutDiagram(ok("graph TD\nA-->B\nA-->C\nA-->D"), measure);
    const row = l.nodes.slice(1).sort((p, q) => p.x - q.x);
    for (let i = 1; i < row.length; i++) expect(row[i]!.x - row[i]!.w / 2).toBeGreaterThan(row[i - 1]!.x + row[i - 1]!.w / 2);
  });
  test("the biggest allowed graph lays out fast", () => {
    const n = DIAGRAM_LIMITS.maxNodes;
    const lines = Array.from({ length: DIAGRAM_LIMITS.maxEdges }, (_, i) => `n${i % n}-->n${(i * 7 + 3) % n}`);
    const d = ok(`graph TD\n${lines.join("\n")}`);
    const start = performance.now();
    layoutDiagram(d, measure);
    expect(performance.now() - start).toBeLessThan(100);
  });
});

describe("hostile diagram sources stay fast", () => {
  const max = DIAGRAM_LIMITS.maxChars;
  for (const [name, body] of [
    ["dash runs", "-".repeat(max - 20)],
    ["open brackets", "A" + "[".repeat(max - 20)],
    ["arrow soup", "A" + "-->".repeat(Math.floor((max - 20) / 3))],
    ["pipes", "A--" + "|".repeat(max - 20)],
    ["quotes", 'A["' + '\\"'.repeat(Math.floor((max - 20) / 2))],
    ["spaces", "A" + " ".repeat(max - 20) + "B"],
    ["semicolons", ";".repeat(max - 20)],
  ] as const)
    test(name, () => {
      const start = performance.now();
      parseDiagram(`graph TD\n${body}`);
      expect(performance.now() - start).toBeLessThan(50);
    });
});

describe("no HTML sink in the renderers", () => {
  const dir = new URL(".", import.meta.url).pathname;
  for (const f of ["hydrate.ts", "mathRender.ts", "diagramRender.ts", "diagram.ts", "RichNode.ts", "feature.ts"])
    test(f, async () => {
      const src = await Bun.file(dir + f).text();
      expect(src).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|DOMParser|createContextualFragment|document\.write|v-html/);
    });
});
