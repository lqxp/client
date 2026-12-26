import { numberFormat } from "@/utils/intl";

/** "640 KB", "1.2 MB" in the reader's language. */
export function sizeText(locale: string, bytes: number): string {
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, "kilobyte"] : [bytes / 1e6, "megabyte"];
  try {
    return numberFormat(locale, { style: "unit", unit, maximumFractionDigits: 1 }).format(value);
  } catch {
    return `${Math.round(value)}`;
  }
}
