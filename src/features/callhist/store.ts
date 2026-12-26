/** The call history of this device, read from the core (`callLog`), and its deletion. */
import { reactive } from "vue";
import { call, errorCode } from "@/qxp2/client";
import { session } from "@/qxp2/store/session";
import { shownAccount } from "@/qxp2/store/shown";
import type { CallId, CallLogEntry } from "@/qxp2/protocol";

const state = reactive<{ list: CallLogEntry[]; loaded: boolean }>({ list: [], loaded: false });
let wired = false;

async function load(account = shownAccount()): Promise<void> {
  try {
    state.list = await call("callLog.list", { account });
  } catch (err) {
    console.warn("call history not read", errorCode(err));
  }
  state.loaded = true;
}

/** A call that ends or an invitation that can no longer ring adds an entry. */
function wire(): void {
  if (wired) return;
  wired = true;
  session.onEvents((events) => {
    if (events.some((e) => e.type === "callMissed" || (e.type === "callState" && e.state.state === "ended"))) void load();
  });
}

export const callHistory = {
  state,
  reset: (): void => {
    state.list = [];
    state.loaded = false;
  },
  follow: (): Promise<void> => {
    wire();
    return load();
  },
  remove: async (id: CallId, account = shownAccount()): Promise<void> => {
    await call("callLog.delete", { account, call: id });
    await load(account);
  },
  clear: async (account = shownAccount()): Promise<void> => {
    await call("callLog.clear", { account });
    await load(account);
  }
};
