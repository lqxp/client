/**
 * Renders the node tree of `parseMarkdown` as Vue elements. There is no
 * `v-html` and no HTML string anywhere: text reaches the page only as text
 * nodes, attributes only from the parser's checked values (a link target is
 * checked again here). A link opens only on a tap, after the whole address is
 * shown (the core's rule for Markdown texts); no request is made by rendering.
 *
 * Math and diagrams: the parser marks `$..$`, `$$..$$` and mermaid fences as
 * their own nodes. Until a renderer is registered with `registerRichRenderer`
 * (the `richmath` line), their source is shown as code.
 */
import { computed, defineComponent, h, type Component, type PropType, type VNode, type VNodeChild } from "vue";
import Emoji from "@/ui/Emoji.vue";
import { isRgiEmoji } from "@/emoji/text";
import "./markdown.css";
import CodeBlock from "./CodeBlock";
import MdLink from "./MdLink";
import Spoiler from "./Spoiler";
import { parseMarkdown, type Block, type Inline } from "./parser";

export type RichKind = "math-inline" | "math-block" | "diagram";
/** A component that draws `source` (props: `{ source: string }`; diagrams also get `lang`). */
export type RichRenderer = Component<{ source: string; lang?: string }>;

const rich: Partial<Record<RichKind, RichRenderer>> = {};

/** Plugs a renderer in for one of the nodes the parser marks; the code view stays the fallback. */
export function registerRichRenderer(kind: RichKind, component: RichRenderer | null): void {
  if (component) rich[kind] = component;
  else delete rich[kind];
}

const EMOJI_CANDIDATE = /[\p{Extended_Pictographic}\p{Regional_Indicator}⃣]/u;
let graphemes: Intl.Segmenter | undefined;

/** Text with each emoji as its own element (animated only while pointed at: emoji inside text stay static), the rest as text. */
function textChildren(text: string): VNodeChild[] {
  if (!EMOJI_CANDIDATE.test(text)) return [text];
  graphemes ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const out: VNodeChild[] = [];
  let run = "";
  for (const { segment } of graphemes.segment(text)) {
    if (EMOJI_CANDIDATE.test(segment) && isRgiEmoji(segment)) {
      if (run) out.push(run);
      run = "";
      out.push(h(Emoji, { emoji: segment, animate: "hover" }));
    } else run += segment;
  }
  if (run) out.push(run);
  return out;
}

function inline(node: Inline, key: number, isKnownMention: (name: string) => boolean): VNodeChild {
  switch (node.t) {
    case "text":
      return textChildren(node.v);
    case "br":
      return h("br", { key });
    case "strong":
      return h("strong", { key }, inlines(node.c, isKnownMention));
    case "em":
      return h("em", { key }, inlines(node.c, isKnownMention));
    case "del":
      return h("del", { key }, inlines(node.c, isKnownMention));
    case "code":
      return h("code", { key }, node.v);
    case "spoiler":
      return h(Spoiler, { key }, { default: () => inlines(node.c) });
    case "link":
      return h(MdLink, { key, href: node.href }, { default: () => inlines(node.c) });
    case "math-inline": {
      const renderer = rich["math-inline"];
      return renderer ? h(renderer, { key, source: node.v }) : h("code", { key, "data-md-node": "math-inline" }, node.v);
    }
    case "mention":
      return isKnownMention(node.v.toLowerCase()) ? h("span", { key, class: "mention", "data-mention": node.v.toLowerCase() }, `@${node.v}`) : `@${node.v}`;
  }
}

function inlines(nodes: readonly Inline[], isKnownMention: (name: string) => boolean = () => false): VNodeChild[] {
  return nodes.map((n, i) => inline(n, i, isKnownMention));
}

function block(node: Block, key: number, isKnownMention: (name: string) => boolean): VNode {
  const run = (nodes: readonly Inline[]): VNodeChild[] => inlines(nodes, isKnownMention);
  switch (node.t) {
    case "p":
      return h("p", { key, class: "md-p" }, run(node.c));
    case "h":
      return h(`h${node.level}`, { key, class: `markdown__h markdown__h${node.level}` }, run(node.c));
    case "quote":
      return h("blockquote", { key, class: "markdown__quote" }, node.c.map((b, i) => block(b, i, isKnownMention)));
    case "ul":
    case "ol":
      return h(
        node.t,
        { key, class: "markdown__list" },
        node.items.map((item, n) => h("li", { key: n }, item.map((b, i) => (b.t === "p" ? h("span", { key: i }, run(b.c)) : block(b, i, isKnownMention)))))
      );
    case "code":
      return h(CodeBlock, { key, lang: node.lang, source: node.v });
    case "math-block": {
      const renderer = rich["math-block"];
      return renderer ? h(renderer, { key, source: node.v }) : h(CodeBlock, { key, lang: "math", source: node.v, kind: "math-block" });
    }
    case "diagram": {
      const renderer = rich["diagram"];
      return renderer ? h(renderer, { key, source: node.v, lang: node.lang }) : h(CodeBlock, { key, lang: node.lang, source: node.v, kind: "diagram" });
    }
    case "table":
      return h("div", { key, class: "md-table" }, [
        h("table", [
          h("thead", h("tr", node.head.map((cell, n) => h("th", { key: n, scope: "col", class: `md-align-${node.align[n] ?? "none"}` }, run(cell))))),
          h("tbody", node.rows.map((row, r) => h("tr", { key: r }, row.map((cell, n) => h("td", { key: n, class: `md-align-${node.align[n] ?? "none"}` }, run(cell))))))
        ])
      ]);
  }
}

/** A Markdown message: `text` parsed (bounded) and drawn; `isKnownMention` says which @names are members. */
export default defineComponent({
  name: "MarkdownView",
  props: {
    text: { type: String, required: true },
    isKnownMention: { type: Function as PropType<((username: string) => boolean) | undefined>, default: undefined }
  },
  setup(props) {
    const blocks = computed(() => parseMarkdown(props.text));
    return () => h("div", { class: "markdown md-root" }, blocks.value.map((b, i) => block(b, i, props.isKnownMention ?? (() => false))));
  }
});
