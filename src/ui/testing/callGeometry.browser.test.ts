import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";
import { auditScreen, summarize, type A11yReport } from "../../../scripts/a11y.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
const REQUIRED_CALL_SCREENS = [
  "call-one",
  "share-sheet-switch",
  "share-sheet-live",
  "share-banner",
  "share-banner-lowered",
  "share-presenter",
  "share-viewer-zoomed",
  "share-problem-denied",
  "share-reconnecting",
  "share-poor",
  "call-speaker",
  "call-one-moved",
  "call-one-top-end",
  "call-one-bottom-start",
];
const DESKTOP = { width: 1440, height: 900 };
const VIEWPORTS = [DESKTOP, { width: 390, height: 844 }, { width: 320, height: 700 }];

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

async function settleRequests(page: Page): Promise<void> {
  let seen = -1;
  for (let attempt = 0; attempt < 40; attempt++) {
    const count = await page.evaluate(() => performance.getEntriesByType("resource").length);
    if (count === seen) return;
    seen = count;
    await page.waitForTimeout(250);
  }
}

function clippedText(): string[] {
  const problems: string[] = [];
  for (const element of document.querySelectorAll<HTMLElement>("[data-screen] *")) {
    if (!element.getClientRects().length || !element.textContent?.trim() || element.clientWidth <= 1 || element.closest(".m3-visually-hidden")) continue;
    const style = getComputedStyle(element);
    if (style.overflowX !== "hidden" && style.overflowX !== "clip") continue;
    if (element.scrollWidth <= element.clientWidth + 1) continue;
    const hasEllipsis = style.textOverflow === "ellipsis" && !/flex|grid/.test(style.display);
    if (!hasEllipsis) {
      const children = [...element.children].map((child) => {
        const box = child.getBoundingClientRect();
        return `${child.tagName.toLowerCase()}.${child.className} ${Math.round(box.width)} px at ${Math.round(box.x)}`;
      });
      problems.push(`clipped without ellipsis: "${element.textContent.trim().slice(0, 40)}" (${element.tagName.toLowerCase()}.${element.className}; ${element.scrollWidth}>${element.clientWidth}; ${children.join(", ")})`);
    }
  }
  return problems;
}

function callGeometry(): string[] {
  const problems: string[] = [];
  const tiles = [...document.querySelectorAll<HTMLElement>("[data-screen] [data-call-tile]")].filter((tile) => tile.getClientRects().length);
  tiles.forEach((first, index) => {
    const firstBox = first.getBoundingClientRect();
    for (const second of tiles.slice(index + 1)) {
      const secondBox = second.getBoundingClientRect();
      if (Math.min(firstBox.right, secondBox.right) - Math.max(firstBox.left, secondBox.left) > 1 && Math.min(firstBox.bottom, secondBox.bottom) - Math.max(firstBox.top, secondBox.top) > 1) {
        problems.push(`call tile ${first.dataset.callTile} overlaps ${second.dataset.callTile}`);
      }
    }
  });
  for (const tile of tiles) {
    const face = tile.querySelector(".call-tile__avatar")?.getBoundingClientRect();
    if (!face) continue;
    for (const chip of tile.querySelectorAll(".call-tile__name, .call-tile__flag, .call-tile__marks > *")) {
      const box = chip.getBoundingClientRect();
      const width = Math.min(face.right, box.right) - Math.max(face.left, box.left);
      const height = Math.min(face.bottom, box.bottom) - Math.max(face.top, box.top);
      if (box.width && width > 1 && height > 1) {
        problems.push(`a label covers the avatar of ${tile.dataset.callTile} by ${Math.ceil(width)}x${Math.ceil(height)} px (avatar ${Math.round(face.width)}x${Math.round(face.height)}, tile ${Math.round(tile.getBoundingClientRect().height)} px high)`);
      }
    }
  }
  return problems;
}

describe("call screen geometry", () => {
  test("labels stay off avatars and zoomed media does not clip tile text", async () => {
    if (!browser) throw new Error("no browser");
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: DESKTOP });
    const problems: string[] = [];
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.startsWith(origin.replace("http", "ws"))) return route.continue();
      problems.push(`foreign request: ${url}`);
      return route.abort();
    });
    await context.addInitScript(() => localStorage.setItem("qxchat2:locale", "en"));
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
    const report: A11yReport = { violations: [], smallTargets: [], audits: 0, requests: [] };
    await page.goto(`${origin}/#/screens/-`);
    const listed = await page.locator("[data-screen-missing]").innerText({ timeout: 60_000 });
    const callScreens = (listed.split(": ")[1] ?? "").split(", ").filter((name) => name.startsWith("call-") || name.startsWith("share-"));
    for (const name of REQUIRED_CALL_SCREENS) expect(callScreens).toContain(name);
    for (const name of callScreens) {
      await page.goto(`${origin}/#/screens/${name}`);
      await page.waitForSelector("[data-screen] > *", { timeout: 60_000 });
      await settleRequests(page);
      await page.evaluate(() => document.fonts.ready);
      await auditScreen(page, name, report);
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        // The faces are placed from the size read after the layout: the page as it is painted.
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (const problem of await page.evaluate(callGeometry)) problems.push(`${name} at ${viewport.width} px: ${problem}`);
        for (const problem of await page.evaluate(clippedText)) problems.push(`${name} at ${viewport.width} px: ${problem}`);
      }
    }
    await context.close();
    console.log(`call geometry: ${callScreens.length} screens, ${report.audits} axe audits`);
    expect(report.audits).toBe(callScreens.length * 4);
    expect(summarize(report.violations)).toEqual([]);
    expect(report.requests).toEqual([]);
    expect(problems).toEqual([]);
  }, 300_000);
});
