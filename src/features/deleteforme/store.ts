import { ref } from "vue";
import { call, errorCode } from "@/qxp2/client";
import { conversationId, messageId } from "@/qxp2/decode";
import type { ErrorCode } from "@/qxp2/protocol";
import { shownAccount } from "@/qxp2/store/shown";
import { createPendingDeletes } from "./pending";

/** The refusal of the last delete, for the page to say. */
export const deleteRefusal = ref<ErrorCode | null>(null);

/** Six seconds to undo; then the core removes the messages from this device. */
export const UNDO_MS = 6000;

export const pending = createPendingDeletes({
  account: shownAccount,
  commit: async (conversation, ids, account) => {
    const removed = await call("conversations.deleteLocal", { account, contact: conversationId(conversation), messages: ids.map((id) => messageId(id)) });
    // Cycle-free: the store imports this module for `hidden`.
    const { conversations } = await import("@/qxp2/store/conversations");
    await conversations.reload(conversationId(conversation), account);
    return removed;
  },
  onError: (error) => {
    deleteRefusal.value = errorCode(error);
  },
  delayMs: UNDO_MS,
  schedule: (fn, ms) => window.setTimeout(fn, ms),
  cancel: (handle) => window.clearTimeout(handle)
});
