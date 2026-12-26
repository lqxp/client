import { computed, ref, shallowReactive } from "vue";
import { numberFormat, pluralRules } from "@/utils/intl";
import en from "@/i18n/en.json";

type DeepRecord = { [key: string]: string | DeepRecord };

/** Only English, the fallback, is in the start bundle; each other language is a chunk of its own. */
const loaders: Record<string, () => Promise<{ default: DeepRecord }>> = {
  en: () => Promise.resolve({ default: en }),
  fr: () => import("@/i18n/fr.json"),
  es: () => import("@/i18n/es.json"),
  ru: () => import("@/i18n/ru.json"),
  pl: () => import("@/i18n/pl.json")
};

/** The languages loaded so far; reactive, so a text shown in English turns when its language arrives. */
const locales = shallowReactive<Record<string, DeepRecord>>({ en });

/** Loads a language. A chunk that does not come leaves its texts in English. */
export async function loadLocale(locale: string): Promise<void> {
  const load = loaders[locale];
  if (!load || locales[locale]) return;
  try {
    locales[locale] = (await load()).default;
  } catch (error) {
    console.warn("language not loaded", locale, error);
  }
}

/** For what reads every language at once: the settings search. */
export const loadAllLocales = (): Promise<unknown> => Promise.all(Object.keys(loaders).map(loadLocale));

export const LOCALE_LABELS: Record<string, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  ru: "Русский",
  pl: "Polski"
};

function detectLocale(): string {
  const lang = String(navigator.language || "").toLowerCase().slice(0, 2);
  return lang in loaders ? lang : "en";
}

const STORAGE_KEY = "qxchat2:locale";

function chosenLocale(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in loaders) return saved;
  } catch {
    // Storage blocked (private mode or site data disabled): use the browser language.
  }
  return detectLocale();
}

function saveLocale(locale: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}

const currentLocale = ref<string>(chosenLocale());

/** The language to start in; awaited before the first screen. */
export const loadStartLocale = (): Promise<void> => loadLocale(currentLocale.value);

function getNode(obj: DeepRecord, path: string): string | DeepRecord | undefined {
  let current: string | DeepRecord | undefined = obj;
  for (const part of path.split(".")) {
    if (typeof current !== "object") return undefined;
    current = current[part];
  }
  return current;
}

/**
 * A text that depends on `count` is an object keyed by the CLDR plural
 * categories of its locale (Polish: one, few, many, other); "other" is required.
 */
function pluralForm(node: DeepRecord, locale: string, count: number): string | undefined {
  const form = node[pluralRules(locale).select(count)] ?? node["other"];
  return typeof form === "string" ? form : undefined;
}

function resolve(dict: DeepRecord, locale: string, key: string, count: number | undefined): string | undefined {
  const node = getNode(dict, key);
  if (typeof node === "string") return node;
  if (node === undefined || count === undefined) return undefined;
  return pluralForm(node, locale, count);
}

export function translateIn(locale: string, key: string, params?: Record<string, string>): string {
  const dict = locales[locale] ?? en;
  const count = params?.["count"] === undefined ? undefined : Number(params["count"]);
  let value = resolve(dict, locale, key, count) ?? resolve(en, "en", key, count) ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      const shown = k === "count" && count !== undefined && Number.isFinite(count) ? numberFormat(locale).format(count) : v;
      value = value.replaceAll(`{${k}}`, shown);
    }
  }
  return value;
}

function translate(key: string, params?: Record<string, string>): string {
  return translateIn(currentLocale.value, key, params);
}

export function useI18n() {
  const locale = computed({
    get: () => currentLocale.value,
    set: (v: string) => {
      if (v in loaders) {
        saveLocale(v);
        // The screen turns once the texts are there, not to English in between.
        void loadLocale(v).then(() => {
          currentLocale.value = v;
        });
      }
    }
  });

  const availableLocales = Object.keys(loaders);

  const t = (key: string, params?: Record<string, string>) => translate(key, params);

  return { t, locale, availableLocales };
}