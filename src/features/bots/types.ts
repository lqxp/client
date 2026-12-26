/** Bots: a normal member with its own keys, always marked with the Bot badge. */
import type { Accent } from "@/features/chat/types";

export interface BotCommand {
  /** Without the slash. */
  readonly name: string;
  readonly description: string;
}

export interface BotDraft {
  name: string;
  description: string;
  /** Local `blob:` URLs of the picked images, "" when none. */
  avatarSrc: string;
  bannerSrc: string;
  commands: BotCommand[];
}

export interface BotSummary {
  readonly id: string;
  readonly name: string;
  readonly avatarSrc: string;
  readonly accent: Accent;
  readonly certified: boolean;
  /** Conversations it was added to. */
  readonly places: number;
}

/** Shown once, right after the bot is created. */
export interface BotCredentials {
  readonly botId: string;
  readonly token: string;
}

/** What a bot may do where it is added, grouped as the admin sees them. */
export const BOT_PERMISSION_GROUPS = {
  messages: ["read", "send", "react"],
  moderation: ["delete", "mute", "pin"],
} as const;
export type BotPermission = (typeof BOT_PERMISSION_GROUPS)[keyof typeof BOT_PERMISSION_GROUPS][number];

export type BotPreset = "readReply" | "moderation" | "custom";
export const PRESET_PERMISSIONS: Readonly<Record<Exclude<BotPreset, "custom">, readonly BotPermission[]>> = {
  readReply: ["read", "send", "react"],
  moderation: ["read", "send", "delete", "mute"],
};

/** A bot as the add flow shows it, with what it asks to be allowed. */
export interface BotCard {
  readonly id: string;
  readonly name: string;
  readonly avatarSrc: string;
  readonly accent: Accent;
  readonly certified: boolean;
  readonly description: string;
  readonly commands: readonly BotCommand[];
  readonly requests: readonly BotPermission[];
}

export interface BotRoom {
  readonly id: string;
  readonly name: string;
}

/** A Kêr, group or channel the person administers: the only places offered. */
export interface BotPlace {
  readonly id: string;
  readonly name: string;
  readonly kind: "ker" | "channel" | "group";
  readonly accent: Accent;
  /** Last activity, for "most recent first". */
  readonly activeAtMs: number;
  /** A Kêr's rooms; the admin picks some, none ticked to start. */
  readonly rooms?: readonly BotRoom[];
}

export interface BotGrant {
  readonly placeId: string;
  readonly rooms: readonly string[];
  readonly permissions: readonly BotPermission[];
}

/** A bot already in a Kêr, for Kêr settings → Bots. */
export interface AddedBot {
  readonly bot: BotCard;
  readonly rooms: readonly BotRoom[];
  readonly permissions: readonly BotPermission[];
}

/** A preset narrowed to what the bot asked for: an admin can only take away. */
export const allowedBy = (preset: Exclude<BotPreset, "custom">, requests: readonly BotPermission[]): BotPermission[] =>
  PRESET_PERMISSIONS[preset].filter((p) => requests.includes(p));

export const COMMAND_RE = /^[a-z0-9_]{1,32}$/;

/** The badges a bot carries: Bot always, Certified bot after it. */
export const botBadges = (certified: boolean): string[] => (certified ? ["bot", "bot_certified"] : ["bot"]);
