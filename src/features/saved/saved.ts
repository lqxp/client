/**
 * Saved messages: a star is this device's own mark on a message, never
 * sent to the conversation. The "Saved" sheet lists every starred message of
 * every conversation, the newest first as the core lists them; a tap opens
 * the conversation at the message. The store is `store.ts`.
 */
import type { ContactKeyId, ConversationId, MessageId, MessageView as CoreMessage } from "@/qxp2/protocol";
import { pinSnippet, type Snippet } from "@/features/pin/pins";

export interface SavedEntry {
  id: MessageId;
  conversation: ConversationId;
  own: boolean;
  /** The sender's contact key in a group (the row names them); null for ours. */
  from: ContactKeyId | null;
  snippet: Snippet;
  sentAtMs: number;
}

/** One row of the list from a core message. */
export function entryOf(m: CoreMessage): SavedEntry {
  return {
    id: m.id,
    conversation: m.conversation,
    own: m.author === "me",
    from: m.author === "me" ? null : m.author.peer.contactKey,
    snippet: pinSnippet(m.content),
    sentAtMs: m.sentAtMs
  };
}

/** The conversation's name as the chat list has it ("" when it is not there). */
export function titleOf(entry: SavedEntry, titles: ReadonlyMap<string, string>): string {
  return titles.get(entry.conversation) ?? "";
}
