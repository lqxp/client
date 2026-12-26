import { dateFormat, relativeTimeFormat } from "@/utils/intl";

const DAY_MS = 86_400_000;
/** The time of a row: the hour today, "Yesterday", the weekday this week, then the day. */
export function when(locale: string, ms: number): string {
  if (!ms) return "";
  const date = new Date(ms);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((today.getTime() - ms) / DAY_MS);
  try {
    if (days <= 0) return dateFormat(locale, { hour: "numeric", minute: "2-digit" }).format(date);
    if (days === 1) {
      const text = relativeTimeFormat(locale, { numeric: "auto" }).format(-1, "day");
      return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
    }
    return dateFormat(locale, days < 7 ? { weekday: "short" } : { day: "numeric", month: "short" }).format(date);
  } catch {
    return "";
  }
}
