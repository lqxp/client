/**
 * `:shortcode:` suggestions: a colon at the start of a word followed
 * by two letters or more opens a list of emoji whose CLDR name or keywords
 * start with those words ("_" stands for a space, as in `:thumbs_up`).
 * A colon inside a word or a time ("10:30") opens nothing.
 */
import type { Emoji } from "@/qxp2/protocol";
import type { EmojiNames } from "@/emoji/names";

export interface ShortcodeQuery {
  /** Index of the colon. */
  start: number;
  query: string;
}

const MAX_QUERY = 32;
const AT_CARET = new RegExp(`(?:^|\\s):([\\p{L}\\p{N}_+-]{2,${MAX_QUERY}})$`, "u");

export function shortcodeAt(text: string, caret: number): ShortcodeQuery | null {
  const match = AT_CARET.exec(text.slice(0, caret));
  if (!match?.[1]) return null;
  return { start: caret - match[1].length - 1, query: match[1] };
}

const plain = (text: string): string => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/**
 * At most `limit` emoji of `all` whose names match: those whose own name
 * has the words first (":party" gives the party popper before an emoji
 * that only has "party" among its keywords), each part in `all`'s order.
 */
export function shortcodeCandidates(all: readonly Emoji[], names: EmojiNames, query: string, limit = 8): Emoji[] {
  const words = query.replaceAll("_", " ");
  const wanted = plain(words).split(/\s+/).filter(Boolean);
  const named: Emoji[] = [];
  const other: Emoji[] = [];
  for (const e of all) {
    if (!names.matches(e, words)) continue;
    const own = plain(names.name(e)).split(/[\s:,.()]+/);
    (wanted.every((w) => own.some((o) => o.startsWith(w))) ? named : other).push(e);
    if (named.length === limit) break;
  }
  return [...named, ...other].slice(0, limit);
}

/** The text with `emoji` in place of the colon and the query, and the caret after it. */
export function insertShortcode(text: string, at: ShortcodeQuery, emoji: string): { text: string; caret: number } {
  const end = at.start + 1 + at.query.length;
  return { text: text.slice(0, at.start) + emoji + text.slice(end), caret: at.start + emoji.length };
}
