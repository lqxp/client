/**
 * The conversations an event batch changes, for the page to read again:
 * each event names its own, a delivery status the one holding the message,
 * and an event that cannot say which (lost messages, a restored contact,
 * an alarm without a conversation) all of them. Calls, typing, file
 * progress, notifications and the channel change no conversation's
 * messages.
 */
import type { ConversationId, CoreEvent, MessageId } from "../protocol";

const QUIET = new Set<CoreEvent["type"]>(["channelUpdated", "attachment", "notification", "typingChanged", "callIncoming", "callState", "callPeer", "callMediaState", "callReaction", "callRelay", "devicesChanged"]);

export function reloadTargets(events: readonly CoreEvent[], owner: (message: MessageId) => ConversationId | undefined): Set<ConversationId> | "all" {
  const out = new Set<ConversationId>();
  for (const e of events) {
    if (QUIET.has(e.type)) continue;
    if (e.type === "messageStatus") {
      const holder = owner(e.message);
      if (holder) out.add(holder);
    } else if ("conversation" in e && e.conversation) out.add(e.conversation);
    else return "all";
  }
  return out;
}
