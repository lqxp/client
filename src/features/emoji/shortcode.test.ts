import { describe, expect, test } from "bun:test";
import { insertShortcode, shortcodeAt } from "./shortcode";

describe(":shortcode: suggestions", () => {
  test("only a colon at a word start followed by two or more letters opens them", () => {
    for (const text of ["", ":", ":a", "10:30", "a:bc", "http://example", "::sm", ": sm", ":sm ile", `:${"a".repeat(33)}`, "see:smile", ":sm:"]) {
      expect(shortcodeAt(text, text.length)).toBeNull();
    }
    expect(shortcodeAt(":sm", 3)).toEqual({ start: 0, query: "sm" });
    expect(shortcodeAt("hi :thumbs_up", 13)).toEqual({ start: 3, query: "thumbs_up" });
    expect(shortcodeAt("hi\n:cœur", 8)).toEqual({ start: 3, query: "cœur" });
    expect(shortcodeAt(":сердце", 7)).toEqual({ start: 0, query: "сердце" });
  });

  test("the caret decides: text after it is not part of the query", () => {
    expect(shortcodeAt(":smile and more", 6)).toEqual({ start: 0, query: "smile" });
    expect(shortcodeAt(":smile and more", 15)).toBeNull();
  });

  test("the emoji replaces the colon and the query, the caret goes after it", () => {
    expect(insertShortcode("hi :thu there", { start: 3, query: "thu" }, "👍")).toEqual({ text: "hi 👍 there", caret: 5 });
  });
});

describe(":shortcode: candidates", () => {
  test("match CLDR names in the user's language and English, at most the limit", async () => {
    const { loadEmojiNames } = await import("@/emoji/names");
    const { RGI_EMOJI } = await import("@/emoji/rgi");
    const { shortcodeCandidates } = await import("./shortcode");
    const all = RGI_EMOJI.filter((e) => !/[\u{1F3FB}-\u{1F3FF}]/u.test(e)) as never[];
    const fr = await loadEmojiNames("fr");
    expect(shortcodeCandidates(all, fr, "pouce")).toContain("👍");
    expect(shortcodeCandidates(all, fr, "thumbs_up")).toContain("👍");
    expect(shortcodeCandidates(all, fr, "zzzqqq")).toEqual([]);
    const en = await loadEmojiNames("en");
    expect(shortcodeCandidates(all, en, "party").slice(0, 2)).toEqual(["🥳", "🎉"]);
    expect(shortcodeCandidates(all, fr, "visage", 5)).toHaveLength(5);
  });
});
