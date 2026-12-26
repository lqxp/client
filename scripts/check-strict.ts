/**
 * Fails on what strict compiler options cannot forbid by themselves:
 *   - the `any` type, written anywhere (type positions, found with the
 *     TypeScript parser, not a regular expression);
 *   - double casts `as unknown as T` (an unchecked conversion);
 *   - `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error`;
 *   - `v-html` (markup goes through `v-safe-html` and SafeHtml only);
 *   - `watch(() => [a, b], ...)`: the getter returns a new array on every
 *     run, so the callback fires whenever any object it reads is replaced,
 *     even with the same values (a refreshed contact closed an open
 *     confirmation). Watch `[() => a, () => b]`, compared value by value.
 * Scope: src/ and scripts/ (.ts, .mts, .vue script blocks), except the
 * generated WebAssembly bindings (src/qxp2/wasm).
 *
 * Usage: bun scripts/check-strict.ts
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SKIP = [path.join(ROOT, "src", "qxp2", "wasm")];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (SKIP.some((s) => full.startsWith(s))) continue;
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|mts|vue)$/.test(entry.name)) out.push(full);
  }
  return out;
}

interface Finding {
  file: string;
  line: number;
  rule: string;
}

/** Script blocks of an SFC, with their line offset. */
function scripts(file: string, text: string): { code: string; offset: number }[] {
  if (!file.endsWith(".vue")) return [{ code: text, offset: 0 }];
  const out: { code: string; offset: number }[] = [];
  for (const match of text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    const start = (match.index ?? 0) + match[0].indexOf(match[1] ?? "");
    out.push({ code: match[1] ?? "", offset: text.slice(0, start).split("\n").length - 1 });
  }
  return out;
}

const findings: Finding[] = [];
for (const file of [...walk(path.join(ROOT, "src")), ...walk(path.join(ROOT, "scripts"))]) {
  const text = fs.readFileSync(file, "utf8");
  const rel = path.relative(ROOT, file);
  const lineOf = (index: number) => text.slice(0, index).split("\n").length;
  if (file.endsWith(".vue")) {
    for (const m of text.matchAll(/\sv-html\s*=/g)) findings.push({ file: rel, line: lineOf(m.index ?? 0), rule: "v-html" });
  }
  for (const block of scripts(file, text)) {
    const source = ts.createSourceFile(rel, block.code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const at = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1 + block.offset;
    const visit = (node: ts.Node): void => {
      if (node.kind === ts.SyntaxKind.AnyKeyword) findings.push({ file: rel, line: at(node), rule: "any" });
      if (ts.isAsExpression(node) && ts.isAsExpression(node.expression) && node.expression.type.kind === ts.SyntaxKind.UnknownKeyword) {
        findings.push({ file: rel, line: at(node), rule: "as unknown as" });
      }
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "watch") {
        const first = node.arguments[0];
        let body = first && ts.isArrowFunction(first) ? first.body : undefined;
        while (body && (ts.isAsExpression(body) || ts.isParenthesizedExpression(body))) body = body.expression;
        if (body && ts.isArrayLiteralExpression(body)) findings.push({ file: rel, line: at(node), rule: "watch(() => [...])" });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    for (const m of block.code.matchAll(/@ts-(ignore|nocheck|expect-error)/g)) {
      findings.push({ file: rel, line: block.code.slice(0, m.index ?? 0).split("\n").length + block.offset, rule: `@ts-${m[1]}` });
    }
  }
}

// This file names the rules it enforces.
const real = findings.filter((f) => !(f.file === path.join("scripts", "check-strict.ts")));
for (const f of real) console.log(`${f.file}:${f.line}  ${f.rule}`);
console.log(real.length ? `\n${real.length} finding(s)` : "check-strict: no any, no double cast, no suppression, no v-html, no array getter in watch");
process.exit(real.length ? 1 : 0);
