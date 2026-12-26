/**
 * What a message offers, as one list: the desktop menu and the phone's
 * action sheet both draw it, so a new action is added here once.
 */
import { addReaction, contentCopy, deleteSymbol, edit, info, reply, schedule } from "@/ui/icons/symbols";
import type { MenuAction, MessageCapabilities, MessageView } from "./types";

/** A one-to-one chat: the core sends reactions, replies, edits and deletes for everyone. */
export const DIRECT_MESSAGE_ACTIONS: MessageCapabilities = { react: true, reply: true, edit: true, delete: true };

/** Fully-qualified RGI emoji, as the core requires. */
export const QUICK_REACTIONS = ["❤️", "👍", "😂", "😮", "😢"] as const;

export type MessageActionId = "react" | "reply" | "copy" | "edit" | "history" | "info" | "delete";

export function messageActions(message: MessageView, can: MessageCapabilities, t: (key: string) => string): MenuAction[] {
  if (message.body.kind === "deleted") return [{ id: "info", label: t("message.info"), icon: info }];
  const list: (MenuAction & { id: MessageActionId })[] = [];
  if (can.reply) list.push({ id: "reply", label: t("message.reply"), icon: reply });
  if (can.react) list.push({ id: "react", label: t("message.react"), icon: addReaction });
  if (message.body.kind === "text") list.push({ id: "copy", label: t("message.copy"), icon: contentCopy });
  if (can.edit && message.editable) list.push({ id: "edit", label: t("message.edit"), icon: edit });
  if (message.edited) list.push({ id: "history", label: t("message.history"), icon: schedule });
  list.push({ id: "info", label: t("message.info"), icon: info });
  if (can.delete && message.deletable) list.push({ id: "delete", label: t("shell.deleteForEveryone.action"), icon: deleteSymbol, danger: true, separated: true });
  return list;
}
