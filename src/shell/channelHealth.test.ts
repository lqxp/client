// Every channel health has a chip, a banner when posts are held back, and
// its texts in the five languages; the banner renders the role and action
// its state needs.
// Run: bun test src/shell/channelHealth.test.ts
import "../test-shim";
import { parseHtml, renderComponent, textOf } from "../test-vue";
import { describe, expect, test } from "bun:test";
import en from "@/i18n/en.json";
import fr from "@/i18n/fr.json";
import es from "@/i18n/es.json";
import ru from "@/i18n/ru.json";
import pl from "@/i18n/pl.json";
import type { ChannelHealth } from "@/qxp2/protocol";
import { healthBanner, healthChip } from "./channelHealth";

const ALL: readonly ChannelHealth[] = ["ok", "awaitingWitnesses", "withheld", "notWitnessed", "splitView"];

function lookup(tree: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((node, part) => (node !== null && typeof node === "object" ? Reflect.get(node, part) : undefined), tree);
}

function shape(health: ChannelHealth) {
  const banner = healthBanner(health);
  return banner && { tone: banner.tone, role: banner.role, readAgain: banner.readAgain };
}

describe("channel health", () => {
  test("a healthy channel shows a verified chip and no banner", () => {
    expect(healthChip("ok").tone).toBe("ok");
    expect(healthBanner("ok")).toBeNull();
  });

  test("states the user must notice interrupt; those that resolve themselves wait", () => {
    expect(shape("splitView")).toEqual({ tone: "error", role: "alert", readAgain: true });
    expect(shape("notWitnessed")).toEqual({ tone: "error", role: "alert", readAgain: false });
    expect(shape("withheld")).toEqual({ tone: "warning", role: "status", readAgain: false });
    expect(shape("awaitingWitnesses")).toEqual({ tone: "info", role: "status", readAgain: false });
  });

  for (const [locale, tree] of Object.entries({ en, fr, es, ru, pl })) {
    test(`${locale}: every chip and banner text exists`, () => {
      const keys = ALL.flatMap((h) => {
        const banner = healthBanner(h);
        return [healthChip(h).label, ...(banner ? [banner.title, banner.help] : [])];
      });
      expect(keys.filter((k) => typeof lookup(tree, k) !== "string" || lookup(tree, k) === "")).toEqual([]);
      expect(typeof lookup(tree, "qxp2.alarm.kinds.channel-not-witnessed")).toBe("string");
    });
  }

  test("the banner renders nothing for a healthy channel", async () => {
    const { default: Banner } = await import("./ChannelHealthBanner.vue");
    expect(await textOf(await renderComponent(Banner, { health: "ok" }))).toBe("");
  });

  test("the not-witnessed banner is an alert without an action", async () => {
    const { default: Banner } = await import("./ChannelHealthBanner.vue");
    const html = await renderComponent(Banner, { health: "notWitnessed" });
    const root = (await parseHtml(html)).find((el) => el.tag === "div");
    expect(root?.attrs).toContainEqual(["role", "alert"]);
    expect(root?.attrs).toContainEqual(["data-channel-health", "notWitnessed"]);
    expect(html).not.toContain("<button");
    expect(await textOf(html)).toContain(en.shell.channel.health.notWitnessed.title);
  });

  test("the split-view banner offers to read the channel again", async () => {
    const { default: Banner } = await import("./ChannelHealthBanner.vue");
    const html = await renderComponent(Banner, { health: "splitView", busy: true });
    const button = (await parseHtml(html)).find((el) => el.tag === "button");
    expect(button?.attrs.some(([n]) => n === "disabled")).toBe(true);
    expect(await textOf(html)).toContain(en.shell.channel.readAgain);
  });
});
