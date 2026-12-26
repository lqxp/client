/** The pinned messages of the open conversation, read from the core (`pinnedMessages`), and pin / unpin. */
import { reactive } from "vue";
import { call, errorCode } from "@/qxp2/client";
import { conversationId, messageId } from "@/qxp2/decode";
import { session } from "@/qxp2/store/session";
import { shownAccount } from "@/qxp2/store/shown";
import type { AccountId, MessageView } from "@/qxp2/protocol";

const state = reactive<{ conversation: string | null; list: MessageView[]; full: boolean }>({ conversation: null, list: [], full: false });
let wired = false;

async function load(conversation: string | null, account = shownAccount()): Promise<void> {
  // The pins of another chat are never shown in this one, however long its own take to be read.
  if (conversation !== state.conversation) state.list = [];
  state.conversation = conversation;
  if (!conversation) {
    state.list = [];
    return;
  }
  try {
    const list = await call("pins.list", { account, conversation: conversationId(conversation) });
    if (state.conversation === conversation) state.list = list;
  } catch (err) {
    // A conversation not on this device: no bar.
    if (state.conversation === conversation) state.list = [];
    console.warn("pins not read", errorCode(err));
  }
}

/** After a pin or an unpin: read again, unless another chat was opened meanwhile. */
async function reload(conversation: string, account: AccountId | null): Promise<void> {
  if (state.conversation === conversation) await load(conversation, account);
}

/** A pin or an unpin raises `messageChanged` (and `groupChanged` in a group); an expiry `messageExpired`. */
function wire(): void {
  if (wired) return;
  wired = true;
  session.onClosing((gone) => {
    if (!gone) return;
    state.full = false;
    void load(null);
  });
  session.onEvents((events) => {
    const open = state.conversation;
    if (open && events.some((e) => (e.type === "messageChanged" || e.type === "messageExpired" || e.type === "groupChanged") && e.conversation === open)) void load(open);
  });
}

export const pins = {
  state,
  /** Starts following `conversation` (`null`: none). */
  follow: (conversation: string | null): Promise<void> => {
    wire();
    return load(conversation);
  },
  pin: async (conversation: string, message: string, account = shownAccount()): Promise<void> => {
    try {
      await call("pins.pin", { account, conversation: conversationId(conversation), message: messageId(message) });
    } catch (err) {
      // `tooLarge`: 10 messages are pinned already; the bar says so, the other refusals go to the caller.
      if (errorCode(err) !== "tooLarge") throw err;
      state.full = true;
      return;
    }
    await reload(conversation, account);
  },
  clearFull: (): void => {
    state.full = false;
  },
  unpin: async (conversation: string, message: string, account = shownAccount()): Promise<void> => {
    await call("pins.unpin", { account, conversation: conversationId(conversation), message: messageId(message) });
    await reload(conversation, account);
  }
};
