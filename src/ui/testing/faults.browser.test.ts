// Faults of the approved pages, each in a real browser at a phone's size.
// Run: bun test src/ui/testing/faults.browser.test.ts
import type * as Session from "@/qxp2/store/session";
import type * as Fake from "./fakeWorker";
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

async function open(screen: string, reducedMotion: "reduce" | "no-preference" = "reduce"): Promise<Page> {
  if (!browser) throw new Error("no browser");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US", reducedMotion });
  const page = await context.newPage();
  await page.goto(`${origin}/#/screens/${screen}`);
  await page.waitForSelector("[data-screen] > *", { timeout: 60_000 });
  // Some screens do their own steps first (the arrival): the page they leave has a field too.
  await page.waitForFunction(() => document.documentElement.dataset["steps"] !== "running", undefined, { timeout: 30_000 });
  await page.waitForFunction(() => !document.querySelector('[class*="-leave-active"]'), undefined, { timeout: 10_000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Tab until `selector` holds the focus. */
async function tabTo(page: Page, selector: string): Promise<void> {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return;
  }
  throw new Error(`Tab never reaches ${selector}`);
}
/** The outline of the focused element, or of the box around it that draws its ring. */
const outline = (page: Page, selector: string): Promise<string> => page.evaluate((s) => getComputedStyle(document.activeElement!.closest(s)!).outlineStyle, selector);

test("forwarding: the Send button is on screen, without a scroll or a pull", async () => {
  const page = await open("forward-populated");
  await page.locator("[data-forward-target]").first().click();
  await page.waitForTimeout(300);
  const box = await page.locator("[data-forward-send]").boundingBox();
  expect(box && box.y + box.height).toBeLessThanOrEqual(844);
  await page.context().close();
}, 60_000);

for (const [screen, field, ring] of [
  ["conversation", "textarea.composer__input", ".composer__field"],
  ["arrival-name", "input.big-field__input", ".big-field"],
] as const) {
  test(`${screen}: the field shows its focus to Tab, not to a finger`, async () => {
    const page = await open(screen);
    await page.locator(field).first().click();
    expect(await outline(page, ring)).toBe("none");
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await tabTo(page, field);
    expect(await outline(page, ring)).toBe("solid");
    await page.context().close();
  }, 60_000);
}

test("Add a link shows its focus", async () => {
  const page = await open("settings-profile");
  await tabTo(page, "[data-profile-link-add]");
  expect(await outline(page, "[data-profile-link-add]")).toBe("solid");
  await page.context().close();
}, 60_000);

test("the status tab's name holds the words it shows", async () => {
  // With movement: the long status is written twice for its pass.
  const page = await open("settings-profile", "no-preference");
  const tab = page.locator("button.status-tab__tab").first();
  const [name, words] = await tab.evaluate((el) => [el.getAttribute("aria-label") ?? "", el.textContent?.trim() ?? ""]);
  expect(words).not.toBe("");
  expect(name.toLowerCase()).toContain(words.toLowerCase());
  await page.context().close();
}, 60_000);

test("a hint on a coloured sheet reads at 4.5:1", async () => {
  const page = await open("chats");
  const ratio = await page.evaluate(async () => {
    await import(/* @vite-ignore */ String("/src/features/settings/SettingsPane.vue"));
    const sheet = document.body.appendChild(document.createElement("div"));
    sheet.dataset["sheet"] = "olive";
    sheet.innerHTML = '<p class="settings-block__hint">x</p>';
    const paint = document.createElement("canvas").getContext("2d")!;
    const lum = (css: string): number => {
      paint.fillStyle = css;
      paint.fillRect(0, 0, 1, 1);
      return [...paint.getImageData(0, 0, 1, 1).data.slice(0, 3)].reduce((sum, v, i) => sum + (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!, 0);
    };
    const [a, b] = [lum(getComputedStyle(sheet.firstElementChild!).color), lum(getComputedStyle(sheet).backgroundColor)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
  await page.context().close();
}, 60_000);

test("edited under a thread and reactions stays 24 px to press", async () => {
  const page = await open("chat-edited");
  const covered = await page.locator(".bubble__edited").evaluateAll((all) =>
    all.flatMap((el) => {
      const r = el.getBoundingClientRect();
      return [0.5, r.height - 0.5].filter((y) => document.elementFromPoint(r.x + r.width / 2, r.y + y) !== el).map((y) => `${el.closest("article")?.getAttribute("aria-label")} at ${y} of ${r.height}`);
    })
  );
  expect(covered).toEqual([]);
  await page.context().close();
}, 60_000);

test("while the server has not said, Settings claims nothing about the recovery words", async () => {
  const page = await open("settings-backups");
  const status = page.locator("[data-backup-status]");
  await status.waitFor();
  expect(await page.locator("[data-recovery-unknown]").count()).toBe(0);
  // The worker's next answer says it does not know.
  await page.evaluate(async () => {
    const [store, fake] = ["/src/qxp2/store/session.ts", "/src/ui/testing/fakeWorker.ts"];
    const { session } = (await import(/* @vite-ignore */ store)) as typeof Session;
    const { useFakeWorker } = (await import(/* @vite-ignore */ fake)) as typeof Fake;
    useFakeWorker({ snapshot: { ...JSON.parse(JSON.stringify(session.state.snapshot)), recoveryUnknown: true } });
    await session.refresh();
  });
  await page.locator("[data-recovery-unknown]").waitFor({ timeout: 5_000 });
  await page.context().close();
}, 60_000);

test("the privacy profile to choose: each way applies its own", async () => {
  const page = await open("profile-choice");
  await page.locator("[data-profile-standard]").waitFor();
  await page.evaluate(async () => {
    const path = "/src/ui/testing/fakeWorker.ts";
    const { useFakeWorker, settingsAnswers } = (await import(/* @vite-ignore */ path)) as typeof Fake;
    const view: unknown = Reflect.apply(settingsAnswers()["settings.get"] as () => unknown, undefined, []);
    const asked: unknown[] = [];
    Reflect.set(window, "__asked", asked);
    const store = "/src/qxp2/store/session.ts";
    const { session } = (await import(/* @vite-ignore */ store)) as typeof Session;
    useFakeWorker({ snapshot: JSON.parse(JSON.stringify(session.state.snapshot)) as unknown, "settings.applyProfile": (request: { profile: string }) => (asked.push(request.profile), view) });
  });
  await page.locator("[data-profile-maximum]").click();
  await page.locator("[data-profile-standard]").click();
  await page.waitForFunction(() => (Reflect.get(window, "__asked") as unknown[]).length === 2, undefined, { timeout: 5_000 });
  expect(await page.evaluate(() => Reflect.get(window, "__asked") as string[])).toEqual(["maximum", "standard"]);
  await page.context().close();
}, 60_000);

test("replacing the recovery words draws replacing ones, never a first list", async () => {
  const page = await open("settings-backups");
  await page.locator("[data-recovery-replace]").waitFor();
  await page.evaluate(async () => {
    const path = "/src/ui/testing/fakeWorker.ts";
    const { useFakeWorker } = (await import(/* @vite-ignore */ path)) as typeof Fake;
    const asked: string[] = [];
    Reflect.set(window, "__asked", asked);
    const words = { words: Array.from({ length: 24 }, () => "abandon"), confirm: [1, 5, 9] };
    useFakeWorker({ "recovery.replace": () => (asked.push("replace"), words), "recovery.generate": () => (asked.push("generate"), words) });
  });
  await page.locator("[data-recovery-replace]").click();
  await page.evaluate(() => (location.hash = "#/screens/recovery-words-loading"));
  await page.locator("[data-recovery-words]").waitFor({ timeout: 5_000 });
  expect(await page.evaluate(() => Reflect.get(window, "__asked") as string[])).toEqual(["replace"]);
  await page.context().close();
}, 60_000);

const box = (page: Page, selector: string): Promise<{ width: number; height: number }> => page.locator(selector).first().evaluate((el) => ({ width: Math.round(el.getBoundingClientRect().width), height: Math.round(el.getBoundingClientRect().height) }));

test("add someone is a full page of bands, with the two group doors", async () => {
  const page = await open("add-someone");
  await page.locator("[data-add-page]").waitFor({ timeout: 5_000 });
  expect(await box(page, "[data-add-page]")).toEqual({ width: 390, height: 844 });
  expect(await page.locator("[data-add-page] [data-pile-open]").count()).toBe(4);
  expect(await page.locator("[data-add-group]").count()).toBe(2);
  await page.context().close();
}, 60_000);

test("a link pasted in the short-code field is taken as it is", async () => {
  const page = await open("add-someone");
  await page.locator('[data-add-page] [data-pile-open="code"]').click({ timeout: 5_000 });
  const link = "https://chat.example/#/join?invite=Vb7Qm2xT9pLr4Zc8Hn5Ws3";
  await page.locator('input[name="pile-code"]').fill(link);
  await page.waitForFunction(() => Reflect.get(window, "__joined") !== undefined, undefined, { timeout: 5_000 });
  expect(await page.evaluate(() => Reflect.get(window, "__joined") as string)).toBe(link);
  await page.context().close();
}, 60_000);

test("verifying on a phone: together first, then the eight words and the two answers", async () => {
  const page = await open("verify");
  await page.locator('[data-verify-way="together"] .qr-code').waitFor({ timeout: 5_000 });
  expect(await page.locator("[data-safety-words]").isVisible()).toBe(false);
  await page.locator('[data-verify-open="phone"]').click();
  expect(await page.locator("[data-safety-words] li").count()).toBe(8);
  expect(await page.locator("[data-safety-words]").isVisible()).toBe(true);
  expect((await page.locator("[data-safety-confirm]").innerText()).trim()).toBe("The same words");
  expect((await page.locator("[data-safety-deny]").innerText()).trim()).toBe("Different words");
  await page.context().close();
}, 60_000);

test("the privacy profile takes the whole page, Standard first, each with its sentences", async () => {
  const page = await open("profile-choice");
  const bands = page.locator("[data-profile]");
  await bands.first().waitFor({ timeout: 5_000 });
  expect(await bands.evaluateAll((all) => all.map((el) => el.getAttribute("data-profile")))).toEqual(["standard", "maximum"]);
  expect(Math.round(await bands.last().evaluate((el) => el.getBoundingClientRect().bottom))).toBe(844);
  expect(await bands.first().innerText()).toContain("3 seconds at most");
  expect(await bands.last().innerText()).toContain("2 to 20 seconds");
  await page.context().close();
}, 60_000);
