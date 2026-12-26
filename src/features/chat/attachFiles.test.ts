// What the composer keeps of a picked file: the kind it can clean and a
// name the core accepts.
// Run: bun test src/features/chat/attachFiles.test.ts
import { describe, expect, test } from "bun:test";
import { fileName, pickedKind, tooLarge } from "./attachFiles";

describe("picked files", () => {
  test("only raster images are cleaned; SVG, HEIC and documents go as files", () => {
    expect(["image/jpeg", "image/PNG", "image/webp", "image/gif"].map(pickedKind)).toEqual(["image", "image", "image", "image"]);
    expect(["image/svg+xml", "image/heic", "application/pdf", "video/mp4", ""].map(pickedKind)).toEqual(["file", "file", "file", "file", "file"]);
  });

  test("names lose paths and control characters and stop at 128 bytes on a character boundary", () => {
    expect(fileName("../../etc/passwd")).toBe("....etcpasswd");
    expect(fileName("a\u0000b\u001fc\u0085d\\e.txt")).toBe("abcde.txt");
    expect(fileName("  report.pdf ")).toBe("report.pdf");
    expect(fileName("é".repeat(70))).toBe("é".repeat(64));
    expect(new TextEncoder().encode(fileName("😀".repeat(40)) ?? "").length).toBe(128);
    expect([fileName(""), fileName("/"), fileName("."), fileName("..")]).toEqual([null, null, null, null]);
  });

  test("the core's 100 MB bound", () => {
    expect([tooLarge(100_000_000), tooLarge(100_000_001)]).toEqual([false, true]);
  });
});
