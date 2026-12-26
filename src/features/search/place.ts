import { numberFormat } from "@/utils/intl";
import { find } from "./find";

/** "2 of 3", or "2 of 200+" when the core holds more than it gives at once. */
export function place(t: (key: string, params: Record<string, string>) => string, locale: string): string {
  const number = numberFormat(locale);
  return t("msgSearch.place", { at: number.format((find.at ?? 0) + 1), total: `${number.format(find.hits.length)}${find.more ? "+" : ""}` });
}
