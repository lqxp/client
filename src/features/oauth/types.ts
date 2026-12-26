/** What the "Sign in with QxChat" pages and Connected apps show. */
import type { Accent } from "@/features/chat/types";
import type { Claim } from "./api";

/** The app asking: its name and the host its registered redirect points to. */
export interface OAuthApp {
  readonly name: string;
  readonly host: string;
}

/** The account that signs in, with the values each profile claim would give. */
export interface OAuthAccount {
  readonly name: string;
  readonly handle: string;
  /** A local `blob:` or `data:` URL, "" for initials. */
  readonly avatarSrc: string;
  readonly accent: Accent;
  readonly pronouns: string;
}

export interface ConnectedApp {
  readonly id: string;
  readonly name: string;
  readonly claims: readonly Claim[];
  readonly createdDay: number;
  readonly lastUsedWeek: number;
}

/** Where the app stands in the public, witnessed app log. */
export interface RegistryEntry {
  /** Display date of the first log entry. */
  readonly since: string;
  readonly witnesses: number;
}
