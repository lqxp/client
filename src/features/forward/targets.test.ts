// The forward picker: up to 8 targets, files not to groups, honest reasons.
// Run: bun test src/features/forward/targets.test.ts
import { describe, expect, test } from "bun:test";
import { MAX_TARGETS, pickable, refusalOf, toggle } from "./targets";
import type { ConversationSummary } from "@/features/chat/types";

const chat = (id: string, over: Partial<ConversationSummary> = {}): ConversationSummary => ({
  id, title: id, avatarSrc: "", accent: "blue", state: "active", verified: false, lastText: "", lastUnsupported: false, lastAttachment: null, lastAtMs: 0, unread: 0, ...over
});

describe("toggle", () => {
  test("adds and removes", () => {
    expect(toggle([], "a")).toEqual(["a"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
  });

  test("stops at 8", () => {
    const eight = Array.from({ length: MAX_TARGETS }, (_, i) => `c${i}`);
    expect(toggle(eight, "extra")).toEqual(eight);
    expect(toggle(eight, "c3")).toHaveLength(MAX_TARGETS - 1);
  });
});

describe("pickable", () => {
  const list = [chat("direct"), chat("group", { kind: "group" }), chat("waiting", { state: "awaiting" }), chat("blocked")];
  const blocked = new Set(["blocked"]);

  test("a text goes to every active chat that is not blocked", () => {
    expect(pickable(list, blocked, false).map((p) => [p.id, p.reason])).toEqual([["direct", null], ["group", null]]);
  });

  test("a file is not offered to groups, and says why", () => {
    expect(pickable(list, blocked, true).map((p) => [p.id, p.reason])).toEqual([["direct", null], ["group", "fileToGroup"]]);
  });
});

describe("refusalOf", () => {
  test("says why a message cannot be forwarded", () => {
    expect(refusalOf("invalid")).toBe("source");
    expect(refusalOf("notFound")).toBe("source");
    expect(refusalOf("unsupported")).toBe("fileToGroup");
    expect(refusalOf("blocked")).toBe("blocked");
    expect(refusalOf("tooLarge")).toBe("tooMany");
    expect(refusalOf("conflict")).toBe("locked");
    expect(refusalOf("internal")).toBe("other");
  });
});
