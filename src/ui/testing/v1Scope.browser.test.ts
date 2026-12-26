// The v1 scope on the sheets whose content arrives from the core, in a real browser.
// Run: bun test src/ui/testing/v1Scope.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");

let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let origin = "";

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  origin = new URL(url).origin;
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

async function mount(screen: "contact" | "group" | "channel", shown: string[]): Promise<Page> {
  if (!browser) throw new Error("no browser");
  const page = await browser.newPage();
  page.setDefaultTimeout(15_000);
  await page.route("**/blank.html", (route) => route.fulfill({ contentType: "text/html", body: '<!doctype html><div id="root"></div>' }));
  await page.goto(`${origin}/blank.html`);
  await page.addScriptTag({ type: "module", url: `${origin}/src/ui/testing/v1Scope.entry.ts` });
  await page.waitForFunction(() => "v1" in window);
  await page.evaluate(([s, b]) => window.v1.mount(s, b), [screen, shown] as const);
  return page;
}

describe("D-257 sheets", () => {
  for (const screen of ["contact", "group"] as const) {
    test(`${screen}: a shown badge can be withdrawn, and no other can be shown`, async () => {
      const page = await mount(screen, ["early"]);
      await page.locator("[data-badge-choice]").waitFor();
      expect(await page.locator("[data-badge-choice] [data-badge]:not(img)").count()).toBe(1);
      await page.locator('[data-badge-choice] [data-badge="early"]').click();
      await page.locator("[data-badge-choice]").waitFor({ state: "detached" });
      expect(await page.evaluate(() => window.v1.calls)).toEqual([expect.objectContaining({ badge: "early", shown: false })]);
      await page.close();
    }, 60_000);

    test(`${screen}: with no badge shown there is no badge control`, async () => {
      const page = await mount(screen, []);
      await page.locator(screen === "group" ? "[data-member-sheet]" : "[role=dialog]").first().waitFor();
      await page.waitForTimeout(500);
      expect(await page.locator("[data-badge-choice]").count()).toBe(0);
      await page.close();
    }, 60_000);
  }

  test("a channel is created unlisted, with no listing switch", async () => {
    const page = await mount("channel", []);
    await page.locator("[data-channel-create-open]").click();
    await page.locator("[data-channel-name]").fill("News");
    expect(await page.locator('input[name="channel-listed"]').count()).toBe(0);
    await page.locator("[data-channel-create-submit]").click();
    await page.waitForFunction(() => window.v1.calls.length === 1);
    expect(await page.evaluate(() => window.v1.calls)).toEqual([expect.objectContaining({ op: "channel.create", name: "News", listed: false })]);
    await page.close();
  }, 60_000);
});
