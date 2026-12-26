/** How a call-history entry reads: missed, incoming or outgoing, and why it ended. */
import type { CallLogEntry } from "@/qxp2/protocol";
import { dayLabel } from "@/features/chat/runs";
import { dateFormat } from "@/utils/intl";

export type CallKind = "missed" | "incoming" | "outgoing";

export interface CallRow {
  kind: CallKind;
  video: boolean;
  /** "Missed voice call", "Outgoing video call"… */
  labelKey: string;
  /** Why a call nobody talked in ended; `null` when it was answered or simply missed. */
  outcomeKey: string | null;
  /** Talk time; `null` when never answered. */
  durationMs: number | null;
}

const OUTCOMES: Partial<Record<CallLogEntry["end"]["reason"], string>> = {
  declined: "callLog.outcome.declined",
  cancelled: "callLog.outcome.cancelled",
  noAnswer: "callLog.outcome.noAnswer",
  answeredElsewhere: "callLog.outcome.elsewhere",
  unreachable: "callLog.outcome.failed",
  connectionLost: "callLog.outcome.failed",
  refused: "callLog.outcome.failed"
};

export function describeCall(e: CallLogEntry): CallRow {
  const kind: CallKind = e.missed ? "missed" : e.direction;
  const video = e.media.video;
  return {
    kind,
    video,
    labelKey: `callLog.${kind}.${video ? "video" : "voice"}`,
    outcomeKey: e.answered || e.missed ? null : (OUTCOMES[e.end.reason] ?? null),
    durationMs: e.answered ? e.durationMs : null
  };
}

/** The entries still to show at `nowMs` (the core erases expired ones at its next maintenance). */
export function visible(list: readonly CallLogEntry[], nowMs: number): CallLogEntry[] {
  return list.filter((e) => e.expiresMs === undefined || e.expiresMs > nowMs);
}

export interface CallDay {
  key: string;
  /** Time of its newest call. */
  atMs: number;
  entries: CallLogEntry[];
}

/** The calls, newest first, by local day. */
export function byDay(list: readonly CallLogEntry[]): CallDay[] {
  const days: CallDay[] = [];
  for (const entry of list) {
    const key = new Date(entry.startedMs).toDateString();
    let day = days[days.length - 1];
    if (day?.key !== key) days.push((day = { key, atMs: entry.startedMs, entries: [] }));
    day.entries.push(entry);
  }
  return days;
}

/** "Today", "Yesterday", the weekday for a week, then the date (its year when it is another one). */
export function callDay(ms: number, nowMs: number, locale: string): string {
  const day = new Date(ms);
  const now = new Date(nowMs);
  const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()) / 86_400_000);
  if (ago === 0 || ago === 1) return dayLabel(ms, nowMs, locale);
  const text = dateFormat(locale, ago > 1 && ago < 7 ? { weekday: "long" } : { day: "numeric", month: "long", ...(day.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) }).format(ms);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** The call to show on the page: the chosen one; once it is deleted, the newest left with the same person. */
export function shownCall(list: readonly CallLogEntry[], chosen: Pick<CallLogEntry, "id" | "conversation"> | null, fallback: boolean): CallLogEntry | null {
  return (chosen && (list.find((e) => e.id === chosen.id) ?? list.find((e) => e.conversation === chosen.conversation))) ?? (fallback ? (list[0] ?? null) : null);
}
