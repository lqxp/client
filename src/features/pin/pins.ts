/** The pinned bar: which pin shows, cycling through several, and its one-line snippet. */
import { MAX_PINS } from "@/qxp2/protocol";
import type { AppContent } from "@/qxp2/protocol";

export { MAX_PINS };

export interface PinBar {
  id: string;
  /** 1-based, as the bar says "2 of 3". */
  position: number;
  total: number;
}

/** `ids`: the core's order, the last pinned first. Nothing pinned: no bar. */
export function barOf(ids: readonly string[], cursor: number): PinBar | null {
  const shown = ids.slice(0, MAX_PINS);
  if (shown.length === 0) return null;
  const at = Math.min(Math.max(cursor, 0), shown.length - 1);
  return { id: shown[at] ?? "", position: at + 1, total: shown.length };
}

/** A tap on the bar goes to the next pin, and back to the first after the last. */
export function advance(cursor: number, total: number): number {
  return total <= 1 ? 0 : (cursor + 1) % total;
}

export type Snippet = { kind: "text"; text: string } | { kind: "file"; file: "image" | "video" | "audio" | "voice" | "file" } | { kind: "other" };

export function pinSnippet(content: AppContent): Snippet {
  switch (content.type) {
    case "text":
      return { kind: "text", text: content.body };
    case "pollCreate":
      return { kind: "text", text: content.question };
    case "attachment":
      return { kind: "file", file: content.kind === "avatar" ? "file" : content.kind };
    default:
      return { kind: "other" };
  }
}
