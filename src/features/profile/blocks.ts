/**
 * What a profile can show under its description, one sheet per block. A block
 * without data does not exist: it is never drawn and never offered. The core
 * gives links, badges and a bot's commands today; the rest, and the order,
 * come with the core's next profile.
 */
import type { BotCommand } from "@/features/bots/types";
import type { ProfileLink } from "./types";

export const BLOCK_IDS = ["commands", "links", "voice", "badges", "localTime"] as const;
export type BlockId = (typeof BLOCK_IDS)[number];

export interface Voice {
  readonly state: "empty" | "recording" | "ready" | "playing";
  readonly seconds: number;
  /** 0 to 100, the shape of the sound. */
  readonly peaks: readonly number[];
  /** The browser refused the microphone. */
  readonly refused?: boolean;
}

export interface ProfileBlocks {
  readonly links: readonly ProfileLink[];
  readonly badges: readonly string[];
  readonly commands?: readonly BotCommand[];
  readonly voice?: Voice;
  /** Already written for the reader: "14:36". */
  readonly localTime?: string;
  /** The blocks the owner chose, in their order; absent (no core support yet), every block with data. */
  readonly order?: readonly BlockId[];
}

export function hasData(blocks: ProfileBlocks, id: BlockId): boolean {
  if (id === "localTime") return Boolean(blocks.localTime);
  if (id === "voice") return blocks.voice !== undefined;
  return (blocks[id]?.length ?? 0) > 0;
}

/** The sheets to draw. `keep` draws them without data too (our own links, to add one). */
export function shownBlocks(blocks: ProfileBlocks, keep: readonly BlockId[] = []): BlockId[] {
  if (blocks.order) return [...new Set(blocks.order)].filter((id) => keep.includes(id) || hasData(blocks, id));
  return BLOCK_IDS.filter((id) => keep.includes(id) || hasData(blocks, id));
}

/** `ids` with `id` moved to `to`, kept inside the list. */
export function moved<T>(ids: readonly T[], id: T, to: number): T[] {
  const rest = ids.filter((other) => other !== id);
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id);
  return rest;
}
