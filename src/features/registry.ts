import type { Component } from "vue";
import type { SymbolPaths } from "@/ui/icons/symbols";
import type { AppContent, GroupView } from "@/qxp2/protocol";
import type { ConversationSummary, MessageView } from "./chat/types";

/**
 * Seams of the chat UI that features fill without editing a shared file.
 * Each feature folder `src/features/<name>/` may hold a `feature.ts` that
 * exports `feature: FeatureModule` with `id` equal to `<name>`; `index.ts`
 * finds them all. Menus show entries by `order`, then `id`.
 */

export interface MessageActionContext {
  readonly conversationId: string;
  /** The group of the conversation; `null` in a one-to-one chat. */
  readonly group: GroupView | null;
  readonly message: MessageView;
}

/** An entry of a message's action menu (long press, hover, context menu). */
export interface MessageAction {
  readonly id: string;
  readonly order: number;
  /** i18n key, present in every locale. */
  readonly labelKey: string;
  readonly icon: SymbolPaths;
  available(ctx: MessageActionContext): boolean;
  run(ctx: MessageActionContext): void | Promise<void>;
}

export interface TrayContext {
  readonly conversationId: string;
  readonly group: GroupView | null;
}

/** An entry of the composer's attach tray. */
export interface ComposerTrayItem {
  readonly id: string;
  readonly order: number;
  readonly labelKey: string;
  readonly icon: SymbolPaths;
  available(ctx: TrayContext): boolean;
  run(ctx: TrayContext): void | Promise<void>;
}

/** A chip of the chat list. */
export interface ChatListFilter {
  readonly id: string;
  readonly order: number;
  readonly labelKey: string;
  matches(conversation: ConversationSummary): boolean;
}

/** A section of the settings, loaded when opened. */
export interface SettingsSection {
  readonly id: string;
  readonly order: number;
  readonly labelKey: string;
  readonly icon: SymbolPaths;
  readonly component: () => Promise<Component>;
}

/** How a bubble shows one content type of the core (`AppContent.type`). */
export interface ContentRenderer {
  readonly contentType: AppContent["type"];
  readonly component: () => Promise<Component>;
}

export interface FeatureModule {
  readonly id: string;
  readonly messageActions?: readonly MessageAction[];
  readonly composerTray?: readonly ComposerTrayItem[];
  readonly chatListFilters?: readonly ChatListFilter[];
  readonly settingsSections?: readonly SettingsSection[];
  readonly contentRenderers?: readonly ContentRenderer[];
}

export interface FeatureRegistry {
  readonly features: readonly FeatureModule[];
  readonly messageActions: readonly MessageAction[];
  readonly composerTray: readonly ComposerTrayItem[];
  readonly chatListFilters: readonly ChatListFilter[];
  readonly settingsSections: readonly SettingsSection[];
  readonly renderers: ReadonlyMap<AppContent["type"], ContentRenderer>;
}

interface Ordered {
  readonly id: string;
  readonly order: number;
}

function ordered<T extends Ordered>(slot: string, lists: ReadonlyArray<readonly T[] | undefined>): readonly T[] {
  const all = lists.flatMap((list) => list ?? []);
  const ids = new Set<string>();
  for (const entry of all) {
    if (ids.has(entry.id)) throw new Error(`features: two ${slot} entries are named "${entry.id}"`);
    ids.add(entry.id);
  }
  return [...all].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * The registry of the modules found at `./<name>/feature.ts`. A wrong
 * folder name, or two entries with one id in a slot, fails at start, never
 * silently.
 */
export function collectFeatures(modules: Readonly<Record<string, FeatureModule>>): FeatureRegistry {
  const features: FeatureModule[] = [];
  for (const [path, feature] of Object.entries(modules)) {
    const folder = /^\.\/([a-z0-9-]+)\/feature\.ts$/.exec(path)?.[1];
    if (folder === undefined || folder !== feature.id) {
      throw new Error(`features: ${path} must export a feature with id "${folder ?? "?"}"`);
    }
    features.push(feature);
  }
  features.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const renderers = new Map<AppContent["type"], ContentRenderer>();
  for (const renderer of features.flatMap((f) => f.contentRenderers ?? [])) {
    if (renderers.has(renderer.contentType)) {
      throw new Error(`features: two renderers for content "${renderer.contentType}"`);
    }
    renderers.set(renderer.contentType, renderer);
  }
  return {
    features,
    messageActions: ordered("message action", features.map((f) => f.messageActions)),
    composerTray: ordered("composer tray", features.map((f) => f.composerTray)),
    chatListFilters: ordered("chat list filter", features.map((f) => f.chatListFilters)),
    settingsSections: ordered("settings section", features.map((f) => f.settingsSections)),
    renderers
  };
}
