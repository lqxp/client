/**
 * What the group screens may offer, from the rules of the core's default
 * policy (`group/policy.rs`). The core checks every right again; these only
 * decide which controls to show. Pure: unit-tested on their own.
 */
import type { GroupKind, GroupMemberView, GroupRole, GroupView, PollCreate } from "../protocol";

/** The rights of our role. */
export interface GroupPowers {
  invite: boolean;
  managePolicy: boolean;
  manageRoles: boolean;
  moderate: boolean;
  mentionEveryone: boolean;
}

export function powersOf(group: Pick<GroupView, "kind" | "ownRole">): GroupPowers {
  const role = group.ownRole;
  const admin = role === "owner" || role === "admin";
  return {
    invite: admin || group.kind === "classic",
    managePolicy: admin,
    manageRoles: role === "owner",
    moderate: admin || role === "moderator",
    mentionEveryone: admin
  };
}

/**
 * Whether our role may remove or ban `target`: never ourselves, and a role
 * holder only by the owner (the core refuses the rest).
 */
export function canModerate(group: Pick<GroupView, "kind" | "ownRole">, target: Pick<GroupMemberView, "me" | "role">): boolean {
  if (target.me || !powersOf(group).moderate) return false;
  return target.role === undefined || group.ownRole === "owner";
}

/** Moderators exist only in community groups; the owner names them. */
export function rolesFor(kind: GroupKind): readonly GroupRole[] {
  return kind === "community" ? ["admin", "moderator"] : ["admin"];
}

/** A group name is 1 to 64 UTF-8 bytes once trimmed (the core sanitises it again). */
export function groupNameProblem(name: string): "empty" | "tooLong" | null {
  const trimmed = name.trim();
  if (!trimmed) return "empty";
  return new TextEncoder().encode(trimmed).length > 64 ? "tooLong" : null;
}

export const POLL_OPTIONS_MIN = 2;
export const POLL_OPTIONS_MAX = 10;
const POLL_QUESTION_BYTES = 300;
const POLL_OPTION_BYTES = 100;

export function pollDraftProblem(draft: PollCreate): "question" | "options" | "duplicate" | "tooLong" | null {
  if (!draft.question.trim()) return "question";
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  if (bytes(draft.question) > POLL_QUESTION_BYTES || draft.options.some((o) => bytes(o) > POLL_OPTION_BYTES)) return "tooLong";
  if (draft.options.length < POLL_OPTIONS_MIN || draft.options.length > POLL_OPTIONS_MAX) return "options";
  return new Set(draft.options.map((o) => o.toLocaleLowerCase())).size === draft.options.length ? null : "duplicate";
}

/** The option indices of a `choices` bit set, and back. */
export function choiceIndices(choices: number): number[] {
  return Array.from({ length: POLL_OPTIONS_MAX }, (_, i) => i).filter((i) => (choices >> i) & 1);
}

export function choiceBits(indices: readonly number[]): number {
  return indices.reduce((bits, i) => bits | (1 << i), 0);
}

/** A group link is the invite base with `group=` and 32 bytes of base64url. */
export function isGroupLink(text: string): boolean {
  try {
    return /[#?&=]group=[A-Za-z0-9_-]{43}$/.test(new URL(text.trim()).href);
  } catch {
    return false;
  }
}

