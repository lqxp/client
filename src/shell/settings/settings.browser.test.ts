// The settings pages and the lock in a real browser, on the harness's screens.
// Run: bun test src/shell/settings/settings.browser.test.ts
import { afterAll, beforeAll, expect, test } from "bun:test";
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
  origin = new URL(server.resolvedUrls?.local[0] ?? "").origin;
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function open(screen: string, width = 390, text = "100%"): Promise<Page> {
  if (!browser) throw new Error("no browser");
  const context = await browser.newContext({ viewport: { width, height: 844 }, locale: "en-US", reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(`${origin}/#/screens/${screen}`);
  await page.locator(".app-frame, .lock").first().waitFor({ timeout: 30_000 });
  await page.addStyleTag({ content: `:root { font-size: ${text} !important; }` });
  return page;
}

test("the most this device keeps: the bar says it, and saves it once it is let go", async () => {
  const page = await open("settings-backups");
  await page.click("[data-subject=kept]");
  const bar = page.locator("[data-media-limit] input");
  expect(await bar.getAttribute("aria-valuetext")).toBe("500 MB");
  await bar.press("ArrowRight");
  await page.waitForFunction(() => Reflect.has(window, "sentDevice"));
  expect(await page.evaluate(() => Reflect.get(window, "sentDevice") as unknown)).toEqual({ notificationsEnabled: true, mediaCacheMb: 1000 });
  expect(await bar.getAttribute("aria-valuetext")).toBe("1 GB");
  await page.context().close();
}, 60_000);

test("erasing after wrong tries is asked first, and says that only the app keeps this limit", async () => {
  const page = await open("vault-passphrase");
  await page.click("[data-vault-more]");
  await page.click('[data-vault-erase] [data-value="5"]');
  expect(await page.locator("[data-vault-erase-ask]").innerText()).toContain("enforced by the app only");
  await page.context().close();
}, 60_000);

// The keyboard: 330 px of a 844 px phone, over a window that stays tall, as on an iPhone.
// Only the visual viewport is made smaller: main.ts does the rest, as in the app. The harness's frame has a height of its own.
const PAGES = [
  { name: "the lock", screen: "vault-locked", field: "[name=unlockPassphrase]", parts: ".lock__field, .lock__open" },
  { name: "a new passphrase", screen: "vault-first-passphrase", field: "[name=vaultPassphrase]", parts: "" },
  { name: "a refused passphrase", screen: "vault-wrong", field: "[name=vaultCurrentPassphrase]", parts: "" },
  { name: "the password", screen: "settings-profile", open: "[data-settings-password]", field: "input[type=password]", parts: "" },
  { name: "the end of the account", screen: "settings-profile", open: "[data-settings-delete]", field: "[name=deletePassword]", parts: "" },
  { name: "the 24 words", screen: "settings-backups", open: "[data-backup-restore-open]", field: "textarea", parts: "" },
  { name: "our own name", screen: "settings-profile", field: "[data-profile-editor] textarea", parts: "" },
  { name: "the search", screen: "settings", open: ".settings-home__head button", field: "[data-settings-search]", parts: "" },
];
for (const [size, width, text] of [["390 px", 390, "100%"], ["320 px", 320, "100%"], ["200 % text", 390, "200%"]] as const) {
  for (const { name, screen, open: press, field, parts } of PAGES) {
    test(`the on-screen keyboard never covers ${name} (${size})`, async () => {
      const page = await open(screen, width, text);
      if (press) await page.locator(press).first().click();
      const input = page.locator(field).first();
      await input.waitFor();
      await input.focus();
      await page.evaluate(() => {
        const frame = document.querySelector<HTMLElement>(".mock-chats, .app-frame");
        if (frame) frame.style.blockSize = "514px";
        Object.defineProperty(visualViewport, "height", { configurable: true, value: 514 });
        dispatchEvent(new Event("resize"));
      });
      // main.ts looks again, up to 800 ms after the focus.
      await page.waitForTimeout(900);
      // The field itself, at once; then its button, by a scroll inside the sheet or the page when there is no room for both.
      const hidden = (sel: string) => page.locator(sel).evaluateAll((all) => all.filter((el) => el.getClientRects().length).flatMap((el) => { const box = el.getBoundingClientRect(); return box.top >= -1 && box.bottom <= 514.5 && box.left >= -1 && box.right <= innerWidth + 1 ? [] : [`${el.className} ${box.left},${box.top} ${box.right},${box.bottom}`]; }));
      expect(await hidden(":focus")).toEqual([]);
      if (parts) expect(await hidden(parts)).toEqual([]);
      const submit = page.locator("form:has(:focus) [type=submit]");
      if (await submit.count()) {
        await submit.scrollIntoViewIfNeeded();
        expect(await hidden("form:has(:focus) [type=submit]")).toEqual([]);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, "height", { configurable: true, value: 844 });
        dispatchEvent(new Event("resize"));
      });
      expect(await input.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.context().close();
    }, 60_000);
  }
}

/** A wide window too: these two faults showed there. */
async function sized(screen: string, width: number, height: number, locale: string, text = "100%"): Promise<Page> {
  if (!browser) throw new Error("no browser");
  const context = await browser.newContext({ viewport: { width, height }, locale, reducedMotion: "reduce" });
  await context.addInitScript((l) => localStorage.setItem("qxchat2:locale", l), locale);
  const page = await context.newPage();
  await page.goto(`${origin}/#/screens/${screen}`);
  await page.locator(".app-frame").first().waitFor({ timeout: 30_000 });
  await page.addStyleTag({ content: `:root { font-size: ${text} !important; }` });
  return page;
}

test("Dark, Light and Automatic are written whole, in five languages, at 200 % text too", async () => {
  const cut: string[] = [];
  for (const locale of ["en", "fr", "es", "ru", "pl"]) {
    for (const [width, height, text] of [[1240, 860, "100%"], [1240, 860, "200%"], [390, 844, "200%"], [320, 844, "100%"]] as const) {
      const page = await sized("appearance", width, height, locale, text);
      await page.locator(".ap-theme .m3-choice__label").first().waitFor();
      cut.push(...(await page.locator(".ap-theme .m3-choice__label").evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent ?? ""))).map((word) => `${locale} ${width} ${text}: ${word}`));
      await page.context().close();
    }
  }
  expect(cut).toEqual([]);
}, 240_000);

test("our own name never stands across the banner's edge", async () => {
  for (const [width, height] of [[1240, 860], [2000, 1000], [390, 844]] as const) {
    const page = await sized("settings-profile", width, height, "en");
    await page.locator(".me-page .profile-card__name").waitFor();
    const gap = await page.evaluate(() => (document.querySelector(".me-page .profile-card__name") as HTMLElement).getBoundingClientRect().top - (document.querySelector(".me-page .banner-settings__preview") as HTMLElement).getBoundingClientRect().bottom);
    expect([width, gap >= -1]).toEqual([width, true]);
    await page.context().close();
  }
}, 90_000);
