import type { ContactView, ConversationId } from "../protocol";

/**
 * A contact key of a conversation changed: the peer's (it rotated) or ours
 * (asked on this device). The safety number is new and must be compared
 * again: the contact shows as not verified until it is, and the notice
 * stays until then or until put aside.
 */
export interface KeyChange {
  conversation: ConversationId;
  by: "peer" | "me";
  noticeHidden: boolean;
  /** `Infinity`, after every message, when the core did not note it (a state of an older version). */
  atMs: number;
}

/**
 * Records a key change once per conversation; the latest one wins and shows
 * its notice again, except that our own never takes the place of the
 * contact's, which stays until the contact is compared again.
 */
export function withKeyChange(changes: readonly KeyChange[], conversation: ConversationId, by: KeyChange["by"], atMs = Date.now()): KeyChange[] {
  if (by === "me" && changes.some((c) => c.conversation === conversation && c.by === "peer")) return [...changes];
  return [{ conversation, by, noticeHidden: false, atMs }, ...changes.filter((c) => c.conversation !== conversation)];
}

export function withNoticeHidden(changes: readonly KeyChange[], conversation: ConversationId): KeyChange[] {
  return changes.map((c) => (c.conversation === conversation ? { ...c, noticeHidden: true } : c));
}

export function withoutKeyChange(changes: readonly KeyChange[], conversation: ConversationId): KeyChange[] {
  return changes.filter((c) => c.conversation !== conversation);
}

/**
 * Follows the mark the core keeps with each contact, which survives a
 * reload and a lock: a marked contact gets its entry back, and the entry
 * goes once the core says the contact was compared again. What the page
 * already knows of a change stays. Our own key changes are not marked by
 * the core: they stay, unless the contact is marked too. The core itself
 * refuses to send until a changed key is confirmed (`contacts.confirmKey`).
 */
export function withCoreKeyChanges(changes: readonly KeyChange[], contacts: readonly ContactView[]): KeyChange[] {
  const marked = new Map(contacts.filter((c) => c.keyChanged).map((c) => [c.conversation, c.keyChangedMs ?? Infinity]));
  const kept = changes.filter((c) => (c.by === "peer") === marked.has(c.conversation));
  for (const change of kept) marked.delete(change.conversation);
  return [...kept, ...Array.from(marked, ([conversation, atMs]): KeyChange => ({ conversation, by: "peer", noticeHidden: false, atMs }))];
}
