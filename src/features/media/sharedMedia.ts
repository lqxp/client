/**
 * Shared media of the open conversation: which conversation's sheet
 * is open, the pages the core lists from this device's messages, and the
 * way back to a message in the chat. A link is text here: nothing loads it.
 */
import { ref } from "vue";
import { call } from "@/qxp2/client";
import { conversationId } from "@/qxp2/decode";
import { attachments } from "@/qxp2/store/attachments";
import { conversations } from "@/qxp2/store/conversations";
import { shownAccount } from "@/qxp2/store/shown";
import type { ConversationId, MessageId, SharedMediaKind, SharedMediaPage } from "@/qxp2/protocol";
import { jumpRequest } from "@/features/chat/jumpRequest";

export const SHARED_MEDIA_KINDS: readonly SharedMediaKind[] = ["media", "files", "links", "voice"];
const PAGE = 30;

/** The conversation whose shared media sheet is open. */
export const sharedMediaOpen = ref<ConversationId | null>(null);

export function openSharedMedia(conversation: string): void {
  sharedMediaOpen.value = conversationId(conversation);
}

/** One page; the files in it get their state (and previews) the way the chat's do. */
export async function sharedMediaPage(conversation: ConversationId, kind: SharedMediaKind, before: MessageId | null, account = shownAccount()): Promise<SharedMediaPage> {
  const page = await call("media.shared", { account, conversation, kind, before, limit: PAGE });
  if (kind !== "links") attachments.track(page.items.map((item) => item.message.id), false, account);
  return page;
}

/** Closes the sheet and shows the message in the chat, reading older pages until it is there. */
export async function showInChat(id: string): Promise<void> {
  // at most 50 pages back (10 000 messages); a jump by position in the store if chats outgrow it.
  for (let page = 0; page < 50 && !conversations.activeMessages.value.some((m) => m.id === id) && conversations.activeHasOlder.value; page += 1) {
    if (!(await conversations.loadOlder())) break;
  }
  sharedMediaOpen.value = null;
  jumpRequest.value = { id };
}
