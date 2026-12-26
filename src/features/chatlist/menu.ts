/** A chat row's menu as the list shows it: labels, icons, the mute durations, the dangerous entries. */
import type { ConversationSummary, MenuAction } from "@/features/chat/types";
import { archive, check, deleteSymbol, edit, keep, logout, markChatUnread, notificationsOff } from "@/ui/icons/symbols";
import { rowActionIds, type RowActionId } from "./flags";

type Translate = (key: string, params?: Record<string, string>) => string;

export const MUTE_HOURS = { mute1h: 1, mute8h: 8, mute1w: 168 } as const;

const ICONS: Record<RowActionId, NonNullable<MenuAction["icon"]>> = {
  pin: keep, unpin: keep, mute: notificationsOff, unread: markChatUnread, read: check, archive, unarchive: archive, rename: edit, clear: deleteSymbol, delete: deleteSymbol, leave: logout,
};

export function rowMenu(row: ConversationSummary, t: Translate): MenuAction[] {
  return rowActionIds(row).map((action): MenuAction => {
    const base = { id: action, label: t(`chatList.menu.${action}`), icon: ICONS[action] };
    if (action === "mute") return { ...base, children: (Object.keys(MUTE_HOURS) as (keyof typeof MUTE_HOURS)[]).map((key) => ({ id: key, label: t(`chatList.menu.${key}`) })) };
    if (action === "clear") return { ...base, danger: true, separated: true };
    return action === "delete" || action === "leave" ? { ...base, danger: true } : base;
  });
}
