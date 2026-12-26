import { asText } from "@/utils/text";

/**
 * Badge ids as the core names them, mapped to QxChat's own art in
 * public/badges: `<art>.svg` on the 24 grid for
 * 20 px and up, `<art>-16.svg` redrawn for 16 px. One file serves both
 * themes; the colours are fixed so a theme cannot forge a trust mark.
 */
const ART: Readonly<Record<string, string>> = {
  admin: "staff",
  staff: "staff",
  system: "system",
  mod: "moderator",
  seniority: "seniority",
  vip: "vip",
  contributor: "contributor",
  artist: "artist",
  early: "early-user",
  bug_hunter: "bug-hunter",
  bug_hunter_lvl_2: "golden-bug-hunter",
  bot: "bot",
  bot_certified: "bot-certified",
};

/** Trust marks say something was checked; expression badges only decorate. */
const TRUST = new Set(["admin", "staff", "system", "mod", "seniority", "bot", "bot_certified"]);

export type BadgeFamily = "trust" | "expression";

/** Verification states drawn in the same set; they never count toward the badges shown. */
export type ShieldState = "verified" | "checked-auto" | "key-changed";

export function normalizeBadgeId(value: unknown): string {
  return asText(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
}

/** URL of the art at 16 px, or at 20 px and up; null for an id without art. */
export function badgeArt(value: unknown, small: boolean): string | null {
  const art = ART[normalizeBadgeId(value)];
  return art ? `badges/${art}${small ? "-16" : ""}.svg` : null;
}

export function shieldArt(state: ShieldState, small: boolean): string {
  return `badges/${state}${small ? "-16" : ""}.svg`;
}

export function badgeFamily(value: unknown): BadgeFamily {
  return TRUST.has(normalizeBadgeId(value)) ? "trust" : "expression";
}

export function badgeLabel(t: (key: string) => string, value: unknown): string {
  const id = normalizeBadgeId(value);
  if (Object.hasOwn(ART, id)) return t(`badges.${id}`);
  return asText(value).trim() || id;
}

/** What holding the badge proves, for the tooltip and the sheet. */
export function badgeProof(t: (key: string) => string, value: unknown): string {
  const id = normalizeBadgeId(value);
  return Object.hasOwn(ART, id) ? t(`badgeProof.${id}`) : "";
}

/** One badge per picture: `admin` and `staff` draw the same art. */
export function dedupeBadgeArtwork(badges: readonly string[]): string[] {
  const seen = new Set<string>();
  return badges.filter((badge) => {
    const id = normalizeBadgeId(badge);
    const key = ART[id] ?? id;
    if (!id || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
