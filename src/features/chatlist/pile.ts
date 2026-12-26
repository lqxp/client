/** What the pile of an empty chats list (EmptyChats.vue) is given, and its short code. */
import type { InviteCode } from "@/qxp2/protocol";

export type PileSheet = "qr" | "link" | "scan" | "code";
export interface PileActions {
  /** The invitation of this session: the same link until it is used. */
  readonly invite: () => Promise<string>;
  readonly makeCode: () => Promise<InviteCode>;
  readonly useCode: (code: string) => Promise<void>;
  /** Joins with a link, pasted or scanned; "notALink" when it is not an invitation. */
  readonly join: (text: string) => Promise<"done" | "notALink" | "safetyCode">;
}
/** A short code as it is typed: letters and digits in capitals, the dash after the fourth sets itself. */
export const CODE_LENGTH = 9;

export function formatCode(typed: string): string {
  const clean = typed.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}
