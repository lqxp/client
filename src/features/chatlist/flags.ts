/**
 * The chat list's flags (pin, archive, unread mark, nickname) as the core
 * keeps them, put on the rows the list shows, and the entries of a row's
 * menu. The core is the only store: a reload or another tab shows the same.
 */
import type { ConversationSummary } from "@/features/chat/types";
import type { ChatFlags, ConversationFlags, ConversationId } from "@/qxp2/protocol";

const DEFAULTS: ChatFlags = { pinned: false, archived: false, markedUnread: false };

export function flagsOf(all: readonly ConversationFlags[], id: string): ChatFlags {
  return all.find((f) => f.conversation === id)?.flags ?? DEFAULTS;
}

/** The rows with their flags, pinned chats first (the order given is kept otherwise). */
export function withChatFlags(rows: readonly ConversationSummary[], all: readonly ConversationFlags[]): ConversationSummary[] {
  return rows
    .map((row) => {
      const flags = flagsOf(all, row.id);
      return {
        ...row,
        title: flags.nickname ?? row.title,
        unread: flags.markedUnread ? Math.max(1, row.unread) : row.unread,
        pinned: flags.pinned ?? false,
        archived: flags.archived ?? false,
      };
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
}

/** Something new here calls me: a mention always does, a muted chat never otherwise, an archived one neither. */
export function callsForMe(row: ConversationSummary): boolean {
  return Boolean(row.mention) || (row.unread > 0 && !row.muted && !row.archived);
}

/** The number on Discussions: the unread messages of the chats that call me, and one for a mention without a count. */
export function unreadBadge(rows: readonly ConversationSummary[]): number {
  return rows.filter(callsForMe).reduce((sum, row) => sum + (row.muted ? 1 : Math.max(1, row.unread)), 0);
}

export type RowActionId = "pin" | "unpin" | "mute" | "unread" | "read" | "archive" | "unarchive" | "rename" | "clear" | "delete" | "leave";

/** The menu of a row, top to bottom. A group has no mute here and no nickname, and is left, not deleted. */
export function rowActionIds(row: ConversationSummary): RowActionId[] {
  const group = (row.kind ?? "direct") !== "direct";
  const ids: RowActionId[] = [row.pinned ? "unpin" : "pin"];
  if (!group) ids.push("mute");
  ids.push(row.unread > 0 ? "read" : "unread", row.archived ? "unarchive" : "archive");
  if (!group) ids.push("rename");
  ids.push("clear", group ? "leave" : "delete");
  return ids;
}

/** The core's bound on a nickname, in bytes. */
export const MAX_NICKNAME_BYTES = 64;

/** Whether the core would refuse this nickname (empty is "no nickname", never an error). */
export function nicknameError(name: string): boolean {
  const trimmed = name.trim();
  const control = [...trimmed].some((c) => {
    const code = c.codePointAt(0) ?? 0;
    return code < 0x20 || (code >= 0x7f && code <= 0x9f);
  });
  return control || new TextEncoder().encode(trimmed).length > MAX_NICKNAME_BYTES;
}

export type ChatListAsk = { kind: "clear" | "delete" | "leave" | "rename"; id: ConversationId; name: string; nickname: string };
