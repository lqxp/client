import { asText } from "@/utils/text";
import { escapeHtml } from "@/utils/escapeHtml";
import { wrapEmojiInMarkup } from "@/emoji/text";

// Safety model (applies to every renderer in this file):
// The output goes into `v-html`, so it must never carry markup the author of
// the text chose. Every renderer here:
//   1. strips the placeholder mark from the input, so a user can neither type
//      nor forge a placeholder;
//   2. escapes the whole input before any rule runs, so user text can only
//      ever appear as text;
//   3. emits only fixed tags; the only attribute values built from user text
//      are an escaped href (http/https/mailto, no placeholder inside) and an
//      escaped mention name restricted to [a-z0-9_.];
//   4. parks every generated tag that carries attributes behind a
//      placeholder, so later rules (emphasis, emoji) never run inside an
//      attribute, then restores placeholders last-in first-out.

export interface MarkdownOptions {
  isKnownMention: (username: string) => boolean;
  labels: { copyCode: string; copy: string; spoilerHidden: string };
  origin?: string;
}

interface ListLevel {
  level: number;
  liOpen: boolean;
}

const DEFAULT_ORIGIN = typeof window !== "undefined" ? window.location.origin : "http://localhost";

// Placeholders use a control character no inline rule can match or a user can type.
const MARK = "\u0001";
const MARK_RE = /\u0001/g;
const SAFE_LINK_PROTOCOLS = ["http:", "https:", "mailto:"];

/**
 * The escaped href for a link target, or "" when it must not become a link.
 * Only http, https and mailto are accepted; whitespace, control characters
 * and placeholder marks are refused outright, so neither a `javascript:`
 * URL nor a placeholder can end up inside the attribute.
 */
export function safeHref(value: unknown, origin = DEFAULT_ORIGIN): string {
  const raw = asText(value).trim();
  if (!raw || /[\u0000- \u007f-\u009f]/.test(raw)) return "";
  try {
    const parsed = new URL(raw, origin);
    if (SAFE_LINK_PROTOCOLS.includes(parsed.protocol)) return escapeHtml(raw);
  } catch {
    return "";
  }
  return "";
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

function unescapeHtml(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|#39);/g, (entity: string, name: string) => ENTITIES[name] ?? entity);
}

export function codeBlockLabel(value: unknown): string {
  return asText(value).trim().replace(/^```+/, "").replace(/[`<>]/g, "").slice(0, 40);
}

/** A placeholder table: `hold` parks HTML, `restore` puts it back. */
function placeholders() {
  const held: string[] = [];
  return {
    hold(this: void, html: string): string {
      held.push(html);
      return `${MARK}${held.length - 1}${MARK}`;
    },
    restore(this: void, text: string): string {
      let out = text;
      // Last in, first out: a held fragment may itself contain earlier
      // placeholders (inline code inside a link label, …).
      for (let index = held.length - 1; index >= 0; index -= 1) {
        out = out.replaceAll(`${MARK}${index}${MARK}`, held[index] ?? "");
      }
      // Nothing that looks like a placeholder survives, whatever happened.
      return out.replace(MARK_RE, "");
    },
  };
}

/** Escaped input with every placeholder mark removed. */
function escapedSource(value: unknown): string {
  return escapeHtml(asText(value).replace(MARK_RE, ""));
}

/**
 * Replaces `[label](href)` with a link when the target is safe; the label is
 * already-escaped text. Returns the held placeholder for the whole link.
 */
function renderLinks(html: string, hold: (html: string) => string, origin: string): string {
  return html.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (match: string, label: string, href: string) => {
    // A placeholder in the target means another rule already matched inside
    // it: never build an attribute around it.
    if (href.includes(MARK)) return match;
    const safe = safeHref(unescapeHtml(href), origin);
    if (!safe) return match;
    return hold(`<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`);
  });
}

function renderEmphasis(html: string): string {
  return html
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
    .replace(/~~([^~\n]+)~~/g, "<del>$1</del>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/(^|[^_])_([^_\n]+)_/g, "$1<em>$2</em>");
}

export function renderMarkdownLists(value: unknown): string {
  const lines = asText(value).split("\n");
  const stack: ListLevel[] = [];
  let html = "";

  const openList = (level: number) => {
    if (!stack.length && html && !html.endsWith("\n")) html += "\n";
    html += '<ul class="markdown__list">';
    stack.push({ level, liOpen: false });
  };
  const closeItem = (entry: ListLevel | undefined) => {
    if (!entry?.liOpen) return;
    html += "</li>";
    entry.liOpen = false;
  };
  const closeList = () => {
    closeItem(stack.pop());
    html += "</ul>";
  };

  for (const line of lines) {
    const match = /^([ \t]*)-\s+(.+)$/.exec(line);
    if (!match) {
      while (stack.length) closeList();
      if (html) html += "\n";
      html += line;
      continue;
    }

    const indent = match[1] ?? "";
    const item = match[2] ?? "";
    let level = Math.floor(indent.replace(/\t/g, "  ").length / 2);
    if (!stack.length) openList(0);

    const current = (): ListLevel => {
      const last = stack[stack.length - 1];
      if (last) return last;
      openList(0);
      return current();
    };
    let top = current();
    if (level > top.level && !top.liOpen) level = top.level;
    if (level > top.level + 1) level = top.level + 1;

    while (stack.length > 1 && level < current().level) closeList();
    while (level > current().level) openList(current().level + 1);

    top = current();
    closeItem(top);
    html += `<li>${item.trim()}`;
    top.liOpen = true;
  }

  while (stack.length) closeList();
  return html;
}

// Discord quotes: "> " quotes a line, ">>> " quotes the rest of the message.
function markQuotes(html: string, open: () => string, close: () => string): string {
  const out: string[] = [];
  const quote: string[] = [];
  let quoting = false;
  const flush = () => {
    if (!quoting) return;
    out.push(`${open()}\n${quote.join("\n")}\n${close()}`);
    quote.length = 0;
    quoting = false;
  };
  const lines = html.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const current = lines[i] ?? "";
    const rest = /^&gt;&gt;&gt; (.*)$/.exec(current);
    if (rest) {
      quote.push(rest[1] ?? "", ...lines.slice(i + 1));
      quoting = true;
      break;
    }
    const line = /^&gt; (.*)$/.exec(current);
    if (line) {
      quote.push(line[1] ?? "");
      quoting = true;
    } else {
      flush();
      out.push(current);
    }
  }
  flush();
  return out.join("\n");
}

/** Chat message markdown (MessageBubble). Output is safe for v-html. */
export function renderMarkdown(value: unknown, options: MarkdownOptions): string {
  const { hold, restore } = placeholders();
  const { labels } = options;
  const origin = options.origin || DEFAULT_ORIGIN;

  let html = escapedSource(value);
  html = html.replace(/```([^\n`]*)\n?([\s\S]*?)```/g, (_, rawLabel: string, code: string) => {
    const label = codeBlockLabel(rawLabel);
    const title = label ? `<span class="codeblock__label">${escapeHtml(label)}</span>` : "<span></span>";
    const copyIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    const copyButton = `<button class="codeblock__copy motion-state" type="button" data-code-copy aria-label="${escapeHtml(labels.copyCode)}">${copyIcon}<span>${escapeHtml(labels.copy)}</span></button>`;
    return hold(`<div class="codeblock"><div class="codeblock__head">${title}${copyButton}</div><pre><code>${code.replace(/\n$/, "")}</code></pre></div>`);
  });
  const quoteOpens: string[] = [];
  const quoteCloses: string[] = [];
  html = markQuotes(
    html,
    () => {
      const token = hold('<blockquote class="markdown__quote">');
      quoteOpens.push(token);
      return token;
    },
    () => {
      const token = hold("</blockquote>");
      quoteCloses.push(token);
      return token;
    },
  );
  html = html.replace(/^(#{1,4})[ \t]+(.+)$/gm, (_, marks: string, title: string) =>
    `${hold(`<h${marks.length} class="markdown__h markdown__h${marks.length}">`)}${title.trim()}${hold(`</h${marks.length}>`)}`
  );
  html = renderMarkdownLists(html).replace(/<\/?(?:ul|li)(?: class="markdown__list")?>/g, hold);
  html = html.replace(/``([^`\n]*)``/g, (_, code: string) => hold(`<code>${code}</code>`));
  html = html.replace(/`([^`\n]*)`/g, (_, code: string) => hold(`<code>${code}</code>`));
  html = renderLinks(html, hold, origin);
  html = html.replace(
    /(^|[^a-zA-Z0-9_.])@([a-z0-9_.]{2,32})(?=$|[^a-zA-Z0-9_.])/gi,
    (match: string, prefix: string, username: string) =>
      options.isKnownMention(username)
        ? `${prefix}${hold(`<span class="mention" data-mention="${escapeHtml(username)}" role="button" tabindex="0">@${escapeHtml(username)}</span>`)}`
        : match,
  );
  html = html.replace(
    /\|\|([^\n|]+)\|\|/g,
    (_, inner: string) =>
      `${hold(`<span class="spoiler motion-state" data-spoiler role="button" tabindex="0" aria-label="${escapeHtml(labels.spoilerHidden)}">`)}${inner}${hold("</span>")}`,
  );
  html = renderEmphasis(html).replace(/\n/g, "<br>");

  for (const token of quoteOpens) html = html.replaceAll(`${token}<br>`, token);
  for (const token of quoteCloses) html = html.replaceAll(`<br>${token}<br>`, token).replaceAll(`<br>${token}`, token);
  return wrapEmojiInMarkup(restore(html));
}

/**
 * Profile description markdown (ProfileCard): bold, italic, `>` quotes,
 * links and line breaks. Same safety model as `renderMarkdown`.
 */
export function renderProfileMarkdown(value: unknown, origin = DEFAULT_ORIGIN): string {
  const { hold, restore } = placeholders();
  let html = escapedSource(value);

  // Quotes: consecutive lines starting with ">" (escaped by now).
  html = html.replace(/(^|\n)((?:&gt;[^\n]*(?:\n|$))+)/g, (_match, prefix: string, block: string) => {
    const inner = block
      .split("\n")
      .filter(Boolean)
      .map((line) => line.replace(/^&gt;\s?/, "").trim())
      .join(hold("<br>"));
    return `${prefix}${hold("<blockquote>")}${inner}${hold("</blockquote>")}`;
  });
  html = renderLinks(html, hold, origin);
  html = html
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/(^|[^_])_([^_\n]+)_(?!_)/g, "$1<em>$2</em>")
    .replace(/\n/g, "<br>");
  return restore(html);
}
