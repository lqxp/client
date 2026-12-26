/** The saved messages of this device, read from the core (`savedMessages`), and the star. */
import { reactive, watch } from "vue";
import { call, errorCode } from "@/qxp2/client";
import { conversationId, messageId } from "@/qxp2/decode";
import { session } from "@/qxp2/store/session";
import { shownAccount } from "@/qxp2/store/shown";
import { entryOf, type SavedEntry } from "./saved";

const state = reactive<{ entries: SavedEntry[]; status: "idle" | "loading" | "done" | "failed"; open: boolean }>({ entries: [], status: "idle", open: false });
let wired = false;
let reads = 0;

async function load(account = shownAccount()): Promise<void> {
  const read = ++reads;
  state.status = "loading";
  try {
    const entries = (await call("saved.list", { account })).map(entryOf);
    if (read !== reads || !state.open) return;
    state.entries = entries;
    state.status = "done";
  } catch (err) {
    if (read !== reads || !state.open) return;
    console.warn("saved messages not read", errorCode(err));
    state.status = "failed";
  }
}

function wire(): void {
  if (wired) return;
  wired = true;
  session.onEvents((events) => {
    // A star or an unstar raises messageChanged, an expiry messageExpired.
    if (state.open && events.some((e) => e.type === "messageChanged" || e.type === "messageExpired")) void load();
  });
  watch(
    () => ({
      loggedIn: session.state.snapshot.loggedIn,
      locked: session.state.snapshot.vault.locked,
      account: session.state.snapshot.vault.account
    }),
    (now, before) => {
      if (!now.loggedIn || now.locked || now.account !== before.account) saved.close();
    }
  );
}

export const saved = {
  state,
  /** Opens the sheet and starts following the marks while it is open. */
  open: async (): Promise<void> => {
    wire();
    state.open = true;
    await load();
  },
  close: (): void => {
    reads += 1;
    state.open = false;
    state.entries = [];
    state.status = "idle";
  },
  /** Stars or unstars; the core raises `messageChanged`, so the bubble is drawn again. */
  set: async (conversation: string, message: string, star: boolean, account = shownAccount()): Promise<void> => {
    await call("saved.set", { account, conversation: conversationId(conversation), message: messageId(message), saved: star });
    if (state.open) await load(account);
  }
};
