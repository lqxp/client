/**
 * Two CSS gates.
 *
 * Unused selectors: every class in our stylesheets and .vue style blocks must
 * appear in some template, script or HTML file (classes are literals or
 * built from a literal prefix, as the strict typing rule asks). Failing
 * beats deleting silently the way PurgeCSS would.
 *
 * Size: the CSS and JS that `vite build` wrote to dist/assets are compared
 * with size-baseline.json (gzip -9). The delta is printed on every run; only
 * a big JS jump fails (see size-gate.ts; the CSS budget is lifted). `--update` records the current sizes
 * as the new baseline, to commit with the change that made them.
 *
 * Usage: bun scripts/check-css.ts [--update]   (after `bun run build`)
 */
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import { type Sizes, judge, measure } from "./size-gate";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
// src/design builds custom property names (`--m-${name}`), never classes.
const SKIP = [path.join(ROOT, "src", "qxp2", "wasm"), path.join(ROOT, "src", "styles", "tokens.css"), path.join(ROOT, "src", "design")];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (SKIP.some((s) => full.startsWith(s))) continue;
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(css|vue|ts|html)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

const files = [...walk(path.join(ROOT, "src")), path.join(ROOT, "index.html")];
const styles: { file: string; css: string }[] = [];
let markup = "";
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  if (file.endsWith(".css")) {
    styles.push({ file, css: text });
  } else if (file.endsWith(".vue")) {
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) styles.push({ file, css: m[1] ?? "" });
    markup += `${text.replace(/<style[^>]*>[\s\S]*?<\/style>/g, "")}\n`;
  } else {
    markup += `${text}\n`;
  }
}

const words = new Set(markup.match(/[A-Za-z_][\w-]*/g) ?? []);
// `avatar--${tone}`, "bubble--" + kind: classes built from a literal prefix.
const prefixes = [...markup.matchAll(/([A-Za-z_][\w-]*-)(?:\$\{|["'`]\s*\+)/g)].map((m) => m[1] ?? "");
// <Transition name="x"> applies x-enter-from, x-leave-active and so on.
const transitions = [
  ...[...markup.matchAll(/<Transition[^>]*\sname="([\w-]+)"/g)].map((m) => m[1] ?? ""),
  // <MotionTransition kind="x"> is <Transition name="motion-x">.
  ...[...markup.matchAll(/<MotionTransition[^>]*\skind="([\w-]+)"/g)].map((m) => `motion-${m[1] ?? ""}`),
];

const used = (cls: string) =>
  words.has(cls) ||
  prefixes.some((p) => cls.startsWith(p)) ||
  transitions.some((t) => new RegExp(`^${t}-(enter|leave|appear)(-from|-active|-to)?$`).test(cls));

const unused: string[] = [];
for (const { file, css } of styles) {
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === "atrule" && /keyframes$/.test((rule.parent as postcss.AtRule).name)) return;
    selectorParser((sel) => {
      sel.walkClasses((node) => {
        const cls = node.value;
        if (!used(cls)) unused.push(`${path.relative(ROOT, file)}: .${cls}`);
      });
    }).processSync(rule.selector);
  });
}

const failures = [...new Set(unused)];

// Selection controls exist once, in src/ui/m3 (Checkbox, Switch, RadioGroup, Slider, MenuSelect):
// a native checkbox, radio, range or select anywhere else would be unstyled or styled twice.
const NATIVE = /<select\b|<input\b[^>]*\btype=["'](?:checkbox|radio|range)["']/;
for (const file of files) {
  if (!file.endsWith(".vue") || file.includes(`${path.sep}ui${path.sep}m3${path.sep}`)) continue;
  const template = fs.readFileSync(file, "utf8").replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
  if (NATIVE.test(template)) failures.push(`${path.relative(ROOT, file)}: native checkbox, radio, range or select: use the src/ui/m3 component`);
}

const assets = path.join(ROOT, "dist", "assets");
if (!fs.existsSync(assets)) failures.push("dist/assets missing: run `bun run build` first");
else {
  const baselineFile = path.join(ROOT, "size-baseline.json");
  const baseline = JSON.parse(fs.readFileSync(baselineFile, "utf8")) as Sizes;
  const now = measure(assets);
  for (const kind of ["css", "js"] as const) {
    const { delta, fail } = judge(baseline[kind], now[kind]);
    const line = `${kind.toUpperCase()}: ${now[kind]} B gzip -9, ${delta >= 0 ? "+" : ""}${delta} B against the baseline of ${baseline[kind]} B`;
    // The CSS size budget is lifted: CSS is reported, only JS can fail.
    if (fail && kind === "js") failures.push(`${line}: more than 5 KB or 10 % in one change`);
    else if (delta > 0) console.warn(`warning: ${line}`);
    else console.log(line);
  }
  // A big jump is never recorded by --update: accepting one is a visible edit of the baseline.
  if (process.argv.includes("--update") && !failures.length) fs.writeFileSync(baselineFile, `${JSON.stringify(now, null, 2)}\n`);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`no unused selector in ${styles.length} stylesheets and style blocks`);
