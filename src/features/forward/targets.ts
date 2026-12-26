/** The forward picker's rules: up to 8 targets, no file to a group, honest reasons. */
import type { ConversationSummary } from "@/features/chat/types";
import type { ErrorCode } from "@/qxp2/protocol";

export const MAX_TARGETS = 8;

/** Why a chat is shown but cannot be chosen, or why the whole forward is refused. */
export type Refusal = "source" | "fileToGroup" | "blocked" | "tooMany" | "locked" | "download" | "other";

export interface Pickable {
  id: string;
  summary: ConversationSummary;
  reason: Refusal | null;
}

export function toggle(selected: readonly string[], id: string): string[] {
  if (selected.includes(id)) return selected.filter((s) => s !== id);
  return selected.length >= MAX_TARGETS ? [...selected] : [...selected, id];
}

/** Active chats that are not blocked; a group is refused for a file. */
export function pickable(chats: readonly ConversationSummary[], blocked: ReadonlySet<string>, file: boolean): Pickable[] {
  return chats
    .filter((c) => c.state === "active" && !blocked.has(c.id))
    .map((summary) => ({ id: summary.id, summary, reason: file && summary.kind === "group" ? "fileToGroup" : null }));
}

export function refusalOf(code: ErrorCode): Refusal {
  switch (code) {
    case "invalid":
    case "notFound":
      return "source";
    case "unsupported":
      return "fileToGroup";
    case "blocked":
      return "blocked";
    case "tooLarge":
      return "tooMany";
    case "conflict":
      return "locked";
    default:
      return "other";
  }
}
