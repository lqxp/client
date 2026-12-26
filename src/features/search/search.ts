/** Message search of the page: the core's local search, paged. */
import { call } from "@/qxp2/client";
import { conversationId } from "@/qxp2/decode";
import type { ContactKeyId, ConversationId, MessageId, MessageView as CoreMessage, SharedMediaItem } from "@/qxp2/protocol";
import { shownAccount } from "@/qxp2/store/shown";
import { hasMore, jumpQuiet, jumpTarget, SEARCH_AT_ONCE } from "./paging";

export interface SearchHit {
  id: MessageId;
  conversation: ConversationId;
  own: boolean;
  /** The sender's contact key in a group (the list names them); null for ours. */
  from: ContactKeyId | null;
  text: string;
  sentAtMs: number;
  /** The photo, file, links or voice message found, when a kind was asked for. */
  item?: SharedMediaItem;
}

/** A hit of the list from a core message (only texts are indexed; anything else shows empty). */
export function hitOf(m: CoreMessage): SearchHit {
  return {
    id: m.id,
    conversation: m.conversation,
    own: m.author === "me",
    from: m.author === "me" ? null : m.author.peer.contactKey,
    text: m.content.type === "text" ? m.content.body : "",
    sentAtMs: m.sentAtMs
  };
}

/** One page of hits, newest first; `offset` is how many are already shown. `conversation` limits it to one. */
export async function searchPage(text: string, conversation: string | null, offset: number, account = shownAccount()): Promise<{ hits: SearchHit[]; more: boolean }> {
  const { messages } = await call("search.messages", {
    account,
    text,
    conversation: conversation === null ? null : conversationId(conversation),
    limit: SEARCH_AT_ONCE,
    offset
  });
  return { hits: messages.map(hitOf), more: hasMore(offset + messages.length, messages.length) };
}

const MAX_PAGES = 40;

/**
 * Makes sure the open conversation holds `message` (older pages are read until it does; the core keeps the
 * hit within the stored messages), then asks the list to scroll to it. `quiet`: the focus stays where it is.
 */
export async function revealMessage(message: MessageId, quiet = false): Promise<void> {
  const { conversations } = await import("@/qxp2/store/conversations");
  for (let n = 0; n < MAX_PAGES && !conversations.activeMessages.value.some((m) => m.id === message); n++) {
    if (!(await conversations.loadOlder())) break;
  }
  jumpQuiet.value = quiet;
  jumpTarget.value = message;
}
