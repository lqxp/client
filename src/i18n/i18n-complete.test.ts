// Every text exists in en, fr, es, ru and pl, with the CLDR plural forms of each language.
// Run: bun test src/i18n/i18n-complete.test.ts
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import en from "./en.json";
import fr from "./fr.json";
import es from "./es.json";
import ru from "./ru.json";
import pl from "./pl.json";
import { ALARM_KINDS, KEY_ALARMS } from "@/qxp2/protocol";
import { useI18n } from "@/composables/useI18n";
import { RGI_EMOJI_GROUPS } from "@/emoji/rgi";

const LOCALES: Record<string, unknown> = { en, fr, es, ru, pl };
const SRC = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
/** The code written for qxp.2 (older components keep their own keys). */
const SCOPE = ["shell", "ui", "qxp2", ...["chat", "profile", "calls", "rooms", "oauth", "bots", "devportal"].map((f) => path.join("features", f))];

function lookup(tree: unknown, key: string): unknown {
  let node = tree;
  for (const part of key.split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = Reflect.get(node, part);
  }
  return node;
}

const CLDR_CATEGORIES = ["zero", "one", "two", "few", "many", "other"];

function isPluralNode(node: unknown): node is Record<string, unknown> {
  return node !== null && typeof node === "object" && "other" in node && Object.keys(node).every((k) => CLDR_CATEGORIES.includes(k));
}

/** Dotted paths of every text; a plural object counts as one text. */
function leaves(node: unknown, prefix = "", out: string[] = []): string[] {
  if (typeof node === "string" || isPluralNode(node)) out.push(prefix);
  else if (node !== null && typeof node === "object") for (const [k, v] of Object.entries(node)) leaves(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

/** Problems with one text: empty, or plural forms that are not exactly the locale's CLDR categories. */
function textProblem(locale: string, node: unknown): string | null {
  if (typeof node === "string") return node.trim() === "" ? "empty" : null;
  if (!isPluralNode(node)) return "missing";
  const wanted = new Intl.PluralRules(locale).resolvedOptions().pluralCategories.slice().sort();
  const forms = Object.keys(node).sort();
  if (forms.join() !== wanted.join()) return `plural forms ${forms.join()} instead of ${wanted.join()}`;
  const empty = Object.entries(node).find(([, v]) => typeof v !== "string" || v.trim() === "");
  return empty ? `empty ${empty[0]} form` : null;
}

function files(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files(full, out);
    else if (/\.(ts|vue)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

function usedKeys(): string[] {
  const keys = new Set<string>();
  for (const dir of SCOPE) {
    for (const file of files(path.join(SRC, dir))) {
      const text = fs.readFileSync(file, "utf8");
      for (const m of text.matchAll(/\bt\(\s*["']([a-zA-Z0-9_.]+)["']/g)) if (m[1]) keys.add(m[1]);
      for (const m of text.matchAll(/["']((?:qxp2|shell|qr)\.[a-zA-Z0-9_.]+[a-zA-Z0-9_])["']/g)) if (m[1]) keys.add(m[1]);
    }
  }
  // Keys built from typed sets.
  for (const key of ["login", "loginSpace", "words", "password", "enterPassword"]) keys.add(`shell.onboarding.err.${key}`);
  for (const part of ["title", "length", "match", "words", "done", "todo"]) keys.add(`shell.onboarding.rules.${part}`);
  for (const mode of ["register", "login", "recover"]) keys.add(`shell.onboarding.submit.${mode}`);
  for (const state of ["free", "taken"]) keys.add(`shell.arrival.${state}`);
  for (const why of ["damaged", "newer", "storage"]) for (const part of ["", "Body"]) keys.add(`shell.unreadable.${why}${part}`);
  for (const theme of ["system", "light", "dark"]) keys.add(`shell.settings.theme.${theme}`);
  for (const problem of ["camera", "noCode"]) keys.add(`qr.problem.${problem}`);
  for (const state of ["offline", "connecting", "connected", "reconnecting"]) keys.add(`qxp2.feed.${state}`);
  for (const kind of [...ALARM_KINDS, "unknown"]) keys.add(`qxp2.alarm.kinds.${kind}`);
  for (const kind of KEY_ALARMS) for (const group of ["qxp2.alarm.named", "shell.keyCheck"]) keys.add(`${group}.${kind}`);
  for (const group of RGI_EMOJI_GROUPS) keys.add(`shell.reactions.groups.${group.id}`);
  for (const profile of ["standard", "maximum"]) for (const part of ["profiles", "profileHint"]) keys.add(`shell.privacy.${part}.${profile}`);
  for (const change of ["typing", "receipts", "timer", "download", "notify", "delay", "connections"]) keys.add(`shell.privacy.maximumChanges.${change}`);
  for (const timer of ["off", "min1", "min5", "hour1", "hour8", "day1", "week1", "week4"]) keys.add(`shell.privacy.timer.${timer}`);
  for (const mode of ["wifiOnly", "always", "never"]) keys.add(`shell.privacy.download.${mode}`);
  for (const mode of ["newMessageOnly", "off"]) keys.add(`shell.privacy.notify.${mode}`);
  for (const rate of ["kbps16", "kbps24"]) keys.add(`shell.privacy.bitrate.${rate}`);
  return [...keys].sort();
}

describe("translations", () => {
  const keys = usedKeys();
  const all = [...new Set(Object.values(LOCALES).flatMap((tree) => leaves(tree)))].sort();
  test("the scan finds the shell's texts", () => {
    expect(keys.length).toBeGreaterThan(100);
  });
  test("the language menu offers the five languages", () => {
    expect(useI18n().availableLocales.slice().sort()).toEqual(Object.keys(LOCALES).sort());
  });
  for (const [locale, tree] of Object.entries(LOCALES)) {
    test(`${locale}: every key used by the shell is a text`, () => {
      expect(keys.filter((key) => textProblem(locale, lookup(tree, key)) !== null)).toEqual([]);
    });
    test(`${locale}: every key of any locale exists, with this locale's plural forms`, () => {
      const problems = all.flatMap((key) => {
        const problem = textProblem(locale, lookup(tree, key));
        return problem ? [`${key}: ${problem}`] : [];
      });
      expect(problems).toEqual([]);
    });
  }
});

test("sign-up in French is written with curved apostrophes", () => {
  const { arrival, onboarding, recovery } = fr.shell;
  expect(JSON.stringify([arrival, onboarding, recovery]).match(/.{0,20}'.{0,20}/g)).toBeNull();
});

test("French says tu, never vous", () => {
  const vous = leaves(fr).map((key) => `${key}: ${JSON.stringify(lookup(fr, key))}`).filter((line) => /(?<![\p{L}])(vous|votre|vos|vôtres?)(?![\p{L}])/iu.test(line));
  expect(vous).toEqual([]);
});

test("no text is stored twice encoded", () => {
  const broken = Object.entries({ en, fr, es, ru, pl }).flatMap(([locale, texts]) => (JSON.stringify(texts).match(/.{0,20}(?:\u00e2\u0080|\u00c3|[\u0080-\u009f]).{0,20}/g) ?? []).map((text) => `${locale}: ${text}`));
  expect(broken).toEqual([]);
});
