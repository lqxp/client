// Run: bun test src/features/chatlist/flags.test.ts
import { describe, expect, test } from "bun:test";
import type { ConversationSummary } from "@/features/chat/types";
import type { ConversationFlags } from "@/qxp2/protocol";
import { conversationId } from "@/qxp2/decode";
import { callsForMe, flagsOf, nicknameError, rowActionIds, unreadBadge, withChatFlags } from "./flags";

const A = conversationId("a".repeat(22));
const B = conversationId("b".repeat(22));
const C = conversationId("c".repeat(22));

function row(id: string, lastAtMs: number, more: Partial<ConversationSummary> = {}): ConversationSummary {
  return { id, title: id.slice(0, 1), avatarSrc: "", accent: "blue", state: "active", verified: false, lastText: "", lastUnsupported: false, lastAttachment: null, lastAtMs, unread: 0, ...more };
}

// The fields a test looks at (bun's types here lack toMatchObject).
const seen = (r: ConversationSummary | undefined) => ({ pinned: r?.pinned, archived: r?.archived, title: r?.title, unread: r?.unread });

const flags = (conversation: typeof A, more: Partial<ConversationFlags["flags"]>): ConversationFlags => ({
  conversation,
  flags: { pinned: false, archived: false, markedUnread: false, ...more },
});

describe("withChatFlags", () => {
  test("pinned chats come first and keep their order by time; the others keep theirs", () => {
    const rows = [row(A, 30), row(B, 20), row(C, 10)];
    const shown = withChatFlags(rows, [flags(C, { pinned: true }), flags(B, { pinned: true })]);
    expect(shown.map((r) => r.id)).toEqual([B, C, A]);
    expect(shown.map((r) => r.pinned)).toEqual([true, true, false]);
  });

  test("archive, the unread mark and the nickname reach the row", () => {
    const [a, b] = withChatFlags([row(A, 2, { unread: 3 }), row(B, 1)], [flags(A, { archived: true, nickname: "Bobby" }), flags(B, { markedUnread: true })]);
    expect(seen(a)).toEqual({ pinned: false, archived: true, title: "Bobby", unread: 3 });
    // A chat marked unread counts as one although every message was seen.
    expect(seen(b)).toEqual({ pinned: false, archived: false, title: "b", unread: 1 });
  });

  test("a chat without flags has the defaults", () => {
    expect(flagsOf([], A)).toEqual({ pinned: false, archived: false, markedUnread: false });
    expect(seen(withChatFlags([row(A, 1)], [])[0])).toEqual({ pinned: false, archived: false, title: "a", unread: 0 });
  });
});

describe("rowActionIds", () => {
  test("a direct chat can be renamed, cleared and deleted; a group is left instead", () => {
    expect(rowActionIds(row(A, 1))).toEqual(["pin", "mute", "unread", "archive", "rename", "clear", "delete"]);
    expect(rowActionIds(row(A, 1, { kind: "group" }))).toEqual(["pin", "unread", "archive", "clear", "leave"]);
  });

  test("what is set can be undone: unpin, unarchive, mark as read", () => {
    expect(rowActionIds(row(A, 1, { pinned: true, archived: true, unread: 2 })).slice(0, 4)).toEqual(["unpin", "mute", "read", "unarchive"]);
  });
});

describe("nicknameError", () => {
  test("accepts what the core accepts, counted in bytes", () => {
    expect(nicknameError("Bobby")).toBe(false);
    expect(nicknameError("é".repeat(32))).toBe(false);
    expect(nicknameError("")).toBe(false);
    expect(nicknameError("é".repeat(33))).toBe(true);
    expect(nicknameError("Bo\nb")).toBe(true);
  });
});

describe("what calls me", () => {
  test("a muted or archived chat does not, a mention always does", () => {
    expect([row(A, 1, { unread: 2 }), row(A, 1, { unread: 2, muted: true }), row(A, 1, { unread: 2, archived: true }), row(A, 1, { mention: true, muted: true }), row(A, 1)].map(callsForMe)).toEqual([true, false, false, true, false]);
  });

  test("the number on Discussions leaves muted chats out, but counts their mentions", () => {
    expect(unreadBadge([row(A, 3, { unread: 2 }), row(B, 2, { unread: 40, muted: true }), row(C, 1, { unread: 7, muted: true, mention: true })])).toBe(3);
    expect(unreadBadge([row(A, 1, { mention: true })])).toBe(1);
    expect(unreadBadge([])).toBe(0);
  });
});
