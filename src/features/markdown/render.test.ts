// MarkdownView draws nodes, never HTML: hostile text comes out as text, a link is a
// button until it is tapped, math and diagrams show their source as code until a
// renderer is registered.
// Run: bun test src/features/markdown/render.test.ts
import "../../test-shim";
import { parseHtml, renderComponent, textOf } from "../../test-vue";
import { describe, expect, test } from "bun:test";
import { h } from "vue";

async function render(text: string, extra: Record<string, unknown> = {}): Promise<string> {
  const { default: MarkdownView } = await import("./MarkdownView");
  return renderComponent(MarkdownView, { text, ...extra });
}

const HOSTILE = '<img src=x onerror=alert(1)><script>alert(2)</script> [x](javascript:alert(3)) [ok](https://example.org) ```<b>';

describe("MarkdownView", () => {
  test("marks become elements", async () => {
    const html = await render("# T\n\n**b** *i* ~~d~~ `c`\n\n> q\n\n- a\n- b\n\n1. x");
    const tags = (await parseHtml(html)).map((e) => e.tag);
    for (const tag of ["h1", "strong", "em", "del", "code", "blockquote", "ul", "li", "ol"]) expect(tags).toContain(tag);
  });

  test("hostile text stays text: no script, no handler, no unsafe link", async () => {
    const html = await render(HOSTILE);
    const all = await parseHtml(html);
    for (const el of all) {
      expect(["script", "img", "iframe", "object", "embed", "style"]).not.toContain(el.tag);
      for (const [name, value] of el.attrs) {
        expect(name.startsWith("on")).toBe(false);
        if (name === "href") expect(value.toLowerCase().startsWith("javascript:")).toBe(false);
      }
    }
    expect(await textOf(html)).toContain("<script>alert(2)</script>");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
  });

  test("a link is a button with no address in the page until it is tapped", async () => {
    const html = await render("[the site](https://example.org/a)");
    const all = await parseHtml(html);
    expect(all.some((e) => e.tag === "a")).toBe(false);
    expect(all.some((e) => e.tag === "button" && e.attrs.some(([n, v]) => n === "class" && v === "md-link"))).toBe(true);
    expect(html).not.toContain("example.org");
  });

  test("a table has a header row, aligned cells", async () => {
    const html = await render("| a | b |\n|:--|--:|\n| 1 | 2 |");
    const all = await parseHtml(html);
    expect(all.filter((e) => e.tag === "th")).toHaveLength(2);
    expect(html).toContain("md-align-left");
    expect(html).toContain("md-align-right");
  });

  test("a scrollable code block is a named keyboard region", async () => {
    const html = await render("```ts\nconst answer = 42;\n```");
    const pre = (await parseHtml(html)).find((e) => e.tag === "pre");
    expect(pre?.attrs).toContainEqual(["tabindex", "0"]);
    expect(pre?.attrs).toContainEqual(["role", "region"]);
    expect(pre?.attrs).toContainEqual(["aria-label", "Code block"]);
  });

  test("math and diagrams show their source as code until a renderer is registered", async () => {
    // Another test file may have loaded the feature registry, which plugs the real renderers in.
    const { registerRichRenderer: unplug } = await import("./MarkdownView");
    for (const kind of ["math-inline", "math-block", "diagram"] as const) unplug(kind, null);
    const html = await render("$x^2$\n\n$$\ny=1\n$$\n\n```mermaid\nA-->B\n```");
    expect(html).toContain('data-md-node="math-inline"');
    expect(html).toContain('data-md-node="math-block"');
    expect(html).toContain('data-md-node="diagram"');
    expect(await textOf(html)).toContain("A--&gt;B".replace("&gt;", ">"));
    const { registerRichRenderer } = await import("./MarkdownView");
    registerRichRenderer("math-inline", (props: { source: string }) => h("span", { class: "rendered-math" }, props.source));
    const after = await render("$x^2$");
    expect(after).toContain("rendered-math");
    expect(after).not.toContain('data-md-node="math-inline"');
    registerRichRenderer("math-inline", null);
  });

  test("known mentions are marked, unknown stay text", async () => {
    const html = await render("@alice and @mallory", { isKnownMention: (name: string) => name === "alice" });
    expect(html).toContain('data-mention="alice"');
    expect(html).not.toContain('data-mention="mallory"');
    expect(await textOf(html)).toContain("@mallory");
  });

  test("a huge text is rendered as plain text", async () => {
    const html = await render(`**x** ${"a".repeat(5000)}`);
    expect(html).not.toContain("<strong");
  });
});
