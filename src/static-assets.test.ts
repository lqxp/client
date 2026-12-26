// No stylesheet points at a
// static file that does not exist (a missing font fails silently and falls
// back to another face).
// Run: bun test src/static-assets.test.ts
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function sources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sources(full, out);
    else if (/\.(vue|css|ts|html)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

const files = [...sources(path.join(ROOT, "src")), path.join(ROOT, "index.html")];

describe("static assets (W6)", () => {
  test("no Whitney font file or reference remains", () => {
    expect(fs.readdirSync(path.join(ROOT, "public"), { recursive: true, encoding: "utf8" }).filter((f) => /whitney/i.test(f))).toEqual([]);
    const hits = files.filter((file) => /whitney/i.test(fs.readFileSync(file, "utf8")));
    expect(hits.map((file) => path.relative(ROOT, file))).toEqual([]);
  });

  test("every absolute url() in styles resolves to a file in public/", () => {
    const missing: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      for (const match of text.matchAll(/url\(\s*["']?(\/[^"')]+)["']?\s*\)/g)) {
        const target = (match[1] ?? "").split(/[?#]/)[0] ?? "";
        if (!fs.existsSync(path.join(ROOT, "public", target))) missing.push(`${path.relative(ROOT, file)}: ${target}`);
      }
    }
    expect(missing).toEqual([]);
  });

  test("checkboxes and radios are drawn by the M3 components, never raw (src/ui/m3 only)", () => {
    const m3 = path.join(ROOT, "src", "ui", "m3");
    const raw = files.filter((file) => !file.startsWith(m3) && /type=["'](checkbox|radio)["']|\.type\s*=\s*["'](checkbox|radio)["']/.test(fs.readFileSync(file, "utf8")));
    expect(raw.map((file) => path.relative(ROOT, file))).toEqual([]);
  });
});
