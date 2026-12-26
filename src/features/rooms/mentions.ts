/**
 * The mention being typed in a composer: an "@" at the start or after a
 * space, followed by the name typed so far, ending at the caret. Members
 * are named by the name they chose when they joined; the core sends their
 * contact keys, never the names.
 */
import type { GroupMemberView, MemberRef } from "@/qxp2/protocol";

/** At most 16 members per message, as the core accepts. */
export const MAX_MENTIONS = 16;

export interface MentionQuery {
  /** Index of the "@". */
  start: number;
  query: string;
}

export type MentionPick = { kind: "member"; member: GroupMemberView } | { kind: "everyone" };

export function mentionAt(text: string, caret: number): MentionQuery | null {
  const match = /(?:^|\s)@([^\s@]{0,32})$/u.exec(text.slice(0, caret));
  if (!match || match[1] === undefined) return null;
  return { start: caret - match[1].length - 1, query: match[1] };
}

/** Members whose name starts with the query, then those containing it; never ourselves. */
export function mentionCandidates(members: readonly GroupMemberView[], query: string, limit = 8): GroupMemberView[] {
  const q = query.toLocaleLowerCase();
  const named = members.filter((m) => !m.me && m.displayName);
  const name = (m: GroupMemberView) => (m.displayName ?? "").toLocaleLowerCase();
  const starts = named.filter((m) => name(m).startsWith(q));
  const contains = named.filter((m) => !starts.includes(m) && name(m).includes(q));
  return [...starts, ...contains].slice(0, limit);
}

/** Whether "@everyone" is offered: our role may use it and the query still matches the word. */
export function offersEveryone(allowed: boolean, query: string, everyoneWord: string): boolean {
  return allowed && everyoneWord.toLocaleLowerCase().startsWith(query.toLocaleLowerCase());
}

/** The text with `@name ` in place of the query, and the caret after it. */
export function insertMention(text: string, at: MentionQuery, name: string): { text: string; caret: number } {
  const inserted = `@${name} `;
  const end = at.start + 1 + at.query.length;
  return { text: text.slice(0, at.start) + inserted + text.slice(end), caret: at.start + inserted.length };
}

/** The picked members whose `@name` is still in the text, each once, longest names first so "@Bob" does not claim "@Bobby". */
export function mentionsKept(text: string, picked: readonly GroupMemberView[]): MemberRef[] {
  const kept: MemberRef[] = [];
  let rest = text;
  const byLength = [...new Map(picked.map((m) => [m.member, m])).values()].sort((a, b) => (b.displayName ?? "").length - (a.displayName ?? "").length);
  for (const m of byLength) {
    const token = `@${m.displayName ?? ""}`;
    if (m.displayName && rest.includes(token)) {
      kept.push(m.member);
      rest = rest.split(token).join(" ");
    }
  }
  return kept.slice(0, MAX_MENTIONS);
}
