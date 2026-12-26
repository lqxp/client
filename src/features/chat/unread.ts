/**
 * Where the "new messages" divider goes: before the first message the reader
 * had not read when the conversation opened. `unread` is the core's count
 * (`unreadCounts`), which counts other people's messages only.
 * TODO(core): when the core exposes the first unread message (read marker),
 * return that id here instead of counting back from the newest.
 */
import type { MessageView } from "./types";

export function firstUnread(messages: readonly MessageView[], unread: number): string | null {
  let first: string | null = null;
  for (let i = messages.length - 1, left = unread; i >= 0 && left > 0; i--) {
    const message = messages[i];
    if (message && !message.own) {
      first = message.id;
      left--;
    }
  }
  return first;
}
