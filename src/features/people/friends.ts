/** The people of the People place: everyone this device can write to, by name. */
import type { ConversationSummary } from "@/features/chat/types";

export function friendsOf(rows: readonly ConversationSummary[], query: string, locale: string): ConversationSummary[] {
  const q = query.trim().toLocaleLowerCase(locale);
  return rows.filter((c) => (c.kind ?? "direct") === "direct" && (!q || c.title.toLocaleLowerCase(locale).includes(q))).sort((a, b) => a.title.localeCompare(b.title, locale));
}
