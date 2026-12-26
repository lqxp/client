/**
 * Emoji data of the client, built on the developer's machine, never at run
 * time. Downloads and packed bundles live in the emoji cache outside the
 * repository (scripts/emoji-cache.ts); only text data is committed.
 *
 *   bun scripts/gen-emoji.ts rgi [--check]
 *     writes src/emoji/rgi.ts, the fully-qualified RGI emoji of
 *     scripts/data/emoji-test.txt (Unicode 18.0, the file the core's
 *     reaction allow-list is built from), by Unicode group in the file's
 *     order.
 *   bun scripts/gen-emoji.ts fetch [--update]
 *     fills <cache>/src with every file listed in scripts/data/noto-emoji.sha256
 *     and refuses any file whose SHA-256 differs. `--update` downloads the
 *     current upstream files instead and rewrites the list (review the diff).
 *   bun scripts/gen-emoji.ts pack
 *     writes the per-platform bundles under <cache>/out (layout below).
 *   bun scripts/gen-emoji.ts names
 *     writes src/emoji/names/<lang>.json from the CLDR annotations.
 *
 * Sources: Noto Emoji Animation (https://googlefonts.github.io/noto-emoji-animation/,
 * CC BY 4.0), index and files as served on the day of `--update`: Google
 * publishes no versioned URL or repository for them, so the SHA-256 list
 * is what pins them. CLDR annotations from unicode-org/cldr-json at the
 * commit of tag 49.0.0 (Unicode License v3).
 *
 * <cache>/out/web/noto-animated.bin: "QXE1", u32 LE header length, the
 * header (UTF-8 JSON `{ emoji: { "<emoji>": family }, families: [[offset,
 * length], ...] }`), then one raw-deflate stream per family (an emoji and
 * its skin tones), each the JSON object `{ "<emoji>": <Lottie animation> }`.
 * Offsets count from the end of the header. The web client imports it, so
 * it ships hashed inside the signed web release.
 *
 * <cache>/out/app/noto-animated-webp.zip: stored (uncompressed) entries
 * `<code points>.webp`, the fully-qualified RGI emoji as lower-case hex
 * joined by "_" (❤️ is 2764_fe0f.webp), animated WebP at 96 px, 10 fps,
 * for the Android and desktop apps, which have no Lottie player.
 *
 * Both are one file on purpose: asking the server for one animation when it
 * is displayed would tell it which emoji a person reads.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { zipSync } from "fflate";
import { emojiCacheDir } from "./emoji-cache";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const TEST_DATA = path.join(ROOT, "scripts", "data", "emoji-test.txt");
const TEST_DATA_SHA256 = "8f3735cda1f92a779d78af67cf86066bb1f07143dc22f2ac29394d9bc57ab21a";
const MANIFEST = path.join(ROOT, "scripts", "data", "noto-emoji.sha256");
const FULLY_QUALIFIED = 3963;
const RGI_TARGET = path.join(ROOT, "src", "emoji", "rgi.ts");
const NAMES_TARGET = path.join(ROOT, "src", "emoji", "names");
const NOTO_INDEX = "https://googlefonts.github.io/noto-emoji-animation/data/api.json";
const NOTO_FILE = "https://fonts.gstatic.com/s/e/notoemoji/latest";
const CLDR = "https://raw.githubusercontent.com/unicode-org/cldr-json/a4b67247b446fd51b475991017a2481911210c60/cldr-json";
const LANGS = ["en", "fr", "es", "ru", "pl"] as const;
const SKIN_TONE = /^1f3f[b-f]$/;
const TONE_CHAR = /[\u{1F3FB}-\u{1F3FF}]/u;

const GROUPS: Readonly<Record<string, string>> = {
  "Smileys & Emotion": "smileys",
  "People & Body": "people",
  "Animals & Nature": "animals",
  "Food & Drink": "food",
  "Travel & Places": "travel",
  Activities: "activities",
  Objects: "objects",
  Symbols: "symbols",
  Flags: "flags",
};

function rgiGroups(): { id: string; emoji: string[] }[] {
  const bytes = fs.readFileSync(TEST_DATA);
  const digest = sha256(bytes);
  if (digest !== TEST_DATA_SHA256) throw new Error(`emoji-test.txt has SHA-256 ${digest}, expected the core's ${TEST_DATA_SHA256}`);
  const groups: { id: string; emoji: string[] }[] = [];
  let current: { id: string; emoji: string[] } | null = null;
  for (const line of bytes.toString("utf8").split("\n")) {
    const group = /^# group: (.+)$/.exec(line);
    if (group) {
      const id = GROUPS[group[1] ?? ""];
      current = id ? { id, emoji: [] } : null;
      if (current) groups.push(current);
      continue;
    }
    const [fields] = line.split("#");
    const [points, status] = (fields ?? "").split(";");
    if (status?.trim() !== "fully-qualified" || !points) continue;
    if (!current) throw new Error(`fully-qualified emoji outside a known group: ${line}`);
    current.emoji.push(String.fromCodePoint(...points.trim().split(/\s+/).map((p) => parseInt(p, 16))));
  }
  const count = new Set(groups.flatMap((g) => g.emoji)).size;
  if (count !== FULLY_QUALIFIED) throw new Error(`${count} fully-qualified emoji, ${FULLY_QUALIFIED} expected`);
  return groups;
}

export function rgiEmoji(): string[] {
  return rgiGroups().flatMap((g) => g.emoji);
}

function rgiModule(): string {
  const groups = rgiGroups();
  return [
    "// Generated by scripts/gen-emoji.ts from scripts/data/emoji-test.txt (Unicode 18.0). Do not edit.",
    `export const RGI_COUNT = ${groups.reduce((n, g) => n + g.emoji.length, 0)};`,
    "/** Every fully-qualified RGI emoji by Unicode group, in the file's order, separated by spaces. */",
    "export const RGI_EMOJI_GROUPS = [",
    ...groups.map((g) => `  { id: ${JSON.stringify(g.id)}, emoji: ${JSON.stringify(g.emoji.join(" "))} },`),
    "] as const;",
    "/** Every fully-qualified RGI emoji. */",
    "export const RGI_EMOJI: readonly string[] = RGI_EMOJI_GROUPS.flatMap((g) => g.emoji.split(\" \"));",
    "",
  ].join("\n");
}

function sha256(bytes: Uint8Array): string {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

/** The upstream URL of a cache path. */
function sourceUrl(file: string): string {
  if (file === "noto/api.json") return NOTO_INDEX;
  const noto = /^noto\/(lottie|webp)\/([0-9a-f_]+)\.(json|webp)$/.exec(file);
  if (noto) return `${NOTO_FILE}/${noto[2]}/${noto[1] === "lottie" ? "lottie.json" : "512.webp"}`;
  const cldr = /^cldr\/(annotations|annotationsDerived)\/(\w+)\.json$/.exec(file);
  if (cldr) return `${CLDR}/${cldr[1] === "annotations" ? "cldr-annotations-full" : "cldr-annotations-derived-full"}/${cldr[1]}/${cldr[2]}/annotations.json`;
  throw new Error(`no source for ${file}`);
}

async function download(url: string): Promise<Buffer | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { "user-agent": "qxchat-build" }, signal: AbortSignal.timeout(60_000) });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 3) throw new Error(`${url}: ${String(error)}`);
    }
  }
}

async function inBatches<T>(items: readonly T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(run));
}

function readManifest(): Map<string, string> {
  const entries = new Map<string, string>();
  for (const line of fs.readFileSync(MANIFEST, "utf8").split("\n")) {
    const match = /^([0-9a-f]{64}) {2}(\S+)$/.exec(line);
    if (match?.[1] && match[2]) entries.set(match[2], match[1]);
    else if (line.trim()) throw new Error(`bad manifest line: ${line}`);
  }
  return entries;
}

/** Fills the cache from the pinned list, downloading only what is missing or wrong. */
async function fetchPinned(src: string): Promise<void> {
  const pinned = [...readManifest()];
  let downloaded = 0;
  await inBatches(pinned, 8, async ([file, digest]) => {
    const target = path.join(src, file);
    if (fs.existsSync(target) && sha256(fs.readFileSync(target)) === digest) return;
    const bytes = await download(sourceUrl(file));
    if (!bytes) throw new Error(`${file}: upstream no longer serves it (404); run fetch --update and review`);
    const got = sha256(bytes);
    if (got !== digest) throw new Error(`${file}: SHA-256 ${got}, pinned ${digest}; upstream changed it, run fetch --update and review`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    downloaded++;
  });
  console.log(`${pinned.length} files verified in ${src} (${downloaded} downloaded)`);
}

/** Downloads the current upstream set and rewrites the pinned list. */
async function fetchUpdate(src: string): Promise<void> {
  const index = await download(NOTO_INDEX);
  if (!index) throw new Error("Noto index not found");
  const parsed: unknown = JSON.parse(index.toString("utf8"));
  const icons: unknown = parsed !== null && typeof parsed === "object" ? Reflect.get(parsed, "icons") : null;
  if (!Array.isArray(icons)) throw new Error("Noto index has no icons");
  const codes = icons.map((icon: unknown) => {
    const code: unknown = icon !== null && typeof icon === "object" ? Reflect.get(icon, "codepoint") : null;
    if (typeof code !== "string" || !/^[0-9a-f_]+$/.test(code)) throw new Error(`bad codepoint in the Noto index: ${String(code)}`);
    return code;
  });
  const files = [
    ...codes.flatMap((code) => [`noto/lottie/${code}.json`, `noto/webp/${code}.webp`]),
    ...LANGS.flatMap((lang) => [`cldr/annotations/${lang}.json`, `cldr/annotationsDerived/${lang}.json`]),
  ];
  const lines = [`${sha256(index)}  noto/api.json`];
  const missing: string[] = [];
  fs.mkdirSync(path.join(src, "noto"), { recursive: true });
  fs.writeFileSync(path.join(src, "noto/api.json"), index);
  await inBatches(files, 8, async (file) => {
    const bytes = await download(sourceUrl(file));
    if (!bytes) return void missing.push(file);
    fs.mkdirSync(path.dirname(path.join(src, file)), { recursive: true });
    fs.writeFileSync(path.join(src, file), bytes);
    lines.push(`${sha256(bytes)}  ${file}`);
  });
  lines.sort((a, b) => (a.slice(66) < b.slice(66) ? -1 : 1));
  fs.writeFileSync(MANIFEST, `${lines.join("\n")}\n`);
  console.log(`${lines.length} files pinned in ${path.relative(ROOT, MANIFEST)}; not served: ${missing.sort().join(", ") || "none"}`);
}

/** Lottie expressions are JavaScript; the light player ignores them, so such files would play wrong. */
function hasExpression(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(hasExpression);
  if (node === null || typeof node !== "object") return false;
  return Object.entries(node).some(([key, value]) => (key === "x" && typeof value === "string") || hasExpression(value));
}

/** The RGI emoji a Noto file name stands for: its code points, with or without the variation selector. */
function emojiOfCode(code: string, rgi: ReadonlySet<string>): string | null {
  const points = code.split("_").map((p) => parseInt(p, 16));
  const exact = String.fromCodePoint(...points);
  if (rgi.has(exact)) return exact;
  const [first, ...rest] = points;
  if (first === undefined) return null;
  const qualified = String.fromCodePoint(first, 0xfe0f, ...rest);
  return rgi.has(qualified) ? qualified : null;
}

function codesIn(dir: string, extension: string): string[] {
  return fs.readdirSync(dir).filter((f) => f.endsWith(extension)).map((f) => f.slice(0, -extension.length)).sort();
}

function writeOut(file: string, bytes: Uint8Array, what: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  console.log(`wrote ${file}: ${what}, ${bytes.length} bytes, SHA-256 ${sha256(bytes)}`);
}

function packWeb(src: string, out: string, rgi: ReadonlySet<string>): void {
  const dir = path.join(src, "noto", "lottie");
  const families = new Map<string, Record<string, unknown>>();
  const skipped: string[] = [];
  const familyOf: Record<string, number> = {};
  for (const code of codesIn(dir, ".json")) {
    const emoji = emojiOfCode(code, rgi);
    const animation: unknown = JSON.parse(fs.readFileSync(path.join(dir, `${code}.json`), "utf8"));
    if (!emoji || hasExpression(animation)) {
      skipped.push(`${code} (${emoji ? "expression" : "not RGI"})`);
      continue;
    }
    const key = code.split("_").filter((p) => !SKIN_TONE.test(p)).join("_");
    const family = families.get(key) ?? {};
    family[emoji] = animation;
    families.set(key, family);
  }
  const streams: Buffer[] = [];
  const ranges: [number, number][] = [];
  let offset = 0;
  for (const family of families.values()) {
    const stream = zlib.deflateRawSync(Buffer.from(JSON.stringify(family)), { level: 9 });
    for (const emoji of Object.keys(family)) familyOf[emoji] = ranges.length;
    ranges.push([offset, stream.length]);
    streams.push(stream);
    offset += stream.length;
  }
  const header = Buffer.from(JSON.stringify({ emoji: familyOf, families: ranges }));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(header.length);
  writeOut(path.join(out, "web", "noto-animated.bin"), Buffer.concat([Buffer.from("QXE1"), length, header, ...streams]), `${Object.keys(familyOf).length} Lottie animations in ${families.size} families`);
  console.log(`web: skipped ${skipped.length}: ${skipped.join(", ")}`);
}

/**
 * One Noto animated WebP (512 px, about 33 fps) as 96 px at a third of the
 * frame rate: the frames composed whole, every three merged into the first
 * of them with their delays added (so long holds stay), re-encoded with alpha. ImageMagick,
 * not FFmpeg: FFmpeg 8 and 9's libwebp_anim drop the alpha of the first frame
 * and of frames it encodes as differences (black and white boxes around the
 * emoji).
 */
/** 10 fps: the ~20 MB the apps may grow by (15 fps came to 29.7 MB). */
const FRAMES_MERGED = 3;

async function shrinkWebp(source: string, target: string, work: string): Promise<void> {
  const run = promisify(execFile);
  // Delays in milliseconds (WebP stores them so).
  const delays = (await run("magick", ["identify", "-format", "%T\n", source])).stdout.trim().split("\n").map(Number);
  const frames = path.join(work, path.basename(target, ".webp"));
  fs.mkdirSync(frames);
  try {
    await run("magick", [source, "-coalesce", "-filter", "Lanczos", "-resize", "96x96", path.join(frames, "%04d.png")]);
    const args: string[] = ["-loop", "0"];
    for (let i = 0; i < delays.length; i += FRAMES_MERGED) {
      const ms = delays.slice(i, i + FRAMES_MERGED).reduce((a, b) => a + b, 0);
      args.push("-delay", `${Math.max(ms, 20)}x1000`, path.join(frames, `${String(i).padStart(4, "0")}.png`));
    }
    await run("magick", [...args, "-quality", "50", "-define", "webp:method=6", "-define", "webp:alpha-quality=50", "-define", "webp:alpha-filter=best", target]);
  } finally {
    fs.rmSync(frames, { recursive: true, force: true });
  }
}

/** Needs ImageMagick 7 with WebP. */
async function packApp(src: string, out: string, rgi: ReadonlySet<string>): Promise<void> {
  const dir = path.join(src, "noto", "webp");
  fs.mkdirSync(out, { recursive: true });
  const work = fs.mkdtempSync(path.join(out, "work-"));
  const entries: Record<string, Uint8Array> = {};
  const skipped: string[] = [];
  try {
    const codes = codesIn(dir, ".webp");
    await inBatches(codes, Math.max(1, Math.min(4, os.availableParallelism() - 1)), async (code) => {
      const emoji = emojiOfCode(code, rgi);
      if (!emoji) return void skipped.push(code);
      const name = [...emoji].map((c) => c.codePointAt(0)?.toString(16)).join("_");
      const target = path.join(work, `${name}.webp`);
      await shrinkWebp(path.join(dir, `${code}.webp`), target, work);
      entries[`${name}.webp`] = new Uint8Array(fs.readFileSync(target));
    });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1)));
  // Fixed time stamps so the same inputs give the same bytes.
  const zip = zipSync(sorted, { level: 0, mtime: new Date("2000-01-01T00:00:00Z") });
  writeOut(path.join(out, "app", "noto-animated-webp.zip"), zip, `${Object.keys(sorted).length} animated WebP`);
  console.log(`app: skipped ${skipped.length} (not RGI): ${skipped.join(", ")}`);
}

/** CLDR keys drop the emoji variation selector; RGI keeps it. */
function cldrEntry(table: Readonly<Record<string, unknown>>, emoji: string): { name: string; keywords: string[] } | null {
  const entry: unknown = table[emoji] ?? table[emoji.replaceAll("️", "")];
  if (entry === null || typeof entry !== "object") return null;
  const tts: unknown = Reflect.get(entry, "tts");
  const keywords: unknown = Reflect.get(entry, "default");
  const name = Array.isArray(tts) && typeof tts[0] === "string" ? tts[0] : null;
  if (!name) return null;
  return { name, keywords: Array.isArray(keywords) ? keywords.filter((k): k is string => typeof k === "string") : [] };
}

function cldrTable(src: string, kind: "annotations" | "annotationsDerived", lang: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(fs.readFileSync(path.join(src, "cldr", kind, `${lang}.json`), "utf8"));
  const outer: unknown = parsed !== null && typeof parsed === "object" ? Reflect.get(parsed, kind) : null;
  const table: unknown = outer !== null && typeof outer === "object" ? Reflect.get(outer, "annotations") : null;
  if (table === null || typeof table !== "object") throw new Error(`CLDR ${kind}/${lang}: no annotations`);
  return { ...table };
}

/**
 * One file per language: `{ "<emoji>": "<name>\t<keywords>" }` for every
 * RGI emoji without a skin tone, plus the five tone modifiers (their names
 * label the picker's tone buttons). Keywords the name already holds are left out.
 */
function writeNames(src: string): void {
  const base = rgiEmoji().filter((e) => !TONE_CHAR.test(e));
  const tones = ["\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"];
  fs.mkdirSync(NAMES_TARGET, { recursive: true });
  const english = { ...cldrTable(src, "annotationsDerived", "en"), ...cldrTable(src, "annotations", "en") };
  for (const lang of LANGS) {
    const table = { ...cldrTable(src, "annotationsDerived", lang), ...cldrTable(src, "annotations", lang) };
    const names: Record<string, string> = {};
    const missing: string[] = [];
    for (const emoji of [...base, ...tones]) {
      const entry = cldrEntry(table, emoji) ?? cldrEntry(english, emoji);
      if (!entry) {
        missing.push(emoji);
        continue;
      }
      const name = entry.name.toLowerCase();
      const keywords = [...new Set(entry.keywords.map((k) => k.toLowerCase()))].filter((k) => !name.includes(k));
      names[emoji] = keywords.length ? `${entry.name}\t${keywords.join(" ")}` : entry.name;
    }
    const json = `${JSON.stringify(names)}\n`;
    fs.writeFileSync(path.join(NAMES_TARGET, `${lang}.json`), json);
    console.log(`wrote src/emoji/names/${lang}.json: ${Object.keys(names).length} names, ${Buffer.byteLength(json)} bytes; no CLDR name: ${missing.join(" ") || "none"}`);
  }
}

const [mode, flag] = process.argv.slice(2);
if (mode === "rgi") {
  const ts = rgiModule();
  if (flag === "--check") {
    if (fs.readFileSync(RGI_TARGET, "utf8") !== ts) {
      console.error("src/emoji/rgi.ts is stale: run `bun scripts/gen-emoji.ts rgi`");
      process.exit(1);
    }
  } else {
    fs.writeFileSync(RGI_TARGET, ts);
    console.log(`wrote ${path.relative(ROOT, RGI_TARGET)} (${ts.length} bytes)`);
  }
} else if (mode === "fetch") {
  const src = path.join(emojiCacheDir(ROOT), "src");
  await (flag === "--update" ? fetchUpdate(src) : fetchPinned(src));
} else if (mode === "pack") {
  const cache = emojiCacheDir(ROOT);
  const rgi = new Set(rgiEmoji());
  // `pack app` leaves the web bundle as it is.
  if (flag !== "app") packWeb(path.join(cache, "src"), path.join(cache, "out"), rgi);
  await packApp(path.join(cache, "src"), path.join(cache, "out"), rgi);
} else if (mode === "names") {
  writeNames(path.join(emojiCacheDir(ROOT), "src"));
} else {
  console.error("usage: bun scripts/gen-emoji.ts rgi [--check] | fetch [--update] | pack [app] | names");
  process.exit(2);
}
