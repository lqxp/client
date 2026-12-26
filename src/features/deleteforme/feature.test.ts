// Our own message still sending cannot be deleted here, unless what became of it is already said for good.
// Run: bun test src/features/deleteforme/feature.test.ts
import { expect, test } from "bun:test";
import { feature } from "./feature";
import type { MessageView } from "@/features/chat/types";

const sending: MessageView = {
  id: "m", author: { id: "self", displayName: "", avatarSrc: "", accent: "blue" }, own: true, body: { kind: "text", text: "hi", format: "plain" },
  sentAtMs: 1, status: "queued", edited: false, editable: false, deletable: false, reactions: [], replyTo: null, threadReplies: 0,
  receipt: { tick: "sending", seenBy: null }
};
const offered = (message: MessageView) => feature.messageActions?.[0]?.available?.({ conversationId: "c", group: null, message });

test("a message that waits stays, one that will not leave again can go", () => {
  expect(offered(sending)).toBe(false);
  expect(offered({ ...sending, notSent: "edit" })).toBe(false);
  expect(offered({ ...sending, notSent: "message" })).toBe(true);
  expect(offered({ ...sending, notSent: "maybeMessage" })).toBe(true);
  expect(offered({ ...sending, notSent: "unknown" })).toBe(true);
});
