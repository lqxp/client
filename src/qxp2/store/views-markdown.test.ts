// a received Markdown text keeps its format into the view, so the bubble renders it.
// Run: bun test src/qxp2/store/views-markdown.test.ts
import { describe, expect, test } from "bun:test";
import { memberOf, messageView } from "./views";
import { contactKeyId, conversationId, messageId } from "../decode";

describe("text format in the view", () => {
  const peer = memberOf({ conversation: conversationId("c1"), displayName: "Bob", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "");
  const from = { peer: { leaf: 0, contactKey: contactKeyId("A".repeat(43)) } };
  const view = (content: { type: "text"; body: string; format?: "plain" | "markdown" }) =>
    messageView({ id: messageId("m1"), conversation: conversationId("c1"), author: from, content, sentAtMs: 1, status: "received", delivery: { state: "received" }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 }, peer).body;

  test("Markdown stays Markdown, an absent format is plain", () => {
    expect(view({ type: "text", body: "**x**", format: "markdown" })).toEqual({ kind: "text", text: "**x**", format: "markdown" });
    expect(view({ type: "text", body: "**x**" })).toEqual({ kind: "text", text: "**x**", format: "plain" });
  });
});
