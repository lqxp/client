/** One line of the admin log as text: who did what to whom. Pure, unit-tested. */
import type { AdminAction, GroupRole, MemberRef } from "@/qxp2/protocol";

export interface LogLine {
  key: string;
  params: Record<string, string>;
}

export function logLine(action: AdminAction, actor: string, nameOf: (member: MemberRef) => string, roleText: (role: GroupRole | undefined) => string): LogLine {
  if (action === "settingsChanged") return { key: "groups.log.settingsChanged", params: { by: actor } };
  if ("added" in action) return { key: "groups.log.added", params: { by: actor, name: nameOf(action.added.member) } };
  if ("removed" in action) return { key: "groups.log.removed", params: { by: actor, name: nameOf(action.removed.member) } };
  if ("banned" in action) return { key: "groups.log.banned", params: { by: actor, name: nameOf(action.banned.member) } };
  if ("unbanned" in action) return { key: "groups.log.unbanned", params: { by: actor, name: nameOf(action.unbanned.member) } };
  if ("roleChanged" in action) return { key: "groups.log.role", params: { by: actor, name: nameOf(action.roleChanged.member), role: roleText(action.roleChanged.role) } };
  if ("muted" in action) return { key: "groups.log.muted", params: { by: actor, name: nameOf(action.muted.member) } };
  if ("unmuted" in action) return { key: "groups.log.unmuted", params: { by: actor, name: nameOf(action.unmuted.member) } };
  return { key: "groups.log.deleted", params: { by: actor, count: String(action.messagesDeleted.count) } };
}
