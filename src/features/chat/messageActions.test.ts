// Run: bun test src/features/chat/messageActions.test.ts
import { describe, expect, test } from "bun:test";
import { DIRECT_MESSAGE_ACTIONS, messageActions } from "./messageActions";
import type { MessageView } from "./types";

const t = (key: string) => key;
const own: MessageView = {
  id: "m1",
  author: { id: "self", displayName: "", avatarSrc: "", accent: "blue" },
  own: true,
  body: { kind: "text", text: "hi", format: "plain" },
  sentAtMs: 1,
  status: "included",
  edited: false,
  editable: true,
  deletable: true,
  reactions: [],
  replyTo: null,
  threadReplies: 0
};

describe("message actions of a one-to-one chat", () => {
  test("our own recent message offers delete for everyone, last and set apart", () => {
    const list = messageActions(own, DIRECT_MESSAGE_ACTIONS, t);
    const last = list.at(-1);
    expect([last?.id, last?.danger, last?.separated]).toEqual(["delete", true, true]);
  });

  test("a message past the window or from the contact does not", () => {
    expect(messageActions({ ...own, deletable: false }, DIRECT_MESSAGE_ACTIONS, t).some((a) => a.id === "delete")).toBe(false);
    expect(messageActions({ ...own, own: false, deletable: false }, DIRECT_MESSAGE_ACTIONS, t).some((a) => a.id === "delete")).toBe(false);
  });
});
