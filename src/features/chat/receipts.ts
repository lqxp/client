/**
 * Ticks under our own messages: sending (clock), sent, delivered, read. The
 * core's state decides (`qxp2/store/views.ts` sets `receipt`); a view without
 * one falls back on the delivery status. There is no "failed" tick:
 * a send waits and is retried, see `features/receipts/notSent.ts`. In a group,
 * "Seen by N" opens the list of who read it.
 */
import type { MessageView, Receipt } from "./types";

/** null for incoming messages. */
export function receiptOf(message: MessageView): Receipt | null {
  if (!message.own) return null;
  if (message.receipt) return message.receipt;
  return { tick: message.status === "queued" ? "sending" : "sent", seenBy: null };
}
