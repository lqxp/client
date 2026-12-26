// The arrival pages in a real browser: the submit button looks off while a
// rule breaks but stays enabled; pressing it then says why on the status line
// the field points at (aria-invalid, aria-describedby) and moves the focus to
// the first refused field; the rule ticks while typing; and axe finds nothing
// serious or critical in the error state, in light and dark, at phone and
// desktop size. With ONBOARDING_SHOTS=<dir> the four error states are saved
// there as pictures.
// Run: bun test src/shell/onboarding.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";
import { auditScreen, BLOCKING, summarize, type A11yReport } from "../../scripts/a11y.mjs";

const CHROMIUM = process.env.CHROMIUM || undefined;
const SHOTS = process.env.ONBOARDING_SHOTS || "";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");

let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let page: Page;

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
  page = await browser.newPage({ locale: "en-US", reducedMotion: "reduce" });
  await page.goto(`${new URL(url).origin}/#/screens/onboarding`);
  await page.waitForSelector("[data-arrival-create]");
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

const invalid = () => page.$$eval("form [aria-invalid=true]", (els) => els.map((e) => e.getAttribute("name")));
const submit = () => page.locator("form [type=submit]");
/** Truly disabled, which aria-disabled is not: Playwright takes both for one. */
const off = () => submit().evaluate((el) => el instanceof HTMLButtonElement && el.disabled);
const press = () => submit().click({ force: true });
const focusedName = () => page.evaluate(() => document.activeElement?.getAttribute("name") ?? null);
const text = (name: string) => page.$eval(`[name=${name}]`, (el) => document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent);
/** The page asked for is alone: the one before has left. */
const at = (name: string) => page.waitForFunction((n) => [...document.querySelectorAll("[data-arrival]")].map((e) => e.getAttribute("data-arrival")).join() === n, name);

describe("onboarding rules", () => {
  test("the empty form keeps the button enabled; pressing it shows the error and focuses the field", async () => {
    await page.click("[data-arrival-create]");
    await page.click("[data-arrival-no-invitation]");
    await at("name");
    expect(await off()).toBe(false);
    expect(await submit().getAttribute("aria-disabled")).toBe("true");
    expect(await invalid()).toEqual([]);
    await press();
    expect(await invalid()).toEqual(["login"]);
    expect(await focusedName()).toBe("login");
    expect(await text("login")).toBe("At least 2 characters");
  });

  test("a 1-character login and one with a space are refused, then pass once corrected", async () => {
    await page.fill("[name=displayName]", "Ana");
    await page.fill("[name=login]", "a");
    expect(await invalid()).toEqual([]);
    await press();
    expect(await invalid()).toEqual(["login"]);
    expect(await text("login")).toBe("At least 2 characters");
    await page.fill("[name=login]", "a b");
    expect(await text("login")).toBe("No spaces");
    await page.fill("[name=login]", "ab");
    expect(await invalid()).toEqual([]);
    expect(await submit().getAttribute("aria-disabled")).toBe("false");
    await press();
    await at("password");
  });

  test("a short password: the rule ticks while typing, pressing the button focuses the password", async () => {
    const ticked = () => page.locator("#arrival-status.is-ok").count();
    await page.fill("[name=password]", "short");
    await page.fill("[name=confirm]", "short");
    expect(await off()).toBe(false);
    expect(await ticked()).toBe(0);
    await press();
    expect(await invalid()).toEqual(["password"]);
    expect(await focusedName()).toBe("password");
    await page.fill("[name=password]", "0123456789");
    await page.fill("[name=confirm]", "0123456789");
    expect(await ticked()).toBe(1);
    expect(await invalid()).toEqual([]);
    expect(await submit().getAttribute("aria-disabled")).toBe("false");
  });

  test("the recovery page also needs its 24 words", async () => {
    for (const from of ["password", "name"]) {
      await at(from);
      await page.click(".pile__back");
    }
    await at("welcome");
    await page.click("[data-arrival-login]");
    await at("login");
    await page.click("[data-arrival-forgot]");
    await at("words");
    expect(await off()).toBe(false);
    await page.fill("textarea[name=recoveryWords]", "one two");
    expect(await text("recoveryWords")).toBe("2 of 24");
    await press();
    expect(await invalid()).toContain("recoveryWords");
    expect(await text("recoveryWords")).toContain("Enter all 24 words");
  });

  test("axe: nothing serious or critical with errors showing, and the pictures", async () => {
    expect(await invalid()).toEqual(["recoveryWords"]);
    const report: A11yReport = { violations: [], smallTargets: [], audits: 0, requests: [] };
    await auditScreen(page, "onboarding-errors", report);
    if (SHOTS) {
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const [size, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1440, height: 900 }]] as const) {
          await page.setViewportSize(viewport);
          await page.waitForTimeout(300);
          // The page scrolls inside its own box: show its end, with the button.
          await submit().scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(SHOTS, `onboarding-errors-${scheme}-${size}.png`), animations: "disabled" });
        }
      }
      await page.emulateMedia({ colorScheme: null });
    }
    expect(report.audits).toBe(4);
    expect(summarize(report.violations.filter((v) => BLOCKING.has(v.impact ?? "")))).toEqual([]);
    expect(report.requests).toEqual([]);
  }, 120_000);
});
