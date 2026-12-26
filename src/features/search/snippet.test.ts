// Run: bun test src/features/search/snippet.test.ts
import { describe, expect, test } from "bun:test";
import { snippet } from "./snippet";

const hits = (text: string, query: string): string[] => snippet(text, query).filter((p) => p.hit).map((p) => p.text);

describe("snippet", () => {
  test("marks words by their start, ignoring case and accents", () => {
    expect(hits("Le Café de la gare est fermé", "cafe gar")).toEqual(["Café", "gar"]);
    expect(hits("Привет, Мир", "привет")).toEqual(["Привет"]);
  });
  test("does not mark the middle of a word, or one-letter words", () => {
    expect(hits("a bcafe cafe", "afe")).toEqual([]);
    expect(hits("a b c", "a")).toEqual([]);
  });
  test("pieces join to the text, shortened around the first hit", () => {
    const text = `${"lorem ipsum ".repeat(30)}needle ${"dolor ".repeat(40)}`;
    const pieces = snippet(text, "needle");
    expect(pieces[0]?.text).toBe("…");
    expect(pieces.at(-1)?.text).toBe("…");
    expect(pieces.filter((p) => p.hit).map((p) => p.text)).toEqual(["needle"]);
    expect(pieces.map((p) => p.text).join("").length).toBeLessThan(160);
  });
  test("no query marks nothing; text stays text", () => {
    expect(snippet("<b>x</b>", "")).toEqual([{ text: "<b>x</b>", hit: false }]);
  });
  test("a long query or odd characters do not break it", () => {
    expect(() => snippet("İstanbul 😀 ́", "i̇stanbul ".repeat(50))).not.toThrow();
  });
  test("astral characters keep positions aligned (fold per UTF-16 unit)", () => {
    expect(hits("😀😀 hello world", "hello")).toEqual(["hello"]);
  });
});
