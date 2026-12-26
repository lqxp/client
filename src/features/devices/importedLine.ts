/** The line after the newest message a linked browser copied from another device. */
import type { ImportedHistoryView } from "@/qxp2/protocol";
import type { TimelineEvent } from "@/features/chat/types";
import { devices } from "@/ui/icons/symbols";

export type Translate = (key: string, values?: Record<string, string>) => string;

/** The line after the newest imported message, or none. */
export function importedLine(view: ImportedHistoryView | null, t: Translate): TimelineEvent[] {
  if (!view || view.count === 0) return [];
  const text = view.source ? t("devices.imported", { device: view.source }) : t("devices.importedUnnamed");
  // Just after the newest: before the first message sent later.
  return [{ id: "imported", atMs: view.untilMs + 1, text, tone: "neutral", icon: devices }];
}
