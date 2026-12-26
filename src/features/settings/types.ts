import type { SymbolPaths } from "@/ui/icons/symbols";

/** One subject of a settings page: a bubble that waits at an edge, or the open one. */
export interface Subject {
  readonly id: string;
  readonly label: string;
  /** Its colour (`data-sheet`) while it waits, and `opened` on a phone when another. */
  readonly sheet: string;
  readonly opened?: string;
  /** Where it waits in a wide window. */
  readonly edge: "top" | "bottom";
  readonly icon?: SymbolPaths;
}

/** What the settings pages show, in, from the container or a fixture. */
export interface SettingsHomeView {
  readonly name: string;
  readonly handle: string;
  readonly avatar: string | null;
  readonly connected: boolean;
  /** Held badge ids, in the order they show. */
  readonly badges: readonly string[];
  readonly devices: number;
  readonly checkup: { readonly done: number; readonly total: number; readonly next: CheckupStep } | null;
  readonly developer: boolean;
  /** The colour of our picture (chatTint), for our own line and page. */
  readonly tint?: Readonly<Record<string, string>>;
  /** Last words of the last conversation, theirs and ours, shown on two lines of the list. */
  readonly theirs?: string;
  readonly ours?: string;
  /** Notifications of this device are on. */
  readonly notify?: boolean;
  readonly deviceNames?: readonly string[];
  readonly version?: string;
  /** Open reports when an operator key is loaded; null hides Server admin. */
  readonly admin: number | null;
}

export type CheckupStep = "lock" | "backup" | "verify" | "notifications" | "devices";

export type BadgeState = "shown" | "hidden" | "notHeld" | "reserved" | "automatic";

export interface BadgeCard {
  readonly id: string;
  readonly state: BadgeState;
  /** Chats it shows in, for "shown". */
  readonly shownIn: number;
}

/** Tabs of the server admin page. */
export const ADMIN_TABS = ["overview", "access", "badges", "reports", "audit"] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];
