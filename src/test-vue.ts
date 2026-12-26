// Test-only helpers for component tests. Import AFTER "./test-shim".
//
// - A Bun runtime plugin compiles `.vue` single-file components on import
//   with Vue's own compiler (@vue/compiler-sfc), so tests load the real
//   templates, `v-html` included. Import components dynamically
//   (`await import("@/components/X.vue")`) so the plugin is in place first.
// - `renderComponent` renders a component to HTML with Vue's server renderer.
// - `parseHtml` parses HTML with Bun's HTMLRewriter (lol-html, a
//   spec-compliant tokenizer): attributes come out exactly as a browser
//   would see them, which is what an injection test has to check.
// No production code may import this file.
import { plugin } from "bun";
import { compileScript, parse } from "@vue/compiler-sfc";
import type { Component } from "vue";

const FLAG = "__qxpVueSfcPluginInstalled";
const registry = globalThis as Record<string, unknown>;

if (!registry[FLAG]) {
  registry[FLAG] = true;
  plugin({
    name: "qxp-test-vue-sfc",
    setup(build) {
      build.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const source = await Bun.file(path).text();
        const { descriptor, errors } = parse(source, { filename: path });
        const first = errors[0];
        if (first) throw first;
        const id = Bun.hash(path).toString(16);
        const script = compileScript(descriptor, { id, inlineTemplate: true, isProd: false });
        return { contents: script.content, loader: "ts" };
      });
    },
  });
}

export interface RenderOptions {
  provide?: Record<string, unknown>;
}

/** Server-renders `component` with `props` and returns its HTML. */
export async function renderComponent(
  component: Component,
  props: Record<string, unknown>,
  options: RenderOptions = {},
): Promise<string> {
  const { createSSRApp, h } = await import("vue");
  const { renderToString } = await import("@vue/server-renderer");
  const { useI18n } = await import("@/composables/useI18n");
  const app = createSSRApp({ render: () => h(component, props) });
  app.provide("i18n", useI18n());
  for (const [key, value] of Object.entries(options.provide ?? {})) app.provide(key, value);
  // Global directives registered by main.ts in the app.
  app.directive("sheet-dismiss", {});
  const { vSafeHtml } = await import("@/ui/safeHtml");
  app.directive("safe-html", vSafeHtml);
  return renderToString(app);
}

export interface ParsedElement {
  tag: string;
  attrs: Array<[string, string]>;
}

/**
 * Every element of `html` matching `selector` (default: all) with its
 * attributes, as a browser parses them.
 */
export async function parseHtml(html: string, selector = "*"): Promise<ParsedElement[]> {
  const out: ParsedElement[] = [];
  await new HTMLRewriter()
    .on(selector, {
      element(el) {
        out.push({ tag: el.tagName.toLowerCase(), attrs: [...el.attributes] as Array<[string, string]> });
      },
    })
    .transform(new Response(html))
    .text();
  return out;
}

/** Concatenated text content of `html` (entities decoded), via HTMLRewriter. */
export async function textOf(html: string): Promise<string> {
  let text = "";
  await new HTMLRewriter()
    .on("*", {
      text(chunk) {
        text += chunk.text;
      },
    })
    .transform(new Response(`<div>${html}</div>`))
    .text();
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}
