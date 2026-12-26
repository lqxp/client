/**
 * Messages of one author that follow each other closely read as one block
 * (Gestalt proximity): each message learns its place in its run, and the
 * run is drawn as one surface held by its author's side of the page.
 */
import type { MessageView } from "./types";
import { dateFormat, relativeTimeFormat } from "@/utils/intl";

/** Two messages further apart than this start separate runs. */
export const RUN_GAP_MS = 3 * 60 * 1000;

export type RunPosition = "single" | "start" | "middle" | "end";

export interface MessageEntry {
  message: MessageView;
  run: RunPosition;
}

export interface MessageRun<E extends MessageEntry = MessageEntry> {
  /** Id of its first message. */
  key: string;
  entries: E[];
}

export interface MessageDay {
  /** Local calendar day, stable across re-renders. */
  key: string;
  /** Time of the day's first message. */
  firstMs: number;
  entries: MessageEntry[];
}

function joined(a: MessageView, b: MessageView): boolean {
  return a.author.id === b.author.id && b.sentAtMs - a.sentAtMs < RUN_GAP_MS;
}

/**
 * Splits `messages` (oldest first) into local days and places each message in
 * its run. A run also ends before each message of `cuts`: a line stands there.
 */
export function groupMessages(messages: readonly MessageView[], cuts: ReadonlySet<string> = new Set()): MessageDay[] {
  const days: MessageDay[] = [];
  for (const message of messages) {
    const key = new Date(message.sentAtMs).toDateString();
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      day = { key, firstMs: message.sentAtMs, entries: [] };
      days.push(day);
    }
    day.entries.push({ message, run: "single" });
  }
  for (const day of days) {
    day.entries.forEach((entry, i) => {
      const before = day.entries[i - 1];
      const after = day.entries[i + 1];
      const withBefore = before !== undefined && !cuts.has(entry.message.id) && joined(before.message, entry.message);
      const withAfter = after !== undefined && !cuts.has(after.message.id) && joined(entry.message, after.message);
      entry.run = withBefore ? (withAfter ? "middle" : "end") : withAfter ? "start" : "single";
    });
  }
  return days;
}

/** The entries of one day, run by run. */
export function runsOf<E extends MessageEntry>(entries: readonly E[]): MessageRun<E>[] {
  const runs: MessageRun<E>[] = [];
  for (const entry of entries) {
    if (entry.run === "single" || entry.run === "start") runs.push({ key: entry.message.id, entries: [entry] });
    else runs[runs.length - 1]?.entries.push(entry);
  }
  return runs;
}

/** "Today", "Yesterday", or the date, in `locale`. */
export function dayLabel(ms: number, nowMs: number, locale: string): string {
  const startOf = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  // Calendar days, not 24-hour spans: rounding absorbs a daylight-saving hour.
  const days = Math.round((startOf(ms) - startOf(nowMs)) / 86_400_000);
  try {
    if (days === 0 || days === -1) {
      const text = relativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
      return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
    }
    return dateFormat(locale, { dateStyle: "medium" }).format(new Date(ms));
  } catch {
    return new Date(ms).toDateString();
  }
}
