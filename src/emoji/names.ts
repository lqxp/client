/**
 * Emoji names and search keywords from CLDR (src/emoji/names/<lang>.json,
 * written by scripts/gen-emoji.ts), loaded on demand, one chunk per
 * language. Search also matches the English words, which many people type
 * whatever their language.
 */
import { RGI_EMOJI } from "./rgi";
import { isRgiEmoji } from "./text";

const LOADERS: Readonly<Record<string, () => Promise<{ default: Record<string, string> }>>> = {
  en: () => import("./names/en.json"),
  fr: () => import("./names/fr.json"),
  es: () => import("./names/es.json"),
  ru: () => import("./names/ru.json"),
  pl: () => import("./names/pl.json"),
};

export interface EmojiNames {
  /** The CLDR name of `emoji` in the loaded language, or the emoji itself. */
  name(emoji: string): string;
  /** Whether every word of `query` starts a word of the emoji's names or keywords. */
  matches(emoji: string, query: string): boolean;
}

function fold(text: string): string {
  return text.toLowerCase().replaceAll("œ", "oe").replaceAll("æ", "ae").normalize("NFD").replace(/\p{M}/gu, "");
}

const cache = new Map<string, Promise<EmojiNames>>();

export function loadEmojiNames(locale: string): Promise<EmojiNames> {
  const lang = locale in LOADERS ? locale : "en";
  let names = cache.get(lang);
  if (!names) {
    names = Promise.all([LOADERS[lang]?.(), lang === "en" ? undefined : LOADERS["en"]?.()]).then(([own, english]) => {
      const table = own?.default ?? {};
      const words = new Map<string, string[]>();
      for (const [emoji, entry] of Object.entries(table)) words.set(emoji, fold(`${entry} ${english?.default[emoji] ?? ""}`).split(/[\s:,.()]+/).filter(Boolean));
      return {
        name: (emoji) => table[emoji]?.split("\t")[0] ?? emoji,
        matches: (emoji, query) => {
          const own = words.get(emoji);
          const wanted = fold(query).split(/\s+/).filter(Boolean);
          return own !== undefined && wanted.length > 0 && wanted.every((w) => own.some((word) => word.startsWith(w)));
        },
      };
    });
    cache.set(lang, names);
  }
  return names;
}

export const SKIN_TONES = ["\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"] as const;
const TONE = /[\u{1F3FB}-\u{1F3FF}]/u;
const HANDSHAKE = "\u{1F91D}";

// Characters that take a tone, read from the data file rather than the
// runtime's Unicode tables, which may predate Unicode 18.
let toneBases: Set<string> | undefined;

function toned(emoji: string, tone: string, skip: string): string {
  toneBases ??= new Set(RGI_EMOJI.flatMap((e) => [...e].filter((_, i, all) => TONE.test(all[i + 1] ?? ""))));
  let out = "";
  let afterBase = false;
  for (const c of emoji) {
    // The tone takes the place of the variation selector.
    if (afterBase && c === "\uFE0F") continue;
    afterBase = toneBases.has(c) && c !== skip;
    out += afterBase ? c + tone : c;
  }
  return out;
}

/**
 * `emoji` in skin tone `tone`, when Unicode defines that sequence; otherwise
 * `emoji` unchanged. Every person in a sequence takes the same tone; the
 * handshake between two people keeps its default colour.
 */
export function withTone(emoji: string, tone: string): string {
  if (!tone) return emoji;
  const all = toned(emoji, tone, "");
  if (isRgiEmoji(all)) return all;
  const people = toned(emoji, tone, HANDSHAKE);
  return isRgiEmoji(people) ? people : emoji;
}
