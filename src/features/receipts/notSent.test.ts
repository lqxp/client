// A message waits, it never fails. After 60 s still sending it says "Not sent yet" with its age.
// Run: bun test src/features/receipts/notSent.test.ts
import { describe, expect, test } from "bun:test";
import { ageText, canSendAgain, NOT_SENT_MS, notSentFor } from "./notSent";
import type { MessageView } from "@/features/chat/types";

const base: MessageView = {
  id: "m", author: { id: "self", displayName: "", avatarSrc: "", accent: "blue" }, own: true, body: { kind: "text", text: "hi", format: "plain" },
  sentAtMs: 1_000_000, status: "queued", edited: false, editable: false, deletable: false, reactions: [], replyTo: null, threadReplies: 0,
  receipt: { tick: "sending", seenBy: null }
};

describe("notSentFor", () => {
  test("nothing before 60 seconds, the age from 60 seconds on", () => {
    expect(notSentFor(base, base.sentAtMs + NOT_SENT_MS - 1)).toBeNull();
    expect(notSentFor(base, base.sentAtMs + NOT_SENT_MS)).toBe(NOT_SENT_MS);
    expect(notSentFor(base, base.sentAtMs + 5 * 60_000)).toBe(5 * 60_000);
  });

  test("only our own messages still sending", () => {
    const later = base.sentAtMs + 10 * 60_000;
    expect(notSentFor({ ...base, receipt: { tick: "sent", seenBy: null } }, later)).toBeNull();
    expect(notSentFor({ ...base, own: false }, later)).toBeNull();
  });

  test("a clock behind the sender's does not make a negative age", () => {
    expect(notSentFor(base, base.sentAtMs - 5000)).toBeNull();
  });
});

describe("ageText", () => {
  test("is said in the reader's language", () => {
    expect(ageText(2 * 60_000, "en")).toMatch(/2/);
    expect(ageText(2 * 60_000, "fr")).toMatch(/2/);
    expect(ageText(3 * 3_600_000, "en")).toMatch(/3/);
  });
});

describe("what waited too long for a new key (D-287)", () => {
  const file: MessageView = { ...base, notSent: "message", body: { kind: "attachment", attachment: {} as never } };
  test("is said for good, not as a message still waiting", () => {
    expect(notSentFor(file, base.sentAtMs + 10 * 60_000)).toBeNull();
  });
  test("only a file can go again", () => {
    expect(canSendAgain(file)).toBe(true);
    expect(canSendAgain({ ...file, notSent: "maybeMessage" })).toBe(true);
    expect(canSendAgain({ ...file, notSent: "unknown" })).toBe(false);
    expect(canSendAgain({ ...base, notSent: "edit" })).toBe(false);
    expect(canSendAgain({ ...file, notSent: undefined } as never)).toBe(false);
  });
});
