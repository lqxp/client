// Which conversations an event batch makes the page read again: only the
// ones it names, never all of them for a call signal or a status.
// Run: bun test src/qxp2/store/reloadTargets.test.ts
import { describe, expect, test } from "bun:test";
import { callId, conversationId, messageId } from "../decode";
import type { CoreEvent, MessageId } from "../protocol";
import { reloadTargets } from "./reloadTargets";

const c1 = conversationId("c1");
const c2 = conversationId("c2");
const m1 = messageId("m1");
const call = callId("A".repeat(43));
const owner = (m: MessageId) => (m === m1 ? c1 : undefined);

describe("reloadTargets", () => {
  test("a message reloads its conversation only", () => {
    expect(reloadTargets([{ type: "message", conversation: c2, message: messageId("m9") }], owner)).toEqual(new Set([c2]));
  });

  test("call, typing, file and channel events reload nothing", () => {
    const quiet: CoreEvent[] = [
      { type: "callState", call, state: { state: "active" } },
      { type: "callMediaState", call, peer: 1, media: { microphone: true, camera: false, screen: false, deafened: false } },
      { type: "callRelay", call, message: { kind: "answer", sdp: "" } },
      { type: "typingChanged", conversation: c1, typing: true },
      { type: "attachment", message: m1 },
      { type: "channelUpdated" }
    ];
    expect(reloadTargets(quiet, owner)).toEqual(new Set());
  });

  test("a status reloads the conversation that holds the message, or nothing when none is loaded", () => {
    expect(reloadTargets([{ type: "messageStatus", message: m1, status: { state: "received" } }], owner)).toEqual(new Set([c1]));
    expect(reloadTargets([{ type: "messageStatus", message: messageId("m2"), status: { state: "received" } }], owner)).toEqual(new Set());
  });

  test("an event without a conversation reloads all", () => {
    expect(reloadTargets([{ type: "messagesLost", fromSlot: 1, toSlot: 2 }], owner)).toBe("all");
  });
});
