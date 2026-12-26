// The shared media op at the worker boundary: a request is checked before
// the core sees it, and a page is checked before the page shows it. A
// "link" that is not plain https text never reaches the list.
// Run: bun test src/features/media/sharedMedia.test.ts
import { describe, expect, test } from "bun:test";
import { conversationId, decodeWorkerMessage, messageId } from "@/qxp2/decode";
import { decodeShown as decodeRequest } from "@/qxp2/testing/requests";

const MESSAGE = { id: "m1", conversation: "c1", author: "me", content: { type: "text", body: "see https://example.org/a" }, sentAtMs: 5, status: "sent", delivery: { state: "included", seq: 4 }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 };

function page(result: unknown) {
  const decoded = decodeWorkerMessage({ id: 1, op: "media.shared", ok: true, result });
  return decoded && "id" in decoded && decoded.ok && decoded.op === "media.shared" ? decoded.result : null;
}

describe("media.shared", () => {
  test("a request names a conversation, one of four kinds, a cursor or none, and 1 to 100 messages", () => {
    expect(decodeRequest({ id: 2, op: "media.shared", conversation: "c1", kind: "links", before: null, limit: 30 })).toEqual({
      id: 2, op: "media.shared", conversation: conversationId("c1"), kind: "links", before: null, limit: 30
    });
    expect(decodeRequest({ id: 2, op: "media.shared", conversation: "c1", kind: "media", before: "m9", limit: 100 })).toEqual({
      id: 2, op: "media.shared", conversation: conversationId("c1"), kind: "media", before: messageId("m9"), limit: 100
    });
    for (const bad of [
      { conversation: "../c", kind: "media", before: null, limit: 30 },
      { conversation: "c1", kind: "gifs", before: null, limit: 30 },
      { conversation: "c1", kind: "media", before: "../m", limit: 30 },
      { conversation: "c1", kind: "media", limit: 30 },
      { conversation: "c1", kind: "media", before: null, limit: 0 },
      { conversation: "c1", kind: "media", before: null, limit: 101 },
      { conversation: "c1", kind: "media", before: null, limit: "30" }
    ]) {
      expect(decodeRequest({ id: 2, op: "media.shared", ...bad })).toBeNull();
    }
  });

  test("a page decodes with its links and its cursor", () => {
    expect(page({ items: [{ message: MESSAGE, links: ["https://example.org/a"] }], next: "m1" })).toEqual({
      items: [{ message: { ...MESSAGE, id: messageId("m1"), conversation: conversationId("c1") }, links: ["https://example.org/a"] }],
      next: messageId("m1")
    });
    expect(page({ items: [] })).toEqual({ items: [] });
  });

  test("a page with anything but https text as a link is refused whole", () => {
    for (const link of ["http://example.org", "javascript:alert(1)", "https://", "https://exa mple.org", "https://example.org/\n", `https://example.org/${"a".repeat(512)}`, 7, null]) {
      expect(page({ items: [{ message: MESSAGE, links: [link] }] })).toBeNull();
    }
    expect(page({ items: [{ message: MESSAGE, links: Array.from({ length: 17 }, (_, i) => `https://example.org/${i}`) }] })).toBeNull();
    expect(page({ items: Array.from({ length: 101 }, () => ({ message: MESSAGE, links: [] })) })).toBeNull();
    expect(page({ items: [{ message: { ...MESSAGE, id: "../m" }, links: [] }] })).toBeNull();
    expect(page({ items: [{ links: [] }] })).toBeNull();
    expect(page({ items: [], next: "../m" })).toBeNull();
  });
});
