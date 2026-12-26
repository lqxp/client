import { ref } from "vue";
import { SEARCH_MAX_OFFSET, type ConversationId, type MessageId, type SharedMediaItem } from "@/qxp2/protocol";

/** Asked in one go, the most the core gives: "2 of 3" needs a total, and past it the total reads "200+". */
export const SEARCH_AT_ONCE = 200;

/** Whether another page can exist: this one was full and the core's offset bound is not reached. */
export function hasMore(shown: number, pageSize: number): boolean {
  return pageSize >= SEARCH_AT_ONCE && shown < SEARCH_MAX_OFFSET;
}

/** A message the open conversation should show: the list scrolls to it once it holds it (see `revealMessage`). */
export const jumpTarget = ref<string | null>(null);
/** That jump leaves the focus where it is: the arrows go from one hit to the next. */
export const jumpQuiet = ref(false);

/** One chat's photos, files, links or voice messages, as far as they were read. */
export interface Shelf {
  chat: ConversationId;
  items: SharedMediaItem[];
  next: MessageId | null;
}
/** The items of every shelf, newest first, down to where each shelf was read: what lies below may still miss some. */
export function onShelves(shelves: readonly Shelf[]): { items: SharedMediaItem[]; more: boolean } {
  const floor = Math.max(-Infinity, ...shelves.filter((s) => s.next !== null).map((s) => s.items[s.items.length - 1]?.message.sentAtMs ?? -Infinity));
  const items = shelves.flatMap((s) => s.items).filter((i) => i.message.sentAtMs >= floor);
  return { items: items.sort((a, b) => b.message.sentAtMs - a.message.sentAtMs), more: shelves.some((s) => s.next !== null) };
}
