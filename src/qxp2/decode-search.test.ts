// the search call and the Markdown format of a text cross the worker boundary checked.
// Run: bun test src/qxp2/decode-search.test.ts
import { describe, expect, test } from "bun:test";
import { conversationId, decodeWorkerMessage } from "./decode";
import { decodeShown as decodeRequest } from "./testing/requests";

const MESSAGE = { id: "m1", conversation: "c_1-AZ", author: "me", content: { type: "text", body: "hi", format: "markdown" }, sentAtMs: 5, status: "sent", delivery: { state: "included", seq: 4 }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 };

describe("search.messages", () => {
  test("a request is decoded with its bounds", () => {
    expect(decodeRequest({ id: 1, op: "search.messages", text: "hello", conversation: null, limit: 30, offset: 0 })).toEqual({ id: 1, op: "search.messages", text: "hello", conversation: null, limit: 30, offset: 0 });
    expect(decodeRequest({ id: 2, op: "search.messages", text: "x", conversation: "c_1-AZ", limit: 200, offset: 10_000 })).toEqual({ id: 2, op: "search.messages", text: "x", conversation: conversationId("c_1-AZ"), limit: 200, offset: 10_000 });
  });

  test("hostile requests are refused", () => {
    const base = { id: 1, op: "search.messages", text: "hi", conversation: null, limit: 30, offset: 0 };
    for (const bad of [
      { ...base, offset: 10_001 },
      { ...base, offset: -1 },
      { ...base, offset: 1.5 },
      { ...base, limit: 0 },
      { ...base, limit: 201 },
      { ...base, text: "a".repeat(257) },
      { ...base, text: 5 },
      { ...base, conversation: "../x" },
      { ...base, conversation: undefined }
    ]) expect(decodeRequest(bad)).toBeNull();
  });

  test("the answer is a list of checked messages", () => {
    const ok = decodeWorkerMessage({ id: 3, op: "search.messages", ok: true, result: { messages: [MESSAGE] } });
    expect(ok && "id" in ok && ok.ok && ok.op === "search.messages" ? ok.result.messages.map((m) => m.id) : null).toEqual(["m1"]);
    expect(decodeWorkerMessage({ id: 3, op: "search.messages", ok: true, result: { messages: [{ ...MESSAGE, id: 5 }] } })).toBeNull();
    expect(decodeWorkerMessage({ id: 3, op: "search.messages", ok: true, result: { messages: 4 } })).toBeNull();
    expect(decodeWorkerMessage({ id: 3, op: "search.messages", ok: true, result: { messages: Array.from({ length: 201 }, () => MESSAGE) } })).toBeNull();
  });
});

describe("text format", () => {
  test("an outgoing text may be marked as Markdown, nothing else", () => {
    const sent = decodeRequest({ id: 1, op: "conversations.send", contact: "c1", content: { type: "text", body: "**a**", format: "markdown" } });
    expect(sent && sent.op === "conversations.send" ? sent.content : null).toEqual({ type: "text", body: "**a**", format: "markdown" });
    expect(decodeRequest({ id: 1, op: "conversations.send", contact: "c1", content: { type: "text", body: "a", format: "html" } })).toBeNull();
    const plain = decodeRequest({ id: 1, op: "conversations.send", contact: "c1", content: { type: "text", body: "a" } });
    expect(plain && plain.op === "conversations.send" && "format" in plain.content).toBe(false);
  });
});
