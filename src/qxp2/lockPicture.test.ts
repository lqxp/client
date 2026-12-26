// The lock's picture as read back and as written (the erasure runs in Chromium: vault.browser.test.ts).
// Run: bun test src/qxp2/lockPicture.test.ts
import { describe, expect, test } from "bun:test";
import { bareJpeg, decodeLockPicture } from "./lockPicture";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const good = { v: 1, jpeg, tone: "#336699" };

describe("lock picture", () => {
  test("what is stored is untrusted: only the exact shape is drawn", () => {
    expect(decodeLockPicture(good)).toEqual({ v: 1, jpeg, tone: "#336699" });
    for (const bad of [
      undefined,
      null,
      "x",
      { ...good, v: 2 },
      { ...good, tone: "red" },
      { ...good, tone: "#336699;--x:url(//evil)" },
      { ...good, jpeg: [0xff, 0xd8, 0xff] },
      { ...good, jpeg: new TextEncoder().encode("<svg onload=alert(1)>") },
      { ...good, jpeg: new Uint8Array(1024 * 1024 + 1).fill(0xff) },
    ]) expect(decodeLockPicture(bad)).toBeNull();
  });

  test("its details are cut out: Exif, XMP, colour profile and comments go, the picture stays", () => {
    const part = (kind: number, text: string): number[] => [0xff, kind, 0, text.length + 2, ...new TextEncoder().encode(text)];
    const scan = [0xff, 0xda, 0, 3, 1, 9, 9, 0xff, 0xd9];
    const bytes = new Uint8Array([0xff, 0xd8, ...part(0xe0, "JFIF"), ...part(0xe1, "Exif GPS"), ...part(0xe2, "ICC"), ...part(0xfe, "me"), ...part(0xdb, "table"), ...scan]);
    expect([...bareJpeg(bytes)]).toEqual([0xff, 0xd8, ...part(0xe0, "JFIF"), ...part(0xdb, "table"), ...scan]);
    expect(() => bareJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]))).toThrow();
  });
});
