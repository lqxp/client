/** Who a call of the history was with, from what this device knows of the conversation. */
import { accentFor } from "@/features/chat/types";
import { conversations } from "@/qxp2/store/conversations";
import { session } from "@/qxp2/store/session";
import type { ConversationId } from "@/qxp2/protocol";
import { callMade, callMissed, callReceived } from "@/ui/icons/symbols";

export const CALL_ICONS = { missed: callMissed, incoming: callReceived, outgoing: callMade };

export interface Caller {
  /** Empty once the contact was removed. */
  name: string;
  src: string;
  accent: string;
  group: boolean;
  /** Has a chat to open. */
  known: boolean;
  /** One-to-one only, as from a chat's header: an active contact, not blocked. */
  callable: boolean;
  /** Their key changed or the check failed, until it is checked again: the warning sign, with these words. */
  alarm: "conversation.keyChanged" | "conversation.checkFailed" | null;
}

export function callerOf(conversation: ConversationId): Caller {
  const row = conversations.summaries.value.find((s) => s.id === conversation);
  const contact = session.state.snapshot.contacts.find((c) => c.conversation === conversation);
  return {
    name: row?.title ?? "",
    src: row?.avatarSrc ?? "",
    accent: row?.accent ?? accentFor(conversation),
    group: row?.kind === "group",
    known: row !== undefined,
    callable: contact?.state === "active" && !contact.blocked,
    alarm: contact?.checkFailed ? "conversation.checkFailed" : session.state.keyChanges.some((k) => k.conversation === conversation) ? "conversation.keyChanged" : null,
  };
}
