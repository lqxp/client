/**
 * Emoji in text: the same fully-qualified RGI set (Unicode 18.0) the core
 * accepts for reactions. Each emoji becomes a `span.emoji` holding the
 * emoji itself, so copying, searching and screen readers still see text;
 * `animate.ts` draws the animation over it.
 */
import { RGI_EMOJI } from "./rgi";

let rgi: Set<string> | undefined;
let graphemes: Intl.Segmenter | undefined;

// Every RGI emoji holds one of these; text without them is left alone.
const CANDIDATE = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u;

/** Whether `text` is exactly one fully-qualified RGI emoji, as the core requires of reactions. */
export function isRgiEmoji(text: string): boolean {
  rgi ??= new Set(RGI_EMOJI);
  return rgi.has(text);
}

/** `html` (already escaped text, no markup) with every emoji wrapped in a span. */
export function wrapEmoji(html: string): string {
  if (!CANDIDATE.test(html)) return html;
  graphemes ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let out = "";
  for (const { segment } of graphemes.segment(html)) {
    out += CANDIDATE.test(segment) && isRgiEmoji(segment) ? `<span class="emoji">${segment}</span>` : segment;
  }
  return out;
}

/** The same over markup: tags pass through untouched, text between them is wrapped. */
export function wrapEmojiInMarkup(html: string): string {
  return html.replace(/<[^>]*>|[^<]+/g, (chunk) => (chunk.startsWith("<") ? chunk : wrapEmoji(chunk)));
}

/** Up to this many emoji alone in a message are shown large and animated. */
const MAX_ALONE = 3;

/** The emoji of `text` when it holds only one to three RGI emoji (spaces allowed), else null. */
export function emojiOnly(text: string): string[] | null {
  if (!CANDIDATE.test(text)) return null;
  graphemes ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const found: string[] = [];
  for (const { segment } of graphemes.segment(text)) {
    if (/^\s+$/.test(segment)) continue;
    if (!isRgiEmoji(segment) || found.length === MAX_ALONE) return null;
    found.push(segment);
  }
  return found.length ? found : null;
}
