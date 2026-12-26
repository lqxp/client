import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { MAX_JUMP_BYTES, judge, measure } from "./size-gate";

describe("size gate", () => {
  test("a small growth only warns", () => {
    expect(judge(26_000, 26_215)).toEqual({ delta: 215, fail: false });
    expect(judge(400_000, 400_000 + MAX_JUMP_BYTES)).toEqual({ delta: MAX_JUMP_BYTES, fail: false });
  });

  test("more than 5 KB in one change fails, whatever the file size", () => {
    expect(judge(400_000, 400_000 + MAX_JUMP_BYTES + 1).fail).toBe(true);
  });

  test("more than 10 % of the file in one change fails", () => {
    expect(judge(20_000, 22_000).fail).toBe(false);
    expect(judge(20_000, 22_001).fail).toBe(true);
  });

  test("shrinking never fails", () => {
    expect(judge(26_000, 10_000)).toEqual({ delta: -16_000, fail: false });
  });

  test("measure sums gzip -9 per kind and ignores maps and other assets", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "size-gate-"));
    try {
      const css = Buffer.from(".a{color:red}".repeat(50));
      const js = Buffer.from("export const a = 1;\n".repeat(50));
      fs.writeFileSync(path.join(dir, "index-x.css"), css);
      fs.writeFileSync(path.join(dir, "index-x.js"), js);
      fs.writeFileSync(path.join(dir, "worker-y.js"), js);
      fs.writeFileSync(path.join(dir, "index-x.js.map"), "{}".repeat(1000));
      fs.writeFileSync(path.join(dir, "core.wasm"), Buffer.alloc(1000));
      const gz = (b: Buffer) => zlib.gzipSync(b, { level: 9 }).length;
      expect(measure(dir)).toEqual({ css: gz(css), js: 2 * gz(js) });
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
  });
});
