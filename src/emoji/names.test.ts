import { describe, expect, test } from "bun:test";
import { RGI_EMOJI } from "./rgi";
import { loadEmojiNames, SKIN_TONES, withTone } from "./names";

const TONE = /[\u{1F3FB}-\u{1F3FF}]/u;

describe("emoji names and skin tones", () => {
  test("every base emoji that Unicode offers in one uniform tone gets it", () => {
    const rgi = new Set(RGI_EMOJI);
    const base = RGI_EMOJI.filter((e) => !TONE.test(e));
    let toned = 0;
    for (const tone of SKIN_TONES) {
      for (const emoji of base) {
        const result = withTone(emoji, tone);
        expect(rgi.has(result)).toBe(true);
        if (result !== emoji) {
          toned++;
          expect([...result].filter((c) => TONE.test(c)).every((c) => c === tone)).toBe(true);
        }
      }
    }
    // Uniformly toned sequences of the data file, counted for one tone.
    const uniform = RGI_EMOJI.filter((e) => [...e].filter((c) => TONE.test(c)).length > 0 && [...e].filter((c) => TONE.test(c)).every((c) => c === SKIN_TONES[0]));
    expect(toned).toBe(uniform.length * SKIN_TONES.length);
    expect(withTone("👍", "")).toBe("👍");
    expect(withTone("😀", SKIN_TONES[2])).toBe("😀");
  });

  test("search finds emoji by CLDR name in the user's language and in English", async () => {
    const fr = await loadEmojiNames("fr");
    expect(fr.name("😂")).toBe("visage riant aux larmes");
    expect(fr.matches("❤️", "coeur")).toBe(true);
    expect(fr.matches("❤️", "heart")).toBe(true);
    expect(fr.matches("🐱", "chat")).toBe(true);
    expect(fr.matches("🐱", "")).toBe(false);
    const ru = await loadEmojiNames("ru");
    expect(ru.matches("🐱", "кош")).toBe(true);
    const pl = await loadEmojiNames("pl");
    expect(pl.matches("👍", "kciuk")).toBe(true);
    const es = await loadEmojiNames("es");
    expect(es.matches("🎂", "cumpleanos")).toBe(true);
    expect((await loadEmojiNames("xx")).name("😂")).toBe("face with tears of joy");
  });
});
