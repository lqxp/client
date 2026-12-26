/**
 * Runs Stylelint on every stylesheet and .vue style block and compares the
 * problems per file and rule with stylelint-baseline.json. The baseline holds
 * the screens has not rebuilt yet; anything above it fails, and so does a
 * count that dropped, so the baseline only ever shrinks (`--update` writes
 * the new counts).
 *
 * Usage: bun scripts/stylelint-ratchet.ts [--update]
 */
import fs from "node:fs";
import path from "node:path";
import stylelint from "stylelint";

type Counts = Record<string, Record<string, number>>;

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const BASELINE = path.join(ROOT, "stylelint-baseline.json");

const { results } = await stylelint.lint({ files: ["src/**/*.{css,vue}"], cwd: ROOT });

const counts: Counts = {};
const lines: string[] = [];
for (const r of results) {
  const file = path.relative(ROOT, r.source ?? "");
  for (const w of r.invalidOptionWarnings) throw new Error(`invalid Stylelint option: ${w.text}`);
  for (const w of r.warnings) {
    const perFile = (counts[file] ??= {});
    perFile[w.rule] = (perFile[w.rule] ?? 0) + 1;
    lines.push(`${file}:${w.line}:${w.column} ${w.text}`);
  }
}

if (process.argv.includes("--update")) {
  const sorted = Object.fromEntries(Object.keys(counts).sort().map((f) => [f, Object.fromEntries(Object.entries(counts[f] ?? {}).sort())]));
  fs.writeFileSync(BASELINE, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`stylelint-baseline.json: ${lines.length} problems in ${Object.keys(counts).length} files`);
  process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8")) as Counts;
const failures: string[] = [];
const keys = new Set([...Object.keys(counts), ...Object.keys(baseline)]);
for (const file of [...keys].sort()) {
  const rules = new Set([...Object.keys(counts[file] ?? {}), ...Object.keys(baseline[file] ?? {})]);
  for (const rule of [...rules].sort()) {
    const now = counts[file]?.[rule] ?? 0;
    const allowed = baseline[file]?.[rule] ?? 0;
    if (now > allowed) {
      failures.push(`${file}: ${rule} ${now} > ${allowed}`);
      for (const l of lines.filter((x) => x.startsWith(`${file}:`) && x.endsWith(`(${rule})`))) failures.push(`  ${l}`);
    } else if (now < allowed) {
      failures.push(`${file}: ${rule} dropped to ${now} from ${allowed}: run \`bun scripts/stylelint-ratchet.ts --update\``);
    }
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
const total = Object.values(baseline).reduce((n, rules) => n + Object.values(rules).reduce((a, b) => a + b, 0), 0);
console.log(`stylelint: no new problem (${total} left in the baseline of screens not rebuilt yet)`);
