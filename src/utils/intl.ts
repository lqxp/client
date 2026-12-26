/**
 * Intl formatters, one instance per locale and option set. Building one
 * costs far more than formatting with it, and lists format every row on
 * each render.
 */

/** Distinct locale and option sets stay few; the bound only stops a leak. */
const MAX_PER_KIND = 64;

function cached<T>(cache: Map<string, T>, locale: string | undefined, options: object | undefined, make: () => T): T {
  const key = `${locale ?? ""}|${options ? JSON.stringify(options) : ""}`;
  let found = cache.get(key);
  if (found === undefined) {
    if (cache.size >= MAX_PER_KIND) cache.clear();
    found = make();
    cache.set(key, found);
  }
  return found;
}

const dates = new Map<string, Intl.DateTimeFormat>();
const numbers = new Map<string, Intl.NumberFormat>();
const relatives = new Map<string, Intl.RelativeTimeFormat>();
const plurals = new Map<string, Intl.PluralRules>();

export const dateFormat = (locale?: string, options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
  cached(dates, locale, options, () => new Intl.DateTimeFormat(locale, options));

export const numberFormat = (locale?: string, options?: Intl.NumberFormatOptions): Intl.NumberFormat =>
  cached(numbers, locale, options, () => new Intl.NumberFormat(locale, options));

export const relativeTimeFormat = (locale?: string, options?: Intl.RelativeTimeFormatOptions): Intl.RelativeTimeFormat =>
  cached(relatives, locale, options, () => new Intl.RelativeTimeFormat(locale, options));

export const pluralRules = (locale?: string): Intl.PluralRules => cached(plurals, locale, undefined, () => new Intl.PluralRules(locale));
