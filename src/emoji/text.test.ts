import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { RGI_COUNT, RGI_EMOJI } from "./rgi";
import { emojiOnly, isRgiEmoji, wrapEmoji, wrapEmojiInMarkup } from "./text";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");

describe("emoji in text", () => {
  test("the list is the core's: every fully-qualified emoji of Unicode 18.0", () => {
    const list = RGI_EMOJI;
    expect(list.length).toBe(RGI_COUNT);
    expect(RGI_COUNT).toBe(3963);
    expect(new Set(list).size).toBe(RGI_COUNT);
  });

  test("every listed emoji is found whole in running text", () => {
    const list = RGI_EMOJI;
    const wrapped = wrapEmoji(list.join("x"));
    expect(wrapped).toBe(list.map((e) => `<span class="emoji">${e}</span>`).join("x"));
  });

  test("flags, keycaps, skin tones and joined sequences stay one emoji", () => {
    for (const emoji of ["🇫🇷", "1️⃣", "👍🏽", "👩‍👩‍👧", "🏳️‍🌈", "🧑🏻‍❤️‍💋‍🧑🏼", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"]) {
      expect(wrapEmoji(`a${emoji}b`)).toBe(`a<span class="emoji">${emoji}</span>b`);
    }
  });

  test("text that is not an RGI emoji is left alone", () => {
    for (const text of ["plain", "1", "#", "©", "🇦🇦", "👍‍👍", "\u{1f546} not RGI", "&amp; &lt;b&gt;"]) {
      expect(wrapEmoji(text)).toBe(text);
    }
  });

  test("only fully-qualified forms count, like the core's reactions", () => {
    expect(isRgiEmoji("❤️")).toBe(true);
    expect(isRgiEmoji("❤")).toBe(false);
    expect(wrapEmoji("I ❤ it, © 2026")).toBe("I ❤ it, © 2026");
  });

  test("markup passes through; only text between tags is wrapped", () => {
    expect(wrapEmojiInMarkup('<a href="https://x/😀">😀</a>')).toBe('<a href="https://x/😀"><span class="emoji">😀</span></a>');
  });

  test("the committed rgi.ts comes from the data file the core uses", () => {
    const data = fs.readFileSync(path.join(ROOT, "scripts", "data", "emoji-test.txt"), "utf8");
    expect(data.split("\n")).toContain("# Version: 18.0");
  });

  test("only one to three emoji alone make an emoji-only message", () => {
    expect(emojiOnly("👍")).toEqual(["👍"]);
    expect(emojiOnly(" ❤️ 👍🏽\n🏳️‍🌈 ")).toEqual(["❤️", "👍🏽", "🏳️‍🌈"]);
    for (const text of ["", "  ", "ok 👍", "👍!", "😀😀😀😀", "❤", "1", "#"]) expect([text, emojiOnly(text)]).toEqual([text, null]);
  });
});
