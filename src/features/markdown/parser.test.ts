// The Markdown parser against the vectors it shares with the Kotlin parser of
// the apps, and against hostile input (K1: nothing a message holds may become
// markup, a script link or unbounded work).
// Run: bun test src/features/markdown/parser.test.ts
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { highlight } from "./highlight";
import { MAX_DEPTH, MAX_INPUT, parseMarkdown, safeHref, usesMarkdown, type Block, type Inline } from "./parser";

interface Vector {
  name: string;
  in: string;
  out: Block[];
}

const VECTORS: Vector[] = JSON.parse(readFileSync(new URL("../../../../lqxp/crates/qxp-vectors/data/markdown.json", import.meta.url), "utf8")) as Vector[];

describe("shared vectors", () => {
  test("the file is not empty and names are unique", () => {
    expect(VECTORS.length).toBeGreaterThan(80);
    expect(new Set(VECTORS.map((v) => v.name)).size).toBe(VECTORS.length);
  });
  for (const v of VECTORS) test(v.name, () => expect(parseMarkdown(v.in)).toEqual(v.out));
});

const BLOCK_KINDS = new Set(["p", "h", "quote", "ul", "ol", "code", "math-block", "diagram", "table"]);
const INLINE_KINDS = new Set(["text", "br", "strong", "em", "del", "spoiler", "code", "math-inline", "mention", "link"]);

/** Every node of a tree, checking the closed set of kinds and the link rule. */
function walk(blocks: readonly Block[]): { depth: number; count: number } {
  let count = 0;
  let max = 0;
  const inlines = (nodes: readonly Inline[], d: number): void => {
    for (const n of nodes) {
      count++;
      expect(INLINE_KINDS.has(n.t)).toBe(true);
      max = Math.max(max, d);
      if (n.t === "link") expect(safeHref(n.href)).toBe(true);
      if ("c" in n) inlines(n.c, d + 1);
    }
  };
  const blocksOf = (list: readonly Block[], d: number): void => {
    for (const b of list) {
      count++;
      expect(BLOCK_KINDS.has(b.t)).toBe(true);
      max = Math.max(max, d);
      if (b.t === "p" || b.t === "h") inlines(b.c, 0);
      else if (b.t === "quote") blocksOf(b.c, d + 1);
      else if (b.t === "ul" || b.t === "ol") for (const item of b.items) blocksOf(item, d + 1);
      else if (b.t === "table") {
        for (const c of b.head) inlines(c, 0);
        for (const r of b.rows) for (const c of r) inlines(c, 0);
      }
    }
  };
  blocksOf(blocks, 0);
  return { depth: max, count };
}

describe("hostile input", () => {
  test("HTML and script stay text", () => {
    const tree = parseMarkdown('<img src=x onerror=alert(1)><script>alert(2)</script> <a href="javascript:x">y</a>');
    expect(tree).toEqual([{ t: "p", c: [{ t: "text", v: '<img src=x onerror=alert(1)><script>alert(2)</script> <a href="javascript:x">y</a>' }] }]);
  });

  test("only http, https and mailto become links", () => {
    for (const url of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x", "file:///etc/passwd", "//evil.org", "/relative", "https://", "http:///x", "java\nscript:x", "https://a.org/\u0000", "https://a.org/ b", "https://a.org/​"]) {
      const tree = parseMarkdown(`[x](${url})`);
      expect(JSON.stringify(tree)).not.toContain('"link"');
    }
    for (const url of ["https://a.org", "http://a.org/x?y=1#z", "mailto:a@b.org"]) expect(JSON.stringify(parseMarkdown(`[x](${url})`))).toContain('"link"');
  });

  test("a link target is kept whole, so the page can show it", () => {
    const [p] = parseMarkdown("[https://good.org](https://evil.org/x)");
    expect(p).toEqual({ t: "p", c: [{ t: "link", href: "https://evil.org/x", c: [{ t: "text", v: "https://good.org" }] }] });
  });

  test("quote nesting stops at the depth bound", () => {
    const tree = parseMarkdown(`${"> ".repeat(500)}deep`);
    expect(walk(tree).depth).toBeLessThanOrEqual(MAX_DEPTH + 1);
    const rest = parseMarkdown(`${">>> ".repeat(500)}deep`);
    expect(walk(rest).depth).toBeLessThanOrEqual(MAX_DEPTH + 1);
  });

  test("emphasis nesting stops at the depth bound", () => {
    const text = `${"**_~~||".repeat(60)}x${"||~~_**".repeat(60)}`;
    const t0 = performance.now();
    const tree = parseMarkdown(text);
    expect(performance.now() - t0).toBeLessThan(500);
    expect(walk(tree).depth).toBeLessThanOrEqual(MAX_DEPTH + 2);
  });

  test("list nesting is capped", () => {
    const text = Array.from({ length: 100 }, (_, i) => `${"  ".repeat(i)}- x`).join("\n");
    expect(walk(parseMarkdown(text)).depth).toBeLessThanOrEqual(MAX_DEPTH + 1);
  });

  test("input over the bound is shown as plain text, unparsed", () => {
    const big = `**x** ${"a".repeat(MAX_INPUT)}`;
    expect(parseMarkdown(big)).toEqual([{ t: "p", c: [{ t: "text", v: big }] }]);
    const huge = "*a ".repeat(2_000_000);
    const t0 = performance.now();
    expect(parseMarkdown(huge)).toHaveLength(1);
    expect(performance.now() - t0).toBeLessThan(200);
  });

  test("the worst inputs at the bound finish quickly", () => {
    for (const unit of ["*a ", "**", "[", "`", "||", "$a ", "_a", "| a |\n", "- ", "> ", "[a](", "@ab "]) {
      const text = unit.repeat(Math.floor(MAX_INPUT / unit.length));
      const t0 = performance.now();
      const tree = parseMarkdown(text);
      expect(performance.now() - t0).toBeLessThan(300);
      walk(tree);
    }
  });

  test("table size is bounded", () => {
    const wide = `${"|a".repeat(40)}|\n${"|-".repeat(40)}|\n`;
    expect(JSON.stringify(parseMarkdown(wide))).not.toContain('"table"');
    const rows = `| a |\n|---|\n${"| x |\n".repeat(300)}`;
    const table = parseMarkdown(rows)[0];
    expect(table && table.t === "table" ? table.rows.length : -1).toBe(100);
  });

  test("a lone surrogate or control characters do not break it", () => {
    const tree = parseMarkdown("\ud800 **a\u0000b** ‮\n\u0007");
    walk(tree);
    expect(tree.length).toBeGreaterThan(0);
  });
});

describe("usesMarkdown", () => {
  test("plain text and mentions are not markup", () => {
    expect(usesMarkdown(parseMarkdown("hello\nthere @bob"))).toBe(false);
    expect(usesMarkdown(parseMarkdown("5 * 3 * 2, snake_case"))).toBe(false);
  });
  test("any mark is", () => {
    for (const text of ["**a**", "_a_", "`a`", "||a||", "[a](https://a.org)", "# a", "> a", "- a", "```\na\n```", "$x$", "| a |\n|---|"]) expect(usesMarkdown(parseMarkdown(text))).toBe(true);
  });
});

describe("highlight", () => {
  test("tokens join back to the code", () => {
    const code = 'fn main() {\n  let s = "a\\"b"; // note\n  let n = 0x1F + 2.5;\n}';
    expect(highlight("rust", code).map((t) => t.text).join("")).toBe(code);
    const kinds = new Map(highlight("rust", code).map((t) => [t.text.trim(), t.kind]));
    expect(kinds.get("fn")).toBe("keyword");
    expect(kinds.get('"a\\"b"')).toBe("string");
    expect(kinds.get("// note")).toBe("comment");
    expect(kinds.get("0x1F")).toBe("number");
  });
  test("unknown language and big code stay uncoloured", () => {
    expect(highlight("klingon", "x = 1")).toEqual([{ kind: "plain", text: "x = 1" }]);
    expect(highlight("js", "a".repeat(9000))).toHaveLength(1);
  });
  test("unterminated strings and comments end at the code's end", () => {
    for (const code of ['"abc', "/* abc", "'a\nb", "`a\nb"]) expect(highlight("js", code).map((t) => t.text).join("")).toBe(code);
  });
  test("python and shell comments", () => {
    expect(highlight("py", "x = 1 # c").at(-1)).toEqual({ kind: "comment", text: "# c" });
    expect(highlight("sh", "echo hi # c").at(-1)).toEqual({ kind: "comment", text: "# c" });
  });
});
