/**
 * The account on screen, as every request that changes or reads something of
 * an account names it (`ArgsOf`): read it when the person presses, before the
 * first wait, and pass it on. The session keeps it with each snapshot.
 */
import type { AccountId, ConversationId } from "../protocol";

let shown: AccountId | null = null;

export function shownAccount(): AccountId | null {
  return shown;
}

export function showAccount(account: AccountId | null): void {
  shown = account;
}

let chat: ConversationId | null = null;

/** The chat whose pane is drawn, which every send names (`SENDS`): read it when the person presses, as the account. */
export function shownChat(): ConversationId | null {
  return chat;
}

/** Called once the pane of `id` is on the page (ChatLayout), never when it is only asked for. */
export function showChat(id: ConversationId | null): void {
  chat = id;
}
