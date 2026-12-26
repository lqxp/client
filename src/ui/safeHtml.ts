/**
 * HTML that is allowed into the DOM (Trusted Types, `require-trusted-types-for
 * 'script'` enforced in production).
 *
 * Only the escaping renderers of this app produce markup: markdown
 * (`utils/markdown.ts`, which wraps emoji through `emoji/text.ts`), plain
 * text with its emoji wrapped. Their output is wrapped here in a
 * `SafeHtml` value; `v-safe-html` is the only way to put it into an element,
 * through the `qxchat-html` policy, which accepts nothing else. Components
 * never use `v-html`.
 */
import type { Directive } from "vue";
import { renderMarkdown, renderProfileMarkdown, type MarkdownOptions } from "@/utils/markdown";
import { wrapEmoji } from "@/emoji/text";
import { escapeHtml } from "@/utils/escapeHtml";

/** Markup produced by one of the renderers above. */
export class SafeHtml {
  static readonly #minted = new WeakSet<SafeHtml>();
  readonly #html: string;

  private constructor(html: string) {
    this.#html = html;
    SafeHtml.#minted.add(this);
  }

  /** @internal Only the renderer wrappers of this module call it. */
  static fromRenderer(html: string): SafeHtml {
    return new SafeHtml(html);
  }

  static isMinted(value: unknown): value is SafeHtml {
    return value instanceof SafeHtml && SafeHtml.#minted.has(value);
  }

  get html(): string {
    return this.#html;
  }
}

export const EMPTY_HTML = SafeHtml.fromRenderer("");

export function markdownHtml(text: string, options: MarkdownOptions): SafeHtml {
  return SafeHtml.fromRenderer(renderMarkdown(text, options));
}

export function profileHtml(text: string): SafeHtml {
  return SafeHtml.fromRenderer(renderProfileMarkdown(text));
}

export function plainTextHtml(text: string): SafeHtml {
  return SafeHtml.fromRenderer(wrapEmoji(escapeHtml(text)));
}

/** The one string currently being handed to the policy (never a free input). */
let pending: string | null = null;
let policy: { createHTML(input: string): unknown } | null | undefined;

function htmlPolicy(): { createHTML(input: string): unknown } | null {
  if (policy !== undefined) return policy;
  const factory: unknown = typeof window === "undefined" ? undefined : Reflect.get(window, "trustedTypes");
  if (factory === null || typeof factory !== "object") return (policy = null);
  const create: unknown = Reflect.get(factory, "createPolicy");
  if (typeof create !== "function") return (policy = null);
  const made: unknown = Reflect.apply(create, factory, [
    "qxchat-html",
    {
      createHTML: (input: string) => {
        if (input !== pending) throw new TypeError("qxchat-html: not produced by a renderer");
        return input;
      }
    }
  ]);
  const createHTML: unknown = made !== null && typeof made === "object" ? Reflect.get(made, "createHTML") : undefined;
  if (typeof createHTML !== "function") return (policy = null);
  return (policy = { createHTML: (input: string): unknown => Reflect.apply(createHTML, made, [input]) });
}

export function setSafeHtml(element: Element, value: SafeHtml): void {
  if (!SafeHtml.isMinted(value)) throw new TypeError("v-safe-html needs a SafeHtml value");
  const p = htmlPolicy();
  if (!p) {
    element.innerHTML = value.html;
    return;
  }
  pending = value.html;
  try {
    Reflect.set(element, "innerHTML", p.createHTML(value.html));
  } finally {
    pending = null;
  }
}

// Emoji inside text stay static glyphs; only emoji-only messages and reactions animate.
export const vSafeHtml: Directive<Element, SafeHtml> = {
  mounted: (el, binding) => setSafeHtml(el, binding.value),
  updated: (el, binding) => {
    if (binding.value !== binding.oldValue) setSafeHtml(el, binding.value);
  },
  // Server rendering (component tests): same markup, no DOM.
  getSSRProps: (binding) => ({ innerHTML: SafeHtml.isMinted(binding.value) ? binding.value.html : "" })
};
