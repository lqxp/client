/**
 * Reply, edit, react, delete for everyone and edit history on the open
 * conversation's messages: the state a conversation screen keeps for them.
 * The core checks each change again (own messages only, 24 hours, 10 edits).
 */
import { computed, ref, type Ref } from "vue";
import { errorCode } from "@/qxp2/client";
import { conversations } from "@/qxp2/store/conversations";
import type { MessageVersion } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";
import type { Composing } from "./chatWork";
import type { ComposerContext, MessageView } from "./types";

export function messageChanges(draft: Ref<string>, composing: Ref<Composing | null>, sendError: Ref<string>, t: (key: string, values?: Record<string, string>) => string) {
  const deleting = ref<string | null>(null);
  const deleteBusy = ref(false);
  const history = ref<{ open: boolean; versions: MessageVersion[]; error: string }>({ open: false, versions: [], error: "" });
  const byId = (id: string): MessageView | null => conversations.activeMessages.value.find((m) => m.id === id) ?? null;

  const context = computed<ComposerContext | null>(() => {
    const target = composing.value ? byId(composing.value.messageId) : null;
    if (!composing.value || !target) return null;
    const text = target.body.kind === "text" ? target.body.text : t("shell.message.unsupported");
    return composing.value.kind === "edit" ? { kind: "edit", text } : { kind: "reply", author: target.author.displayName || t("qxp2.unnamed"), text };
  });

  function startReply(id: string): void {
    if (composing.value?.kind === "edit") draft.value = "";
    composing.value = { kind: "reply", messageId: id };
  }
  function startEdit(id: string): void {
    const target = byId(id);
    if (!target || target.body.kind !== "text") return;
    composing.value = { kind: "edit", messageId: id };
    draft.value = target.body.text;
  }
  function cancel(): void {
    if (composing.value?.kind === "edit") draft.value = "";
    composing.value = null;
  }
  async function react(id: string, emoji: string): Promise<void> {
    sendError.value = "";
    try {
      await conversations.toggleReaction(id, emoji);
    } catch (err) {
      sendError.value = errorText(t, errorCode(err));
    }
  }
  async function showHistory(id: string): Promise<void> {
    history.value = { open: true, versions: [], error: "" };
    try {
      history.value.versions = await conversations.editHistory(id);
    } catch (err) {
      history.value.error = errorText(t, errorCode(err));
    }
  }
  async function confirmDelete(): Promise<void> {
    const id = deleting.value;
    if (!id || deleteBusy.value) return;
    deleteBusy.value = true;
    sendError.value = "";
    try {
      await conversations.deleteForEveryone(id);
      if (composing.value?.messageId === id) cancel();
    } catch (err) {
      const code = errorCode(err);
      sendError.value = code === "notEditable" ? t("shell.deleteForEveryone.notAllowed") : errorText(t, code);
    } finally {
      deleteBusy.value = false;
      deleting.value = null;
    }
  }
  /** Takes the composer's context for one send: the edited or answered message. */
  function take(): Composing | null {
    const target = composing.value;
    composing.value = null;
    return target;
  }

  return { composing, context, startReply, startEdit, cancel, react, showHistory, history, deleting, deleteBusy, confirmDelete, take };
}
