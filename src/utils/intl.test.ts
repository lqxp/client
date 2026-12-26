// Intl formatters are built once per locale and option set.
// Run: bun test src/utils/intl.test.ts
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { dateFormat, numberFormat, pluralRules, relativeTimeFormat } from "./intl";

const SRC = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function sources(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sources(full, out);
    else if (/\.(ts|vue)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

describe("intl", () => {
  test("one instance per locale and option set", () => {
    expect(dateFormat("fr", { hour: "numeric", minute: "2-digit" })).toBe(dateFormat("fr", { hour: "numeric", minute: "2-digit" }));
    expect(dateFormat("fr", { hour: "numeric" })).not.toBe(dateFormat("en", { hour: "numeric" }));
    expect(dateFormat("fr", { hour: "numeric" })).not.toBe(dateFormat("fr", { minute: "2-digit" }));
    expect(numberFormat("pl")).toBe(numberFormat("pl"));
    expect(numberFormat()).toBe(numberFormat(undefined));
    expect(relativeTimeFormat("ru", { numeric: "auto" })).toBe(relativeTimeFormat("ru", { numeric: "auto" }));
    expect(pluralRules("es")).toBe(pluralRules("es"));
    expect(dateFormat("fr", { dateStyle: "medium" }).resolvedOptions().locale).toBe("fr");
  });

  test("no formatter is built outside the cache", () => {
    const offenders = sources(SRC)
      .filter((file) => !file.endsWith(path.join("utils", "intl.ts")))
      .filter((file) => /new Intl\.(DateTimeFormat|NumberFormat|RelativeTimeFormat|PluralRules)\b|\.toLocale(Date|Time)?String\(/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  test("a cached formatter is cheaper than a new one", () => {
    const at = new Date(2026, 10, 9, 14, 5);
    const options: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
    const runs = 2000;
    let t0 = performance.now();
    for (let i = 0; i < runs; i++) new Intl.DateTimeFormat("fr", options).format(at);
    const fresh = performance.now() - t0;
    t0 = performance.now();
    for (let i = 0; i < runs; i++) dateFormat("fr", options).format(at);
    const reused = performance.now() - t0;
    console.log(`${runs} times "14:05": new formatter ${fresh.toFixed(1)} ms, cached ${reused.toFixed(1)} ms`);
    expect(reused).toBeLessThan(fresh);
  });
});
