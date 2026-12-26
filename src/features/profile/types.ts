/** What a profile card shows: built from the encrypted profile a contact shares. */
import type { Accent } from "@/features/chat/types";
import type { UserActivity } from "@/utils/activity";
import type { BotCommand } from "@/features/bots/types";
import type { StatusKind } from "@/qxp2/protocol";
import type { ProfileBlocks } from "./blocks";

export interface ProfileLink {
  label: string;
  url: string;
}

export interface ProfileView {
  displayName: string;
  pronouns: string;
  /** Markdown written by the profile's owner: untrusted. */
  description: string;
  /** The sentence of the status, "" when none. */
  customStatus: string;
  /** The state chosen by hand. */
  status?: StatusKind;
  /** Blocks the core does not carry yet (see blocks.ts). */
  more?: Partial<Omit<ProfileBlocks, "links" | "badges" | "commands">>;
  links: readonly ProfileLink[];
  /** Local `blob:` URLs of decrypted images, "" when none. */
  avatarSrc: string;
  bannerSrc: string;
  accent: Accent;
  /** The colour its owner chose (`0xRRGGBB`); absent, the avatar's tone tints the card. */
  colour?: number;
  /** Anonymous badge grants. */
  badges: readonly string[];
  /** Desktop app only, opt-in; never fetched artwork. */
  activity: UserActivity | null;
  verified: boolean;
  /** Their key changed or the check failed: the warning sign, never the one of an unknown person. */
  alarm?: "keyChanged" | "checkFailed";
  /** Set for a bot: its commands, and the card offers to add it somewhere. */
  bot?: { readonly commands: readonly BotCommand[] };
}

/** The site a safe link really leads to, "" otherwise. */
export const siteOf = (url: string): string => {
  const safe = safeProfileUrl(url.trim());
  return safe ? new URL(safe).host : "";
};

/** Only plain https links leave the app (no user name or password in them); anything else is shown as text. */
export function safeProfileUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.toString() : null;
  } catch {
    return null;
  }
}
