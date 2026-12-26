/**
 * The part of a hit shown in the results list, with the words searched for
 * marked. The core matches words by their start, ignoring case and accents
 * (and look-alike letters): the same fold is used here to find where.
 */

export interface Piece {
  text: string;
  hit: boolean;
}

/** One UTF-16 unit, without accent and case, always one unit again so positions stay aligned. */
function fold(ch: string): string {
  const base = ch.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return base.length === 1 ? base : (base[0] ?? ch);
}

const WORD = /^[\p{L}\p{N}]$/u;

/** Which units of `text` are the start of a word searched for; words shorter than 2 are not searched, as in the core. */
export function found(text: string, query: string): boolean[] {
  const folded = text.split("").map(fold).join("");
  const words = query.split(/\s+/).map((w) => w.split("").map(fold).join("")).filter((w) => w.length >= 2);
  const marked = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + 1)) {
      if (at > 0 && WORD.test(text[at - 1] ?? "")) continue;
      marked.fill(true, at, at + word.length);
    }
  }
  return marked;
}

/** Every word of `query` starts a word of `name`. */
export function names(name: string, query: string): boolean {
  const words = query.split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((word) => word.length >= 2 && found(name, word).includes(true));
}

/** `text` cut to about `width` units around the first hit, in pieces. */
export function snippet(text: string, query: string, width = 140): Piece[] {
  const flat = text.replace(/\s+/g, " ").trim();
  const marked = found(flat, query);
  const first = marked.indexOf(true);
  const from = first > 24 ? first - 24 : 0;
  const to = Math.min(flat.length, from + width);
  const pieces: Piece[] = [];
  if (from > 0) pieces.push({ text: "…", hit: false });
  let run = "";
  let on = false;
  for (let i = from; i < to; i++) {
    const m = marked[i] === true;
    if (m !== on && run) {
      pieces.push({ text: run, hit: on });
      run = "";
    }
    on = m;
    run += flat[i] ?? "";
  }
  if (run) pieces.push({ text: run, hit: on });
  if (to < flat.length) pieces.push({ text: "…", hit: false });
  return pieces;
}

export const wordsOf = (text: string): string => text.trim().replace(/\s+/g, " ");

/** The chat the last word starts the name of, and the words before it. */
export function pieceIn(text: string, chats: readonly { id: string; title: string }[]): { chat: string; text: string } | null {
  const words = wordsOf(text).split(" ");
  const last = words.pop() ?? "";
  const chat = chats.find((c) => names(c.title, last));
  return chat ? { chat: chat.id, text: words.join(" ") } : null;
}
