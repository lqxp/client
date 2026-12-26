import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { inflateSync } from "fflate";
import { readBundle } from "./bundle";
import { isRgiEmoji } from "./text";
import { emojiCacheDir } from "../../scripts/emoji-cache";

// Packed by `bun scripts/gen-emoji.ts pack`; a missing cache fails here, loudly.
const FILE = path.join(emojiCacheDir(path.dirname(new URL(import.meta.url).pathname)), "out", "web", "noto-animated.bin");
const bytes = new Uint8Array(fs.readFileSync(FILE));

function frame(header: string, body: Uint8Array = new Uint8Array()): Uint8Array {
  const head = new TextEncoder().encode(header);
  const out = new Uint8Array(8 + head.length + body.length);
  out.set(new TextEncoder().encode("QXE1"));
  new DataView(out.buffer).setUint32(4, head.length, true);
  out.set(head, 8);
  out.set(body, 8 + head.length);
  return out;
}

function hasExpression(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(hasExpression);
  if (node === null || typeof node !== "object") return false;
  return Object.entries(node).some(([key, value]) => (key === "x" && typeof value === "string") || hasExpression(value));
}

describe("animation bundle", () => {
  test("ships 850 animations under 10 MB, keyed by RGI emoji", () => {
    expect(bytes.length).toBeLessThan(10_000_000);
    const { header } = readBundle(bytes);
    const emoji = Object.keys(header.emoji);
    expect(emoji.length).toBe(850);
    expect(emoji.filter((e) => !isRgiEmoji(e))).toEqual([]);
  });

  test("every family inflates to Lottie data the light player can play: no expressions, images or fonts", () => {
    const { header, body } = readBundle(bytes);
    const found = new Set<string>();
    for (const [offset, size] of header.families) {
      const family: unknown = JSON.parse(new TextDecoder().decode(inflateSync(body.subarray(offset, offset + size))));
      if (family === null || typeof family !== "object") throw new Error("family is not an object");
      for (const emoji of Object.keys(family)) {
        const animation: unknown = Reflect.get(family, emoji);
        found.add(emoji);
        if (animation === null || typeof animation !== "object") throw new Error(`${emoji}: not an object`);
        expect([emoji, hasExpression(animation)]).toEqual([emoji, false]);
        const assets: unknown = Reflect.get(animation, "assets");
        const external = Array.isArray(assets) && assets.some((a: unknown) => a !== null && typeof a === "object" && "p" in a && !("layers" in a));
        expect([emoji, external, Reflect.has(animation, "fonts")]).toEqual([emoji, false, false]);
      }
    }
    expect(found).toEqual(new Set(Object.keys(header.emoji)));
    // Inflates and walks 68 MB of JSON: seconds, more on a loaded machine.
  }, 60_000);

  test("malformed bundles are refused", () => {
    expect(() => readBundle(new Uint8Array([1, 2, 3]))).toThrow();
    expect(() => readBundle(frame("{}").map((b, i) => (i === 0 ? 0 : b)))).toThrow("not an emoji bundle");
    const truncated = frame('{"emoji":{},"families":[]}');
    new DataView(truncated.buffer).setUint32(4, 1000, true);
    expect(() => readBundle(truncated)).toThrow("truncated");
    expect(() => readBundle(frame('{"emoji":{"😀":0},"families":[[0,5]]}', new Uint8Array(4)))).toThrow("out of bounds");
    expect(() => readBundle(frame('{"emoji":{"😀":1},"families":[[0,4]]}', new Uint8Array(4)))).toThrow("index");
    expect(() => readBundle(frame('{"emoji":{"😀":0},"families":[[-1,4]]}', new Uint8Array(4)))).toThrow("out of bounds");
    expect(() => readBundle(frame("[]"))).toThrow();
  });
});
