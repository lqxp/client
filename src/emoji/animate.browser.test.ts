// The 9.7 MB animation set: never in the first load, then exactly one full download once the
// app is idle and a conversation is open, with no emoji on screen (so the server cannot learn when a first emoji is shown).
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chromium, type Browser } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let origin = "";

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  origin = new URL(url).origin;
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

test("one full download at idle with no emoji on screen, none in the first load", async () => {
  if (!browser) throw new Error("no browser");
  const page = await (await browser.newContext()).newPage();
  const bundles: number[] = [];
  let loadedAt = Infinity;
  page.on("request", (r) => {
    // Dev server: "?import&url" is the module that names the file; the file itself has no query.
    if (/noto-animated\.bin$/.test(r.url())) bundles.push(Date.now());
  });
  page.on("load", () => {
    loadedAt = Date.now();
  });
  await page.goto(`${origin}/#/screens/app-group-chat`);
  await page.locator("[data-group-header]").waitFor();
  expect(await page.locator("span.emoji").count()).toBe(0);
  const end = Date.now() + 30_000;
  while (bundles.length === 0 && Date.now() < end) await page.waitForTimeout(250);
  await page.waitForTimeout(3000);
  expect(bundles.length).toBe(1);
  expect(bundles[0]).toBeGreaterThanOrEqual(loadedAt);
  expect(await page.locator("span.emoji").count()).toBe(0);
}, 60_000);

test("nothing of it for a page where no conversation was opened", async () => {
  if (!browser) throw new Error("no browser");
  const page = await (await browser.newContext()).newPage();
  let bundles = 0;
  page.on("request", (r) => void (/noto-animated\.bin$/.test(r.url()) && bundles++));
  await page.goto(`${origin}/#/screens/app-chats`);
  await page.waitForTimeout(12_000);
  expect(bundles).toBe(0);
}, 60_000);

test("the emoji font is fetched at the same idle time, with no emoji on screen", async () => {
  if (!browser) throw new Error("no browser");
  const page = await (await browser.newContext()).newPage();
  const fonts: string[] = [];
  page.on("request", (r) => {
    if (/noto-color-emoji[\w-]*\.woff2$/.test(r.url())) fonts.push(r.url());
  });
  await page.goto(`${origin}/`);
  const end = Date.now() + 30_000;
  while (fonts.length === 0 && Date.now() < end) await page.waitForTimeout(250);
  await page.waitForTimeout(3000);
  expect(fonts.length).toBe(1);
  expect(await page.locator("span.emoji").count()).toBe(0);
}, 60_000);
