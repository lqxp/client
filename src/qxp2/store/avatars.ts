/**
 * Avatars slice: ours and each contact's, as local `blob:` URLs of the WebP
 * the core holds (ours as sent, the contacts' from the media cache). A
 * contact's avatar is reloaded on its `profileChanged` event; every URL is
 * revoked when replaced or on logout.
 */

import { reactive, readonly } from "vue";
import { call } from "../client";
import type { ConversationId } from "../protocol";
import { session } from "./session";
import { shownAccount } from "./shown";

interface AvatarsState {
  own: string;
  contacts: Map<ConversationId, string>;
}

const state = reactive<AvatarsState>({ own: "", contacts: new Map() });

/** The core only lets well-formed WebP through, never a scriptable type. */
export function avatarUrl(bytes: Uint8Array | null): string {
  return bytes ? URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "image/webp" })) : "";
}

function revoke(url: string | undefined): void {
  if (url) URL.revokeObjectURL(url);
}

function setOwn(bytes: Uint8Array | null): void {
  revoke(state.own);
  state.own = avatarUrl(bytes);
}

async function loadOwn(): Promise<void> {
  setOwn(await call("profile.avatar", { account: shownAccount() }));
}

async function loadContact(id: ConversationId): Promise<void> {
  const bytes = await call("profile.contactAvatar", { account: shownAccount(), contact: id }).catch(() => null);
  revoke(state.contacts.get(id));
  if (bytes) state.contacts.set(id, avatarUrl(bytes));
  else state.contacts.delete(id);
}

let unsubscribe: (() => void) | null = null;

function reset(): void {
  unsubscribe?.();
  unsubscribe = null;
  revoke(state.own);
  state.own = "";
  for (const url of state.contacts.values()) revoke(url);
  state.contacts.clear();
}

export const avatars = {
  state: readonly(state),
  of: (id: ConversationId): string => state.contacts.get(id) ?? "",
  start: async () => {
    reset();
    unsubscribe = session.onEvents((events) => {
      for (const e of events) {
        if (e.type === "profileChanged") void loadContact(e.conversation);
        if (e.type === "conversationAdded") void loadContact(e.conversation);
      }
    });
    await Promise.all([loadOwn().catch(() => setOwn(null)), ...session.state.snapshot.contacts.map((c) => loadContact(c.conversation))]);
  },
  /** Our new avatar (WebP bytes) or `null` to remove it; resolves once the core kept it. */
  set: async (image: Uint8Array | null, account = shownAccount()) => {
    setOwn(await call("profile.setAvatar", { account, image }));
  },
  reset
};
