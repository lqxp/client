// The sentence of a search: its words, its pieces, its hits.
// Run: bun test src/features/search/find.test.ts
import "../../test-shim";
import { describe, expect, test } from "bun:test";
import { conversationId, messageId } from "@/qxp2/decode";
import type { SharedMediaItem } from "@/qxp2/protocol";
import { onShelves } from "./paging";
import { names, pieceIn } from "./snippet";

const CHATS = [{ id: "a", title: "Clearnet" }, { id: "b", title: "LAN à Brest" }];
const item = (id: string, sentAtMs: number): SharedMediaItem => ({
  message: { id: messageId(id), conversation: conversationId("c"), author: "me", content: { type: "deleted" }, sentAtMs, status: "read", delivery: { state: "queued" }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 },
  links: []
});

describe("the sentence", () => {
  test("the last word that starts a name can become its chat, the others stay", () => {
    expect(pieceIn("adresse clea", CHATS)).toEqual({ chat: "a", text: "adresse" });
    expect(pieceIn("multiprise BRÉ", CHATS)).toEqual({ chat: "b", text: "multiprise" });
    expect(pieceIn("adresse net", CHATS)).toBeNull();
    expect(pieceIn("adresse c", CHATS)).toBeNull();
    expect(pieceIn("", CHATS)).toBeNull();
  });

  test("a name is found by the start of its words, whatever the accents", () => {
    expect(names("LAN à Brest", "brest lan")).toBe(true);
    expect(names("LAN à Brest", "rest")).toBe(false);
    expect(names("Clearnet", "  ")).toBe(false);
  });
});

describe("a kind over several chats", () => {
  test("nothing is shown below where a chat was not read yet", () => {
    const shelves = [
      { chat: conversationId("a"), items: [item("a1", 90), item("a2", 50)], next: messageId("a2") },
      { chat: conversationId("b"), items: [item("b1", 80), item("b2", 10)], next: null }
    ];
    const { items, more } = onShelves(shelves);
    expect(items.map((i) => String(i.message.id))).toEqual(["a1", "b1", "a2"]);
    expect(more).toBe(true);
    expect(onShelves(shelves.map((s) => ({ ...s, next: null }))).items).toHaveLength(4);
    expect(onShelves([])).toEqual({ items: [], more: false });
  });
});
