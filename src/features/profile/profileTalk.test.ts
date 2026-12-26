/**
 * The profile told as a conversation: what the card writes and in what order.
 * Run: bun test src/features/profile/profileTalk.test.ts
 */
import "../../test-shim";
import { parseHtml, renderComponent, textOf } from "../../test-vue";
import { describe, expect, test } from "bun:test";
import { linkProblem, type ProfileDraft } from "./profileDraft";
import { distinctColours } from "./pictureColours";
import { searchSettings } from "@/features/settings/sections";
import { loadAllLocales, translateIn } from "@/composables/useI18n";
import { SETTINGS_TREE, shownRows } from "@/features/settings/settingsTree";

await loadAllLocales();

const base = {
  displayName: "Ana Morel",
  pronouns: "she/her",
  description: "Calls and **coffee**",
  customStatus: "Heads down",
  links: [
    { label: "", url: "https://ana.example" },
    { label: "", url: "javascript:alert(1)" },
  ],
  avatarSrc: "",
  bannerSrc: "",
  accent: "blue",
  badges: [],
  activity: null,
  verified: false,
};

async function card(extra: Record<string, unknown> = {}): Promise<string> {
  const { default: ProfileCard } = await import("./ProfileCard.vue");
  return renderComponent(ProfileCard, { profile: { ...base, ...extra } });
}
const attr = (el: { attrs: [string, string][] } | undefined, name: string): string | undefined => el?.attrs.find(([n]) => n === name)?.[1];

describe("ProfileCard, a profile told as a conversation", () => {
  test("the name is written once and the status is on its tab above it, not a thought", async () => {
    const html = await card();
    expect(html).not.toContain("pf__thought");
    expect(html.indexOf("status-tab__tab")).toBeGreaterThan(-1);
    expect(html.indexOf("status-tab__tab")).toBeLessThan(html.indexOf("profile-card__name"));
    expect((await textOf(html)).split("Ana Morel").length - 1).toBe(1);
  });

  test("under the top: the description in plain text, then the blocks; nothing is a bubble", async () => {
    const html = await card();
    expect(html).not.toContain("bubble");
    expect(html.indexOf("profile-card__description")).toBeLessThan(html.indexOf("data-profile-blocks"));
    expect((await parseHtml(html, "[data-profile-blocks] [data-profile-link]")).length).toBe(2);
    expect((await parseHtml(html, "[data-profile-blocks] .profile-card__description")).length).toBe(0);
  });

  test("text of the owner takes its own direction", async () => {
    const html = await card();
    for (const selector of [".status-tab__line", ".profile-card__name-text", ".profile-card__description"]) {
      expect(attr((await parseHtml(html, selector))[0], "dir")).toBe("auto");
    }
  });

  test("only a safe link is a link; the other stays text", async () => {
    const html = await card();
    const anchors = await parseHtml(html, "[data-profile-link] a");
    expect(anchors.map((a) => attr(a, "href"))).toEqual(["https://ana.example/"]);
    expect(await textOf(html)).toContain("javascript:alert(1)");
  });

  test("the banner is a flat tone without a picture, and sharp over blurred with one", async () => {
    expect((await parseHtml(await card(), ".profile-card__banner")).length).toBe(1);
    expect((await parseHtml(await card(), ".profile-card__banner img")).length).toBe(0);
    expect((await parseHtml(await card({ bannerSrc: "blob:x" }), ".profile-card__banner img")).length).toBe(2);
  });

  test("the colour its owner chose tints the card, and only a colour", async () => {
    const tinted = await parseHtml(await card({ colour: 0x35586f }), ".profile-card");
    expect(attr(tinted[0], "style")).toContain("#35586f");
    const plain = await parseHtml(await card(), ".profile-card");
    expect(attr(plain[0], "style") ?? "").not.toContain("--_accent");
  });
});

describe("colours of our own pictures", () => {
  const fill = (rgb: readonly [number, number, number], n: number): number[] => Array.from({ length: n }, () => [...rgb, 255]).flat();

  test("most present first, greys and near-blacks left out", async () => {
    const { addPixels, emptyBins, topColours } = await import("./pictureColours");
    const bins = emptyBins();
    addPixels(bins, [...fill([200, 30, 30], 30), ...fill([20, 60, 200], 80), ...fill([128, 128, 128], 500), ...fill([10, 0, 0], 500)]);
    expect(topColours(bins)).toEqual(["#143cc8", "#c81e1e"]);
  });

  test("at most five", async () => {
    const { addPixels, emptyBins, topColours } = await import("./pictureColours");
    const bins = emptyBins();
    for (const c of [[220, 40, 40], [220, 160, 40], [160, 220, 40], [40, 220, 80], [40, 220, 220], [40, 80, 220], [200, 40, 220]] as const) addPixels(bins, fill(c, 40));
    expect(topColours(bins)).toHaveLength(5);
  });
});

describe("the editor's words for a refused link", () => {
  const draft = (links: string[]): ProfileDraft => ({ displayName: "a", pronouns: "", bio: "", status: "none", statusText: "", lifetimeMs: 0, accent: null, links, keep: {} });

  test("not https, with a user name, or over 128 bytes", () => {
    expect(linkProblem(draft(["https://a.example"]))).toBe(false);
    expect(linkProblem(draft([""]))).toBe(false);
    expect(linkProblem(draft(["http://a.example"]))).toBe(true);
    expect(linkProblem(draft(["https://me@a.example"]))).toBe(true);
    expect(linkProblem(draft([`https://a.example/${"x".repeat(128)}`]))).toBe(true);
  });
});

test("the picture is changed on the profile itself, not in a block of its own", () => {
  expect(SETTINGS_TREE.profile.find((row) => row.id === "PR01")?.how).toBe("profile");
});

describe("colours offered", () => {
  test("two a person cannot tell apart are offered once, the first kept", () => {
    expect(distinctColours(["#1f8a4c", "#22904f", "#c0392b", "#1f8a4c"])).toEqual(["#1f8a4c", "#c0392b"]);
    expect(distinctColours(["#2090ea", "#5c6670", "#10b981", "#f43f5e", "#f59e0b"])).toHaveLength(5);
  });
});

describe("the password and account deletion", () => {
  test("are on our own page, where the search leads (S/settings)", () => {
    expect(shownRows("profile").filter((r) => r.how === "account")).toEqual([]);
    expect(shownRows("privacy").map((r) => r.id)).toContain("PR15");
    const t = (key: string): string => translateIn("en", key);
    expect(searchSettings(t("prefs.row.PR15"), t, true, ["en"]).map((h) => h.page)).toEqual(["profile"]);
  });
});

describe("the verification row", () => {
  test("says verified in the reader's language", () => {
    for (const locale of ["fr", "es", "ru", "pl"]) expect(translateIn(locale, "qxp2.verified")).not.toBe(translateIn("en", "qxp2.verified"));
  });
});

test("a violet picture offers no violet", async () => {
  const { addPixels, emptyBins, topColours } = await import("./pictureColours");
  const bins = emptyBins();
  addPixels(bins, Array.from({ length: 40 }, () => [142, 45, 163, 255]).flat());
  expect(topColours(bins)).not.toContain("#8e2da3");
  expect(topColours(bins)).toHaveLength(1);
});
