// The divider shows once the history is loaded, before the first unread message, with the count.
// Run: bun test src/features/chat/new-divider.test.ts
import "../../test-shim";
import { renderComponent } from "../../test-vue";
import { expect, test } from "bun:test";
import type { MessageView } from "./types";

const m = (id: string, own = false): MessageView =>
  ({ id, own, author: { id: own ? "me" : "bob", displayName: "Bob", avatarSrc: "", accent: "blue" }, body: { kind: "text", text: id, format: "plain" }, sentAtMs: 1_000_000 + Number(id.slice(1)) * 1000, status: "received", edited: false, editable: false, deletable: false, reactions: [], replyTo: null, threadReplies: 0 });

test("the divider sits before the first unread message", async () => {
  const { default: MessageList } = await import("./MessageList.vue");
  const html = await renderComponent(MessageList, { messages: [m("m1"), m("m2"), m("m3", true), m("m4"), m("m5")], label: "Bob", loaded: true, unread: 2 });
  const at = html.indexOf("data-new-divider");
  expect(at).toBeGreaterThan(-1);
  expect(html.indexOf('data-message-id="m4"')).toBeGreaterThan(at);
  expect(html.indexOf('data-message-id="m3"')).toBeLessThan(at);
  expect(html).toContain("2 new messages");
});

test("nothing unread: no divider", async () => {
  const { default: MessageList } = await import("./MessageList.vue");
  const html = await renderComponent(MessageList, { messages: [m("m1")], label: "Bob", loaded: true, unread: 0 });
  expect(html).not.toContain("data-new-divider");
});
