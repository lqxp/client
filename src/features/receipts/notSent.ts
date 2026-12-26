/**
 * A send waits, it never fails. A message still sending after 60 s says
 * "Not sent yet" with its age, and its menu offers "Try now". The exception is
 * What waited too long for a new key to be confirmed says so for good.
 */
import type { MessageView } from "@/features/chat/types";
import { relativeTimeFormat } from "@/utils/intl";

export const NOT_SENT_MS = 60_000;

/** How long our message has been waiting, once past 60 s; `null` otherwise. */
export function notSentFor(message: MessageView, nowMs: number): number | null {
  if (!message.own || message.notSent || message.receipt?.tick !== "sending") return null;
  const age = nowMs - message.sentAtMs;
  return age >= NOT_SENT_MS ? age : null;
}

/** "2 min ago", in the reader's language. */
export function ageText(ageMs: number, locale: string): string {
  const minutes = Math.floor(ageMs / 60_000);
  const rtf = relativeTimeFormat(locale, { numeric: "always", style: "short" });
  return minutes < 60 ? rtf.format(-minutes, "minute") : rtf.format(-Math.floor(minutes / 60), "hour");
}

/** Only a file is kept whole on this device once refused for good. */
export const canSendAgain = (message: MessageView): boolean => (message.notSent === "message" || message.notSent === "maybeMessage") && message.body.kind === "attachment";
