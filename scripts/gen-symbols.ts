/**
 * Writes src/ui/icons/symbols.ts from icons/, QxChat's own signs: one path per
 * file, `<name>.svg`, `<name>-fill.svg` (selected) and, for the signs drawn at
 * 18 px or less, `-small` versions of both. icons/map.json names them as the
 * code does and says which turn around right to left. With --kotlin, writes the
 * app's QxIcons.kt too. With --check, fails when a written file differs.
 *
 * Usage: bun scripts/gen-symbols.ts [--check] [--kotlin <QxIcons.kt>]
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

interface IconMap {
  mirrored: string[];
  /** The signs of the web a screen shows filled: only their second drawing is in the bundle. */
  filled: string[];
  web: Record<string, string>;
  app: Record<string, string>;
}

/** The command letters and their numbers, absolute M L A Z only. */
function commands(d: string): [string, number[]][] {
  if (!/^M[MLAZ0-9 .-]*$/.test(d)) throw new Error("only M L A Z are allowed");
  return [...d.matchAll(/([MLAZ])([^MLAZ]*)/g)].map((m) => [m[1]!, (m[2]!.match(/-?(\d+\.?\d*|\.\d+)/g) ?? []).map(Number)]);
}

type Point = [number, number];

/** An SVG arc as points (the spec's endpoint to centre conversion). */
function arc([x1, y1]: Point, [rx0, ry0, turn, large, sweep, x2, y2]: number[]): Point[] {
  const a = (turn! * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const dx = (x1 - x2!) / 2, dy = (y1 - y2!) / 2;
  const x = cos * dx + sin * dy, y = cos * dy - sin * dx;
  const grow = Math.max(1, Math.hypot(x / rx0!, y / ry0!));
  const rx = rx0! * grow, ry = ry0! * grow;
  const under = (rx * y) ** 2 + (ry * x) ** 2;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 - under) / (under || 1));
  const cx = (k * rx * y) / ry, cy = (-k * ry * x) / rx;
  const from = Math.atan2((y - cy) / ry, (x - cx) / rx);
  let span = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - from;
  if (sweep && span < 0) span += 2 * Math.PI;
  if (!sweep && span > 0) span -= 2 * Math.PI;
  return Array.from({ length: 24 }, (_v, i) => {
    const t = from + (span * (i + 1)) / 24;
    const px = cx + rx * Math.cos(t), py = cy + ry * Math.sin(t);
    return [cos * px - sin * py + (x1 + x2!) / 2, sin * px + cos * py + (y1 + y2!) / 2];
  });
}

function rings(d: string): Point[][] {
  const all: Point[][] = [];
  for (const [command, n] of commands(d)) {
    if (command === "M") all.push([[n[0]!, n[1]!]]);
    const ring = all.at(-1)!;
    for (let i = command === "M" ? 2 : 0; command === "M" || command === "L" ? i < n.length : false; i += 2) ring.push([n[i]!, n[i + 1]!]);
    if (command === "A") for (let i = 0; i < n.length; i += 7) ring.push(...arc(ring.at(-1)!, n.slice(i, i + 7)));
  }
  return all;
}

const turns = (r: Point[]) => Math.sign(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * y, 0));
const area = (r: Point[]) => Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * y, 0));
const inside = ([x, y]: Point, r: Point[]) =>
  r.reduce((odd, [ax, ay], i) => {
    const [bx, by] = r[(i + 1) % r.length]!;
    return ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay) ? !odd : odd;
  }, false);
const within = (a: Point[], b: Point[]) => a.filter((p) => inside(p, b)).length > a.length / 2;

/** The path of one drawing, or the reason it is refused. */
export function pathOf(file: string, svg: string): string {
  const refuse = (why: string): never => {
    throw new Error(`${file}: ${why}`);
  };
  if (!svg.includes('viewBox="0 0 24 24"')) refuse("viewBox must be 0 0 24 24");
  const d = /<path d="([^"]+)"\/>/.exec(svg)?.[1];
  if (!d || (svg.match(/<(?!\/?svg\b)/g) ?? []).length !== 1) return refuse("expected exactly one path");
  if (d.length > 1800) refuse("path over 1.8 kB");
  let all: Point[][] = [];
  try {
    all = rings(d);
  } catch (error) {
    refuse((error as Error).message);
  }
  // The pen rounds to 0.01, and an arc may pass the edge by as much.
  if (all.flat().some(([x, y]) => Math.min(x, y) < 0.98 || Math.max(x, y) > 23.02)) refuse("outside 1 to 23");
  // Filled with the nonzero rule: a ring must turn against the one around it.
  for (const ring of all) {
    const around = all.filter((other) => other !== ring && area(other) > area(ring) && within(ring, other)).sort((a, b) => area(a) - area(b))[0];
    if (around && turns(around) === turns(ring)) refuse("a hole turns the same way as its outline");
  }
  return d;
}

/** Every drawing of the folder, checked, with the map and the hash of both. */
export function load(dir: string): { map: IconMap; signs: Map<string, string>; hash: string } {
  const map = JSON.parse(fs.readFileSync(path.join(dir, "map.json"), "utf8")) as IconMap;
  const signs = new Map<string, string>();
  const hash = createHash("sha256").update(fs.readFileSync(path.join(dir, "map.json")));
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".svg")).sort()) {
    const svg = fs.readFileSync(path.join(dir, file), "utf8");
    signs.set(file.slice(0, -4), pathOf(file, svg));
    hash.update(`${file}\n${svg}`);
  }
  for (const name of signs.keys()) {
    const fill = name.endsWith("-small") ? `${name.slice(0, -6)}-fill-small` : `${name}-fill`;
    if (!/-fill(-small)?$/.test(name) && !signs.has(fill)) throw new Error(`${fill}.svg is missing`);
  }
  for (const name of [...Object.values(map.web), ...Object.values(map.app)]) if (!signs.has(name)) throw new Error(`map.json names ${name}, which is not drawn`);
  return { map, signs, hash: hash.digest("hex").slice(0, 16) };
}

/** A name of the map is a sign, or its selected drawing alone (`box-fill`). */
const states = (name: string) => (name.endsWith("-fill") ? { base: name.slice(0, -5), rest: name, fill: name } : { base: name, rest: name, fill: `${name}-fill` });

function typescript({ map, signs, hash }: ReturnType<typeof load>): string {
  for (const name of map.filled) if (!map.web[name]) throw new Error(`map.json fills ${name}, which the web does not have`);
  const drawn = (rest: string, fill: string, both: boolean) => `outlined: "${signs.get(rest)}"${both ? `, filled: "${signs.get(fill)}"` : ""}`;
  // One export per symbol, so a build only carries the ones a screen imports.
  const entries = Object.entries(map.web).map(([name, sign]) => {
    const { base, rest, fill } = states(sign);
    const both = map.filled.includes(name);
    const small = signs.has(`${rest}-small`) ? `, small: { ${drawn(`${rest}-small`, `${fill}-small`, both)} }` : "";
    return `export const ${name}: SymbolPaths = { ${drawn(rest, fill, both)}${small}${map.mirrored.includes(base) ? ", mirrored: true" : ""} };`;
  });
  return [
    "// Generated by scripts/gen-symbols.ts from icons/. Do not edit.",
    `// icons ${hash}`,
    "",
    "/** Path data for viewBox \"0 0 24 24\"; filled is the selected state, for the signs that have one on screen (icons/map.json). */",
    "export interface SymbolPaths {",
    "  readonly outlined: string;",
    "  readonly filled?: string;",
    "  /** The heavier cut, for 18 px and less. */",
    "  readonly small?: { readonly outlined: string; readonly filled?: string };",
    "  /** Turns around right to left. */",
    "  readonly mirrored?: true;",
    "}",
    "",
    ...entries,
    "",
  ].join("\n");
}

function kotlin({ map, signs, hash }: ReturnType<typeof load>): string {
  return [
    `// icons ${hash}. Generated by client/scripts/gen-symbols.ts from client/icons/. Do not edit.`,
    "package com.getqxchat.ui.theme",
    "",
    "import androidx.compose.ui.graphics.Color",
    "import androidx.compose.ui.graphics.SolidColor",
    "import androidx.compose.ui.graphics.vector.ImageVector",
    "import androidx.compose.ui.graphics.vector.addPathNodes",
    "import androidx.compose.ui.unit.dp",
    "",
    "object QxIcons {",
    ...Object.entries(map.app).map(([name, sign]) => `    val ${name}: ImageVector by lazy { symbol("${sign}", "${signs.get(sign)}"${map.mirrored.includes(states(sign).base) ? ", mirror = true" : ""}) }`),
    "}",
    "",
    "private fun symbol(name: String, pathData: String, mirror: Boolean = false): ImageVector =",
    "    ImageVector.Builder(name, 24.dp, 24.dp, viewportWidth = 24f, viewportHeight = 24f, autoMirror = mirror)",
    "        .addPath(addPathNodes(pathData), fill = SolidColor(Color.Black))",
    "        .build()",
    "",
  ].join("\n");
}

if (import.meta.main) {
  const icons = load(path.join(ROOT, "icons"));
  const targets: [string, string][] = [[path.join(ROOT, "src", "ui", "icons", "symbols.ts"), typescript(icons)]];
  const at = process.argv.indexOf("--kotlin");
  if (at > 0) targets.push([path.resolve(process.argv[at + 1]!), kotlin(icons)]);
  for (const [target, text] of targets) {
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === text) continue;
    if (process.argv.includes("--check")) {
      console.error(`${path.relative(ROOT, target)} is out of date: run \`bun scripts/gen-symbols.ts\``);
      process.exit(1);
    }
    fs.writeFileSync(target, text);
    console.log(`wrote ${path.relative(ROOT, target)} (${text.length} bytes)`);
  }
}
