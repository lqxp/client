// The pinned bar: the one shown, cycling through several, the honest limit.
// Run: bun test src/features/pin/pins.test.ts
import { describe, expect, test } from "bun:test";
import { advance, barOf, MAX_PINS, pinSnippet } from "./pins";
import { jumpToPin } from "./jump";

describe("barOf", () => {
  test("nothing pinned, no bar", () => {
    expect(barOf([], 0)).toBeNull();
  });

  test("shows the pin at the cursor, counted from 1", () => {
    expect(barOf(["a", "b", "c"], 1)).toEqual({ id: "b", position: 2, total: 3 });
  });

  test("a cursor past the end (a pin was removed) falls back on the last one", () => {
    expect(barOf(["a", "b"], 5)).toEqual({ id: "b", position: 2, total: 2 });
  });

  test("never shows more than the core's limit", () => {
    const many = Array.from({ length: 12 }, (_, i) => `m${i}`);
    expect(barOf(many, 0)?.total).toBe(MAX_PINS);
  });
});

describe("advance", () => {
  test("goes to the next pin and comes back to the first", () => {
    expect(advance(0, 3)).toBe(1);
    expect(advance(2, 3)).toBe(0);
    expect(advance(0, 1)).toBe(0);
    expect(advance(0, 0)).toBe(0);
  });
});

describe("pinSnippet", () => {
  test("a text shows its words, a file its kind", () => {
    expect(pinSnippet({ type: "text", body: "see you at 8" })).toEqual({ kind: "text", text: "see you at 8" });
    expect(pinSnippet({ type: "attachment", kind: "image", size: 1, expiresMs: 1, hasThumbnail: true })).toEqual({ kind: "file", file: "image" });
    expect(pinSnippet({ type: "attachment", kind: "avatar", size: 1, expiresMs: 1, hasThumbnail: false })).toEqual({ kind: "file", file: "file" });
    expect(pinSnippet({ type: "pollCreate", question: "Where?", options: ["a", "b"], multi: false })).toEqual({ kind: "text", text: "Where?" });
    expect(pinSnippet({ type: "deleted" })).toEqual({ kind: "other" });
  });
});

describe("jumpToPin", () => {
  test("jumps at once to a loaded message", async () => {
    const jumped: string[] = [];
    const ok = await jumpToPin({ has: () => true, jumpTo: async (id) => void jumped.push(id) }, "m1", async () => false);
    expect([ok, jumped]).toEqual([true, ["m1"]]);
  });

  test("loads older pages until the message is there", async () => {
    let loaded = 0;
    const jumped: string[] = [];
    const list = { has: () => loaded >= 2, jumpTo: async (id: string) => void jumped.push(id) };
    const ok = await jumpToPin(list, "m1", async () => ++loaded > 0);
    expect([ok, loaded, jumped]).toEqual([true, 2, ["m1"]]);
  });

  test("says so when the message is not on this device", async () => {
    const ok = await jumpToPin({ has: () => false, jumpTo: async () => undefined }, "m1", async () => false);
    expect(ok).toBe(false);
    expect(await jumpToPin(null, "m1", async () => false)).toBe(false);
  });
});
