// QR encode → pixels → decode round trip (the safety-number payload and its
// comparison belong to the core: qxp-core `qr.rs`, `client/contacts.rs`).
// Run: bun test src/ui/qr.test.ts
import { describe, expect, test } from "bun:test";
import { decodeQr, qrDraw, qrMatrix, qrPixels, safetyGroups } from "./qr";

const DIGITS = "123456789012345678901234567890123456789012345678901234567890";

describe("QR codes", () => {
  test("an invitation link survives encoding and decoding", () => {
    const link = "https://chat.example/app/#/join?invite=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd";
    const pixels = qrPixels(qrMatrix(link));
    expect(decodeQr(pixels.data, pixels.width, pixels.height)).toBe(link);
  });

  test("the drawing keeps four modules of quiet zone, leaves the finders and the disc free", () => {
    const matrix = qrMatrix("https://chat.example/app/#/join?invite=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd");
    const n = matrix.length;
    const { d, size, margin, eyes, disc } = qrDraw(matrix);
    expect(margin).toBeGreaterThanOrEqual(4);
    expect(size).toBeCloseTo(n + 2 * margin, 2);
    expect(eyes).toHaveLength(3);
    // Every module's shape starts inside the matrix: the quiet zone stays empty.
    const starts = [...d.matchAll(/M([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]) - margin, Number(m[2]) - margin] as const);
    expect(starts.length).toBeGreaterThan(n);
    for (const [x, y] of starts) expect(Math.min(x, y) >= -0.001 && Math.max(x, y) <= n + 0.001).toBe(true);
    for (const [x, y] of starts) expect(Math.hypot(x + margin - disc.c, y + margin - disc.c)).toBeGreaterThan(disc.r);
    expect(disc.r / n).toBeCloseTo(0.119, 3);
  });

  test("a blank picture holds no code", () => {
    const data = new Uint8ClampedArray(64 * 64 * 4).fill(255);
    expect(decodeQr(data, 64, 64)).toBeNull();
  });
});

describe("safety-number QR", () => {
  test("a core safety-number payload (QXSN, version 1, 65 bytes) survives encoding and decoding", () => {
    const payload = `QXSN:AQ${"A".repeat(85)}`;
    const pixels = qrPixels(qrMatrix(payload));
    expect(decodeQr(pixels.data, pixels.width, pixels.height)).toBe(payload);
  });

  test("digits are shown in twelve groups of five", () => {
    expect(safetyGroups(DIGITS)).toHaveLength(12);
    expect(safetyGroups(DIGITS).join("")).toBe(DIGITS);
  });
});
