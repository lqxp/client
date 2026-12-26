/**
 * What a person has under way in each chat: the text typed, the message it
 * answers or edits, files and voice notes that were refused, a poll being
 * written, a moderator's delete to confirm. It is read and written by
 * conversation (or thread root), never through "the open one" after a wait,
 * so it follows its chat when another opens. Each account has its own (two
 * accounts may be in the same group): switching away and back finds it again.
 * Memory only. It goes at lock and logout, and when leaving an account that
 * has a lock, which closes it; work still held by a send that fails later is
 * then nobody's and goes with it.
 */
import { computed, reactive, shallowRef, type WritableComputedRef } from "vue";
import type { AccountId, ConversationId, GroupMemberView, VaultView, VoiceDraft } from "@/qxp2/protocol";

export interface Composing {
  kind: "reply" | "edit";
  messageId: string;
}

export interface PollDraft {
  question: string;
  options: string[];
  multi: boolean;
}

export interface PickedFile {
  file: File;
  kind: "image" | "file";
}

/** A voice note whose send failed. */
export interface UnsentNote<C extends string = ConversationId> {
  to: C;
  draft: VoiceDraft;
}

export interface ChatWork {
  draft: string;
  /** The message the text answers or edits. */
  composing: Composing | null;
  /** Members picked for the text's mentions, and "everyone". */
  picked: GroupMemberView[];
  everyone: boolean;
  /** Why the last action here failed. */
  error: string;
  /** The poll composer, while open. */
  poll: PollDraft | null;
  /** Files whose send failed or was refused, in the order picked. */
  unsent: PickedFile[];
  /** Files whose hidden details cannot be removed, waiting for the user to send them anyway. */
  unclean: File[];
  /** The message a moderator is asked to confirm deleting. */
  moderating: string | null;
}

export const emptyPoll = (): PollDraft => ({ question: "", options: ["", ""], multi: false });
const nothing = (): ChatWork => ({ draft: "", composing: null, picked: [], everyone: false, error: "", poll: null, unsent: [], unclean: [], moderating: null });

interface AccountWork {
  chats: Map<string, ChatWork>;
  notes: UnsentNote[];
}

const NONE: Readonly<ChatWork> = nothing();
const fresh = (): AccountWork => ({ chats: reactive(new Map<string, ChatWork>()), notes: [] });
const accounts = new Map<AccountId | null, AccountWork>();
const current = shallowRef<AccountWork>(fresh());
accounts.set(null, current.value);

/** Follows the account on screen (AppShell, on every snapshot). */
export function followAccount(now: Readonly<Pick<VaultView, "account" | "locked">> & { readonly accounts: readonly { readonly id: AccountId }[] }, loggedIn: boolean, left?: { account: AccountId | null; closes: boolean }): void {
  if (left?.closes && left.account !== now.account) accounts.delete(left.account);
  if (now.locked || !loggedIn) accounts.delete(now.account);
  for (const id of accounts.keys()) if (id !== null && id !== now.account && !now.accounts.some((a) => a.id === id)) accounts.delete(id);
  const next = accounts.get(now.account) ?? fresh();
  accounts.set(now.account, next);
  current.value = next;
}

/** A file of this account waits for the person: refused, or not yet said to send anyway. */
export const filesWaiting = (): boolean => [...current.value.chats.values()].some((work) => work.unsent.length > 0 || work.unclean.length > 0);

/** The voice notes that wait in the chats of this account. */
export const unsentNotes = (): UnsentNote[] => current.value.notes;

/**
 * To call before each step of a send that waited: it throws once another
 * account is on screen, since the worker would act for that one.
 */
export function sameAccount(): () => void {
  const asked = current.value;
  return () => {
    if (current.value !== asked) throw new Error("the account changed");
  };
}

/** The work of `chat`, to change it: hold it across a wait instead of asking again. */
export function workOf(chat: string): ChatWork {
  const works = current.value.chats;
  const known = works.get(chat);
  if (known) return known;
  const made: ChatWork = reactive(nothing());
  works.set(chat, made);
  return made;
}

/** Unsent text of `chat`, for the list. */
export const draftOf = (chat: string): string => current.value.chats.get(chat)?.draft ?? "";

/** One field of the work of the chat `chat` names now; writes go nowhere while it names none. */
export function workField<K extends keyof ChatWork>(chat: () => string | null, field: K): WritableComputedRef<ChatWork[K]> {
  return computed({
    get: () => {
      const id = chat();
      return ((id === null ? undefined : current.value.chats.get(id)) ?? NONE)[field];
    },
    set: (value) => {
      const id = chat();
      if (id !== null) workOf(id)[field] = value;
    }
  });
}

/** Forgets the work of every account. */
export function clearWork(): void {
  accounts.clear();
  current.value = fresh();
  accounts.set(null, current.value);
}
