/**
 * The search page (Dessins: search-design): one sentence made of words, a
 * chat and a kind, its hits, and the hit being read. All of it lives in
 * memory: `forget` empties it when the page goes (locked, closed, another
 * account), so that nothing of a search is ever written down.
 */
import { reactive, ref } from "vue";
import { conversationId } from "@/qxp2/decode";
import { conversations } from "@/qxp2/store/conversations";
import { sharedMediaPage } from "@/features/media/sharedMedia";
import type { SharedMediaKind } from "@/qxp2/protocol";
import { hitOf, searchPage, type SearchHit } from "./search";
import { onShelves, type Shelf } from "./paging";
import { pieceIn, wordsOf } from "./snippet";

/** The core finds words in texts only: a sentence holds words or a kind, never both. */
export interface Sentence {
  text: string;
  /** Only this chat. */
  chat: string | null;
  kind: SharedMediaKind | null;
  /** The words were there first: the chat stands after them. */
  after: boolean;
}
export interface Fewer {
  sentence: Sentence;
  count: number;
  more: boolean;
}

const EMPTY: Sentence = { text: "", chat: null, kind: null, after: false };
const WAIT_MS = 250;
const RECENT = 5;

interface Find extends Sentence {
  open: boolean;
  /** The chat it was opened from: the way back on a phone. */
  from: string | null;
  status: "idle" | "loading" | "done" | "failed";
  hits: SearchHit[];
  more: boolean;
  /** The hit being read, by its place. */
  at: number | null;
  /** The sentence that gave the hits: the one typed, or the one its last word, a name, turned into. */
  used: Sentence;
  /** Nothing found: the same search with one piece less. */
  fewer: Fewer[];
  recent: Sentence[];
}
export const find = reactive<Find>({ ...EMPTY, open: false, from: null, status: "idle", hits: [], more: false, at: null, used: { ...EMPTY }, fewer: [], recent: [] });
/** A hit to show in its conversation; `quiet` leaves the focus where it is. A new object each time. */
export const reading = ref<{ hit: SearchHit; quiet: boolean } | null>(null);

const searchable = (s: Sentence): boolean => s.kind !== null || wordsOf(s.text).split(" ").some((word) => word.length >= 2);
const bare = (s: Sentence): Sentence => ({ text: wordsOf(s.text), chat: s.chat, kind: s.kind, after: s.after });

let shelves: Shelf[] = [];
async function readShelf(shelf: Shelf, kind: SharedMediaKind): Promise<Shelf> {
  const page = await sharedMediaPage(shelf.chat, kind, shelf.next);
  return { chat: shelf.chat, items: [...shelf.items, ...page.items], next: page.next ?? null };
}
// one question per chat, the core keeps no list over all of them; a call of its own when chats are counted in hundreds.
async function readKind(kind: SharedMediaKind, chat: string | null, older: boolean): Promise<{ hits: SearchHit[]; more: boolean }> {
  if (!older) {
    const ids = chat === null ? conversations.summaries.value.map((c) => c.id) : [chat];
    const read = await Promise.allSettled(ids.map((id) => readShelf({ chat: conversationId(id), items: [], next: null }, kind)));
    const good = read.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    if (ids.length && !good.length) throw new Error("no chat answered");
    shelves = good;
  } else {
    // The shelf read the least far back is what hides the rest.
    const least = shelves.filter((s) => s.next !== null).sort((a, b) => (b.items[b.items.length - 1]?.message.sentAtMs ?? 0) - (a.items[a.items.length - 1]?.message.sentAtMs ?? 0))[0];
    if (least) {
      const read = await readShelf(least, kind);
      shelves = shelves.map((s) => (s === least ? read : s));
    }
  }
  const { items, more } = onShelves(shelves);
  return { hits: items.map((item) => ({ ...hitOf(item.message), item })), more };
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Answers to an earlier sentence are dropped. */
let asked = 0;

/** Asks for the hits of the sentence; `quiet`: the hits shown stay until the new ones are there. */
async function ask(quiet = false): Promise<void> {
  clearTimeout(timer);
  const mine = (asked += 1);
  const sentence = bare(find);
  if (!searchable(sentence)) {
    Object.assign(find, { status: "idle", hits: [], more: false, at: null, fewer: [], used: sentence });
    return;
  }
  if (!quiet) Object.assign(find, { status: "loading", at: null });
  try {
    let used = sentence;
    let page = sentence.kind ? await readKind(sentence.kind, sentence.chat, false) : await searchPage(sentence.text, sentence.chat, 0);
    // "adresse clea": nobody wrote both, the last word is a name.
    const piece = !page.hits.length && !sentence.kind && !sentence.chat ? pieceIn(sentence.text, conversations.summaries.value) : null;
    if (piece && searchable({ ...sentence, ...piece })) {
      const inside = await searchPage(piece.text, piece.chat, 0);
      if (inside.hits.length) [page, used] = [inside, { ...sentence, ...piece }];
    }
    const fewer: Fewer[] = [];
    if (!page.hits.length && sentence.chat !== null && !sentence.kind) {
      const wide = await searchPage(sentence.text, null, 0);
      if (wide.hits.length) fewer.push({ sentence: { ...sentence, chat: null }, count: wide.hits.length, more: wide.more });
    }
    if (mine !== asked) return;
    // Read now: the person may have gone to another hit while this one was asked.
    const keep = find.at === null ? null : (find.hits[find.at]?.id ?? null);
    const at = keep === null ? -1 : page.hits.findIndex((hit) => hit.id === keep);
    Object.assign(find, { status: "done", hits: page.hits, more: page.more, used, fewer, at: at < 0 ? null : at });
  } catch {
    if (mine === asked) Object.assign(find, { status: "failed", hits: [], more: false, at: null, fewer: [] });
  }
}

/** Changes the sentence: words wait for the typing to stop, a piece is asked for at once. */
export function say(part: Partial<Sentence>, now = !("text" in part)): void {
  Object.assign(find, part);
  if (part.text) find.kind = null;
  clearTimeout(timer);
  if (now || !searchable(find)) void ask();
  else timer = setTimeout(() => void ask(), WAIT_MS);
}
/** A kind takes the place of the words, and goes when it is chosen again. */
export function chooseKind(kind: SharedMediaKind): void {
  say(find.kind === kind ? { kind: null } : { kind, text: "", after: false }, true);
}
export function choose(chat: string, text = find.text): void {
  say({ chat, text: wordsOf(text), after: wordsOf(text) !== "" }, true);
}

/** Messages changed, were deleted or ran out: the hits follow. */
export function refresh(): void {
  if (find.open && find.status === "done" && find.hits.length <= 200) void ask(true);
}

export async function loadMore(): Promise<void> {
  const mine = asked;
  try {
    const page = find.used.kind ? await readKind(find.used.kind, find.used.chat, true) : await searchPage(find.used.text, find.used.chat, find.hits.length);
    if (mine === asked) Object.assign(find, { hits: find.used.kind ? page.hits : [...find.hits, ...page.hits], more: page.more });
  } catch {
    if (mine === asked) find.status = "failed";
  }
}

/** Opens a hit, and keeps the sentence among the recent ones. */
export function read(at: number, quiet = false): void {
  const hit = find.hits[at];
  if (!hit) return;
  find.at = at;
  reading.value = { hit, quiet };
  const used = bare(find.used);
  const same = JSON.stringify(used);
  find.recent = [used, ...find.recent.filter((s) => JSON.stringify(s) !== same)].slice(0, RECENT);
}
/** The hit before (`-1`, newer) or after the one being read. */
export function step(by: 1 | -1): void {
  read(find.at === null ? 0 : Math.min(find.hits.length - 1, Math.max(0, find.at + by)), true);
}

export function openFind(chat: string | null = null): void {
  if (!find.open) find.from = chat;
  find.open = true;
  find.at = null;
  if (chat !== null && find.chat !== chat) say({ ...EMPTY, chat });
}
export function closeFind(): void {
  Object.assign(find, { open: false, from: null, at: null });
  reading.value = null;
  say({ ...EMPTY }, true);
}
export function forget(): void {
  closeFind();
  shelves = [];
  find.recent = [];
}
