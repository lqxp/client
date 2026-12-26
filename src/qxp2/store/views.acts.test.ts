// Forwarded and pinned marks, the ticks of the core's state and "seen by" in the views.
// Run: bun test src/qxp2/store/views.acts.test.ts
import { describe, expect, test } from "bun:test";
import { messageView, tickOf } from "./views";
import { contactKeyId, conversationId, messageId } from "../decode";
import type { MessageView as CoreMessage } from "../protocol";

const alice = { id: "a", displayName: "Alice", avatarSrc: "", accent: "blue" as const };
const bob = { id: "b", displayName: "Bob", avatarSrc: "", accent: "teal" as const };
const keyA = contactKeyId("A".repeat(43));
const keyB = contactKeyId("B".repeat(43));
const byKey = (key: string) => (key === keyA ? alice : bob);
const own: CoreMessage = {
  id: messageId("m1"), conversation: conversationId("c1"), author: "me", content: { type: "text", body: "hi" }, sentAtMs: 5,
  status: "sent", delivery: { state: "acked", seq: 1 }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0
};

describe("ticks come from the core's state", () => {
  test("sending, sent, delivered and read; incoming messages have none", () => {
    expect(tickOf("sending")).toBe("sending");
    expect(tickOf("sent")).toBe("sent");
    expect(tickOf("delivered")).toBe("delivered");
    expect(tickOf("read")).toBe("read");
    expect(tickOf("received")).toBeNull();
  });

  test("an own message carries its tick, a received one carries none", () => {
    expect(messageView({ ...own, status: "read" }, alice).receipt).toEqual({ tick: "read", seenBy: null });
    expect(messageView({ ...own, status: "sending", delivery: { state: "queued" } }, alice).receipt?.tick).toBe("sending");
    expect(messageView({ ...own, author: { peer: { leaf: 1, contactKey: keyA } }, status: "received", delivery: { state: "received" } }, alice).receipt).toBeUndefined();
  });

  test("in a group the readers are named from their contact keys", () => {
    const shown = messageView({ ...own, status: "read", seenBy: { count: 2, members: [keyA, keyB] } }, byKey);
    expect(shown.receipt?.seenBy).toEqual([alice, bob]);
  });
});

describe("marks", () => {
  test("forwarded and pinned reach the view only when set", () => {
    const plain = messageView(own, alice);
    expect(plain.forwarded).toBeUndefined();
    expect(plain.pinned).toBeUndefined();
    const marked = messageView({ ...own, pinned: true, content: { type: "text", body: "hi", flags: { forwarded: true } } }, alice);
    expect(marked.forwarded).toBe(true);
    expect(marked.pinned).toBe(true);
  });

  test("a forwarded file is marked too", () => {
    const file: CoreMessage = { ...own, content: { type: "attachment", kind: "file", size: 3, expiresMs: 9, hasThumbnail: false, flags: { forwarded: true } } };
    expect(messageView(file, alice).forwarded).toBe(true);
  });
});

describe("what a contact will never read (D-287)", () => {
  test("passes the boundary and reaches the view, and nothing else does", () => {
    expect(messageView({ ...own, status: "sending", notSent: "message" }, alice).notSent).toBe("message");
    expect(messageView(own, alice).notSent).toBeUndefined();
  });
});
