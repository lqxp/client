// Rows the client does not do yet are hidden: no
// section page lists them and the search never offers them.
// Run: bun test src/features/settings/sections.test.ts
import { describe, expect, test } from "bun:test";
import { loadAllLocales, translateIn } from "@/composables/useI18n";
import { v1Scope, v1SettingVisible } from "@/config/v1Scope";
import { isPageId, searchSettings } from "./sections";
import { SECTION_IDS, SETTINGS_TREE, shownRows } from "./settingsTree";

await loadAllLocales();

describe("settings rows not built yet", () => {
  test("no section shows a row it cannot honour, and every section keeps one", () => {
    for (const id of SECTION_IDS) {
      expect(shownRows(id).filter((r) => r.how === "soon")).toEqual([]);
      expect(shownRows(id).length).toBeGreaterThan(0);
    }
  });

  test("the search never offers one", () => {
    const t = (key: string) => translateIn("en", key);
    const soon = SETTINGS_TREE.network.find((r) => r.how === "soon");
    expect(soon).toBeDefined();
    const label = t(`prefs.row.${soon?.id ?? ""}`);
    expect(searchSettings(label, t, true, ["en"]).map((h) => h.row)).not.toContain(soon?.id);
  });
});

describe("D-257 v1 settings boundary", () => {
  test("post-v1 rows and the badge page cannot be opened or searched", () => {
    expect(isPageId("badges")).toBe(false);
    expect(isPageId("admin")).toBe(false);
    for (const id of ["PR11"]) {
      expect(SECTION_IDS.some((section) => shownRows(section).some((row) => row.id === id))).toBe(false);
    }
    const t = (key: string) => translateIn("en", key);
    for (const label of ["Badges"]) {
      expect(searchSettings(label, t, true, ["en"])).toEqual([]);
    }
  });

  // These rows are not built yet, so no page lists them anyway: only the gate itself can be checked.
  test("the gate refuses the duress and directory rows, and lets them through once opened", () => {
    const rows = ["SE50", "SE51", "SE52", "SE57", "CT09", "CT10"];
    expect(rows.filter(v1SettingVisible)).toEqual([]);
    const before = { ...v1Scope };
    Object.assign(v1Scope, { destructiveDuress: true, kerDirectory: true });
    try {
      expect(rows.filter(v1SettingVisible)).toEqual(rows);
    } finally {
      Object.assign(v1Scope, before);
    }
  });

  test("quick lock, automatic lock and cryptographic verification rows stay", () => {
    expect(shownRows("privacy").some((row) => row.id === "SE32")).toBe(true);
    expect(shownRows("privacy").some((row) => row.id === "SE60")).toBe(true);
    expect(shownRows("privacy").some((row) => row.id === "SE61")).toBe(true);
    expect(shownRows("privacy").some((row) => row.id === "SE33")).toBe(true);
  });
});

describe("what a browser cannot do is said, not hidden", () => {
  test("the privacy page says screenshots cannot be blocked here (O08)", () => {
    expect(shownRows("privacy").find((r) => r.id === "SE40")?.how).toBe("info");
    for (const locale of ["fr", "es", "ru", "pl"]) {
      expect(translateIn(locale, "prefs.hint.SE40")).not.toBe(translateIn("en", "prefs.hint.SE40"));
    }
    expect(translateIn("en", "prefs.hint.SE40")).toContain("cannot");
  });
});
