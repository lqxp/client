/**
 * Pure helpers of the short invite codes and account backups
 * views: countdown and day formatting. No state, no I/O.
 */
import { dateFormat } from "@/utils/intl";


/** Whole seconds left until `expiresAtMs` (0 once expired). */
export function secondsLeft(expiresAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));
}

/** `m:ss` of a number of seconds (a code lives at most 11 minutes). */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const DAY_MS = 86_400_000;

/** A day number of the core (days since 1970-01-01, UTC) as a local date text. */
export function formatDay(day: number, locale: string): string {
  return dateFormat(locale, { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }).format(new Date(day * DAY_MS));
}
