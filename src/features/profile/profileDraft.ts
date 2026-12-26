/**
 * Our profile as the editor holds it, and back to the core's `Profile`.
 * Each contact receives what its conversation's sharing allows; the core
 * checks the same bounds (`model/profile.rs`).
 */
import type { NamedLink, Profile, ProfileBlock, StatusKind } from "@/qxp2/protocol";
import { safeProfileUrl } from "./types";

const HOUR_MS = 3_600_000;
/** "Clear after": never, 1 hour, 8 hours, 1 day, 1 week (the core allows up to 30 days). */
export const STATUS_LIFETIMES = [0, HOUR_MS, 8 * HOUR_MS, 24 * HOUR_MS, 7 * 24 * HOUR_MS] as const;

export interface ProfileDraft {
  displayName: string;
  pronouns: string;
  bio: string;
  status: StatusKind | "none";
  statusText: string;
  /** From now; `null` keeps the expiry the status already has. */
  lifetimeMs: number | null;
  /** `0xRRGGBB`, or `null` for none. */
  accent: number | null;
  /** One entry per link row, empty rows included; the core checks every link (https only, at most 4, 128 bytes, no user name). */
  links: string[];
  /** Kept as stored: not edited here, not lost on save. */
  keep: { expiresAtMs?: number; blocks?: ProfileBlock[]; layout?: number; pictureShape?: number };
}

export function linksOf(blocks: readonly ProfileBlock[] | undefined): NamedLink[] {
  return blocks?.flatMap((b) => (b.kind === "links" ? b.links : [])) ?? [];
}

/** The page's blocks with these addresses, in the links block's place; a name stays with its address, every other block is given back untouched. */
function withLinks(blocks: readonly ProfileBlock[], urls: readonly string[]): ProfileBlock[] {
  const named = linksOf(blocks);
  const links: ProfileBlock[] = urls.length ? [{ kind: "links", links: urls.map((url) => named.find((l) => l.url === url) ?? { url }) }] : [];
  const at = blocks.findIndex((b) => b.kind === "links");
  return at < 0 ? [...blocks, ...links] : [...blocks.slice(0, at), ...links, ...blocks.slice(at + 1)];
}

export function draftOf(profile: Profile): ProfileDraft {
  const keep: ProfileDraft["keep"] = {};
  if (profile.status?.expiresAtMs !== undefined) keep.expiresAtMs = profile.status.expiresAtMs;
  // The page's state may be a reactive proxy: copied, so it crosses to the worker again.
  if (profile.blocks !== undefined) keep.blocks = JSON.parse(JSON.stringify(profile.blocks)) as ProfileBlock[];
  if (profile.layout !== undefined) keep.layout = profile.layout;
  if (profile.pictureShape !== undefined) keep.pictureShape = profile.pictureShape;
  return {
    displayName: profile.displayName,
    pronouns: profile.pronouns ?? "",
    bio: profile.bio ?? "",
    status: profile.status?.kind ?? "none",
    statusText: profile.status?.text ?? "",
    lifetimeMs: profile.status?.expiresAtMs === undefined ? 0 : null,
    accent: profile.accent ?? null,
    links: linksOf(profile.blocks).map((l) => l.url),
    keep
  };
}

export function profileOf(draft: ProfileDraft, nowMs: number): Profile {
  const profile: Profile = { displayName: draft.displayName.trim() };
  if (draft.bio.trim()) profile.bio = draft.bio.trim();
  if (draft.pronouns.trim()) profile.pronouns = draft.pronouns.trim();
  if (draft.accent !== null) profile.accent = draft.accent;
  const links = draft.links.map((l) => l.trim()).filter(Boolean);
  const blocks = withLinks(JSON.parse(JSON.stringify(draft.keep.blocks ?? [])) as ProfileBlock[], links);
  if (blocks.length > 0) profile.blocks = blocks;
  if (draft.keep.layout !== undefined) profile.layout = draft.keep.layout;
  if (draft.keep.pictureShape !== undefined) profile.pictureShape = draft.keep.pictureShape;
  if (draft.status !== "none") {
    const status: NonNullable<Profile["status"]> = { kind: draft.status };
    if (draft.statusText.trim()) status.text = draft.statusText.trim();
    const expires = draft.lifetimeMs === null ? draft.keep.expiresAtMs : draft.lifetimeMs > 0 ? nowMs + draft.lifetimeMs : undefined;
    if (expires !== undefined) status.expiresAtMs = expires;
    profile.status = status;
  }
  return profile;
}

const bytes = (s: string) => new TextEncoder().encode(s.trim()).length;

/** `#rrggbb` of an accent, for a colour input. */
export const accentHex = (accent: number): string => `#${accent.toString(16).padStart(6, "0")}`;
export const accentOfHex = (hex: string): number | null => (/^#[0-9a-f]{6}$/i.test(hex) ? Number.parseInt(hex.slice(1), 16) : null);

/** The first field over the core's bound: name 1 to 64 characters, bio 190 bytes, pronouns 32, status 64. */
export function profileProblem(draft: ProfileDraft): "name" | "bio" | "pronouns" | "status" | null {
  const name = [...draft.displayName.trim()].length;
  if (name < 1 || name > 64) return "name";
  if (bytes(draft.bio) > 190) return "bio";
  if (bytes(draft.pronouns) > 32) return "pronouns";
  if (bytes(draft.statusText) > 64) return "status";
  return null;
}

/** Why the core may have refused a link: not plain https (no user name), or over 128 bytes. Words its error. */
export const linkProblem = (draft: ProfileDraft): boolean => draft.links.some((l) => l.trim() !== "" && (!safeProfileUrl(l.trim()) || bytes(l) > 128));

/** The name is written very large; long ones are set smaller, down to a little over half. */
export const nameFit = (name: string): number => Math.min(1, Math.max(0.55, 12 / Math.max(1, [...name].length)));
