// The "new messages" divider sits before the first message the reader had not read when the conversation opened.
// Run: bun test src/features/chat/unread.test.ts
import { describe, expect, test } from "bun:test";
import { firstUnread } from "./unread";
import type { MessageView } from "./types";

const m = (id: string, own = false) => ({ id, own }) as MessageView;
const list = [m("a"), m("b"), m("c", true), m("d"), m("e")];

describe("firstUnread", () => {
  test("none unread: no divider", () => expect(firstUnread(list, 0)).toBeNull());
  test("counts only the other people's messages, from the newest", () => {
    expect(firstUnread(list, 1)).toBe("e");
    expect(firstUnread(list, 2)).toBe("d");
    expect(firstUnread(list, 3)).toBe("b");
  });
  test("more unread than loaded: the first loaded message", () => expect(firstUnread(list, 99)).toBe("a"));
  test("empty list: no divider", () => expect(firstUnread([], 3)).toBeNull());
  test("only my own messages: no divider", () => expect(firstUnread([m("x", true)], 2)).toBeNull());
});
