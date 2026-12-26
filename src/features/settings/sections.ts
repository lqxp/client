/** The settings pages, their look in the list, and the search over every row. */
import { adminPanelSettings, devices, info, lock, mic, notifications, palette, person, workspacePremium } from "@/ui/icons/symbols";
import { v1Scope } from "@/config/v1Scope";
import { translateIn } from "@/composables/useI18n";
import type { SymbolPaths } from "@/ui/icons/symbols";
import { SECTION_IDS, shownRows } from "./settingsTree";

/** A page of the settings (S/settings), then badges and server admin. */
export const PAGE_IDS = ["profile", "appearance", "calls", "privacy", "notifications", "devices", "about", "badges", "admin"] as const;
export type PageId = (typeof PAGE_IDS)[number];

/** The page and the subject that hold a row of the tree; rows that only state a fact have none. */
const at = (page: PageId, subject: string, rows: string) => rows.split(" ").map((row) => [row, { page, subject }] as const);
export const PLACES: Readonly<Record<string, { readonly page: PageId; readonly subject: string } | undefined>> = Object.fromEntries([
  ...at("profile", "", "PR01 PR03 PR04 PR05 PR06 PR09 SE75"),
  ...at("profile", "code", "PR12 CT05 SE11"),
  ...at("profile", "accounts", "DV12 NW13"),
  ...at("profile", "password", "SE73"),
  ...at("profile", "delete", "PR15"),
  ...at("profile", "logout", "SE74 BK09"),
  ...at("badges", "", "PR11"),
  ...at("appearance", "theme", "AP01 AP02 AP05 AP06 AC02"),
  ...at("appearance", "colour", "AP03 AP08"),
  ...at("appearance", "text", "AP20 AP30"),
  ...at("appearance", "bubbles", "AP10 AP11 AP13 AP22 AC01"),
  ...at("appearance", "wall", "AP15"),
  ...at("calls", "voice", "CL23"),
  ...at("privacy", "level", "SE80"),
  ...at("privacy", "friend", "SE20 SE22"),
  ...at("privacy", "stay", "CM01"),
  ...at("privacy", "lock", "SE30 SE32 SE33 SE36"),
  ...at("privacy", "verify", "SE60 SE61"),
  ...at("notifications", "show", "NO01 NO02 NO03"),
  ...at("devices", "devices", "DV01"),
  ...at("devices", "words", "BK01 BK02"),
  ...at("devices", "kept", "CM27"),
  ...at("devices", "download", "CM20"),
  ...at("about", "version", "AB01 AB02"),
  ...at("about", "dev", "AB10 SE82 SE83 SE84 NW12 DE05 DE13"),
]);

export const SECTION_LOOK: Readonly<Record<PageId, { icon: SymbolPaths; sheet: string }>> = {
  profile: { icon: person, sheet: "chat" },
  appearance: { icon: palette, sheet: "steel" },
  calls: { icon: mic, sheet: "red" },
  privacy: { icon: lock, sheet: "green" },
  notifications: { icon: notifications, sheet: "gold" },
  devices: { icon: devices, sheet: "olive" },
  about: { icon: info, sheet: "blue" },
  badges: { icon: workspacePremium, sheet: "slate" },
  admin: { icon: adminPanelSettings, sheet: "slate" },
};

/** The pages listed: badges and server admin only in the wider scope. */
export const shownPages = (admin: boolean): readonly PageId[] => PAGE_IDS.filter((id) => (id !== "badges" && id !== "admin") || (v1Scope.accountBadges && (id !== "admin" || admin)));

export const isPageId = (value: string): value is PageId => PAGE_IDS.some((id) => id === value) && ((value !== "badges" && value !== "admin") || v1Scope.accountBadges);

export interface SettingsHit {
  readonly row: string;
  readonly page: PageId;
  readonly subject: string;
  readonly label: string;
}

const hintIn = (locale: string, id: string) => {
  const hint = translateIn(locale, `prefs.hint.${id}`);
  return hint === `prefs.hint.${id}` ? "" : hint;
};

/** Folds case and accents, so "theme" finds "Thème" and "ker" finds "Kêr". */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Rows whose label, hint or section, in any UI language, holds every word of the query (DESIGN-SPEC 6.7). */
export function searchSettings(query: string, t: (key: string) => string, developer: boolean, languages: readonly string[]): SettingsHit[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const hits: SettingsHit[] = [];
  for (const section of SECTION_IDS) {
    if (section === "developer" && !developer) continue;
    for (const { id } of shownRows(section)) {
      const place = PLACES[id];
      if (!place) continue;
      const label = t(`prefs.row.${id}`);
      const text = fold(languages.map((l) => `${translateIn(l, `prefs.row.${id}`)} ${hintIn(l, id)} ${translateIn(l, `prefs.section.${section}`)} ${translateIn(l, `prefs.section.${place.page}`)}`).join(" "));
      if (words.every((w) => text.includes(w))) hits.push({ row: id, ...place, label });
    }
  }
  return hits.slice(0, 50);
}
