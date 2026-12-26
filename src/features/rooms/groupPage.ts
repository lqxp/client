/** What the page of a group shows, and to whom. The core checks every right again. */
import { powersOf } from "@/qxp2/store/groupRules";
import type { GroupView } from "@/qxp2/protocol";

export type GroupSubject = "group" | "members" | "requests" | "invite" | "rights" | "messages" | "notifications" | "media" | "leave";

/** The lines, always in this order; what our role may not do has no line, and nobody waiting has none either. */
export function subjectsFor(group: Pick<GroupView, "kind" | "ownRole" | "removed">, waiting: number): GroupSubject[] {
  if (group.removed) return ["group", "members", "media"];
  const powers = powersOf(group);
  return [
    "group",
    "members",
    ...(powers.managePolicy && waiting ? (["requests"] as const) : []),
    ...(powers.invite ? (["invite"] as const) : []),
    ...(powers.managePolicy ? (["rights", "messages"] as const) : []),
    "notifications",
    "media",
    "leave"
  ];
}

/** The subject beside `gone` once its line went (the last request was answered). */
export function subjectAfter(open: GroupSubject | null, lines: readonly GroupSubject[]): GroupSubject | null {
  return open === null || lines.includes(open) ? open : "members";
}

const NAME = "\u0000";
/** A translated "Question? What follows." as a title and a body. `say` gets the name to put in; a name may hold a question mark of its own. */
export function questionParts(say: (name: string) => string, name = ""): { title: string; body: string } {
  const [, title = "", body = ""] = /^(.*?\?)\s*(.*)$/s.exec(say(NAME)) ?? [null, say(NAME), ""];
  const named = (text: string): string => text.replaceAll(NAME, name);
  return { title: named(title), body: named(body) };
}
