// Every development screen (/screens/<name>, fixtures in screenFixtures.ts),
// checked for what axe cannot see (WCAG 2.2 AA):
// - keyboard: Tab walks the screen, every stop shows its focus, is on screen
//   and is not hidden; with a sheet open, Tab stays inside it (2.1.1, 2.4.7,
//   2.4.11);
// - text at 200 % (the Appearance text size, 1.4.4): no text cut off without
//   an ellipsis and no sideways scroll of the page, phone and desktop (1.4.10);
// - targets: no control smaller than 24 x 24 CSS px (2.5.8), inline
//   links in running text excepted as 2.5.8 allows.
// Run: bun test src/ui/testing/a11y.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
/** Screens to check, comma separated (all when unset): for a quick rerun of one. */
const ONLY = process.env.A11Y_SCREENS?.split(",").filter(Boolean);
const TABS = 30;
/** Where the states that fail are saved, to look at (unset: nowhere). */
const SHOTS = process.env.A11Y_SHOTS ?? "";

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

async function context(textSize = 100): Promise<BrowserContext> {
  if (!browser) throw new Error("no browser");
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((size) => {
    localStorage.setItem("qxchat2:locale", "en");
    localStorage.setItem("qxchat2:appearance", JSON.stringify({ textSize: size }));
  }, textSize);
  return ctx;
}

async function screens(page: Page): Promise<string[]> {
  await page.goto(`${origin}/#/screens/-`);
  const listed = await page.locator("[data-screen-missing]").innerText({ timeout: 60_000 });
  const names = (listed.split(": ")[1] ?? "").split(", ").filter(Boolean);
  return ONLY ? names.filter((n) => ONLY.includes(n)) : names;
}

async function open(page: Page, name: string): Promise<void> {
  await page.goto(`${origin}/#/screens/${name}`);
  await page.waitForSelector("[data-screen] > *", { timeout: 60_000 });
  // Some screens do their own steps first (ArrivalShots.vue): half-way, two pages cross and one reads as cut.
  await page.waitForFunction(() => document.documentElement.dataset["steps"] !== "running", undefined, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

/** Runs in the page: the focused element, whether its focus shows, where it is. */
function focusStop(): { label: string; body: boolean; shown: boolean; visible: boolean; trapped: boolean } {
  const el = (document.activeElement ?? document.body) as HTMLElement;
  const outlined = (node: Element): boolean => {
    const s = getComputedStyle(node);
    return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
  };
  let shown = outlined(el) || Boolean(el.closest(".m3-field"));
  const ring = el.querySelector(".m3-ring");
  if (!shown && ring) shown = outlined(ring);
  if (!shown) shown = [...(el.parentElement?.children ?? [])].some((n) => n !== el && outlined(n));
  for (let i = 0, up = el.parentElement; i < 3 && up && !shown; i++, up = up.parentElement) shown = outlined(up);
  // A dialog panel or backdrop that takes focus to be announced needs no ring.
  if (!shown && (el.getAttribute("role") === "dialog" || el.classList.contains("qx-modal-backdrop") || el.tabIndex === -1)) shown = true;
  const box = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const visible = el === document.body || (box.width > 0 && box.height > 0 && style.visibility !== "hidden" && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth && !el.closest("[aria-hidden=true]"));
  const modals = [...document.querySelectorAll<HTMLElement>("[aria-modal=true]")].filter((m) => m.getClientRects().length && !m.closest("[inert]"));
  const top = modals.at(-1);
  const trapped = !top || top.contains(el) || Boolean(top.closest(".qx-modal-backdrop")?.contains(el));
  const label = `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/)[0] : ""} "${(el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30)}"`;
  return { label, body: el === document.body, shown, visible, trapped };
}

/** Runs in the page: text cut off without an ellipsis, and a page wider than the window. */
function overflow(): string[] {
  const out: string[] = [];
  const doc = document.scrollingElement ?? document.documentElement;
  if (doc.scrollWidth > innerWidth + 1) out.push(`the page scrolls sideways: ${doc.scrollWidth} px in ${innerWidth}`);
  for (const el of document.querySelectorAll<HTMLElement>("[data-screen] *")) {
    if (!el.getClientRects().length || !el.textContent?.trim() || el.clientWidth <= 1 || el.closest(".m3-visually-hidden, pre, code, table, [data-scroll-x]")) continue;
    const style = getComputedStyle(el);
    if (style.overflowX !== "hidden" && style.overflowX !== "clip") continue;
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    const ellipsis = style.textOverflow === "ellipsis" && !/flex|grid/.test(style.display);
    if (!ellipsis) out.push(`cut: "${el.textContent.trim().slice(0, 30)}" (${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]})`);
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-screen] button, [data-screen] [role=button], [data-screen] label")) {
    if (!el.getClientRects().length || !el.textContent?.trim() || el.closest(".m3-visually-hidden")) continue;
    const style = getComputedStyle(el);
    if (style.overflowY !== "visible" && el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0) out.push(`text taller than its control: "${el.textContent.trim().slice(0, 30)}"`);
  }
  return out;
}

/** Runs in the page: visible controls under `px` in either side, inline links in a sentence excepted. */
function tinyTargets(px: number): string[] {
  const out: string[] = [];
  // Inline-level and set among the words of a paragraph (its block holds text of its own).
  const inSentence = (el: HTMLElement): boolean => {
    if (!getComputedStyle(el).display.startsWith("inline")) return false;
    let block = el.parentElement;
    while (block && getComputedStyle(block).display.startsWith("inline")) block = block.parentElement;
    const words = (node: Node): string => [...node.childNodes].map((n) => (n === el ? "" : n.nodeType === Node.TEXT_NODE ? (n.textContent ?? "") : n instanceof HTMLElement && getComputedStyle(n).display.startsWith("inline") ? words(n) : "")).join("");
    return Boolean(block && words(block).trim());
  };
  const controls = document.querySelectorAll<HTMLElement>("[data-screen] :is(button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=option], [role=checkbox], [role=switch], [role=radio], [role=menuitem], [role=slider])");
  for (const el of controls) {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0 || getComputedStyle(el).visibility === "hidden" || el.closest("[inert], [aria-hidden=true]")) continue;
    // 2.5.8 "Inline": a target in a sentence (a link, a spoiler) is limited by the line height.
    if (inSentence(el)) continue;
    // A native radio or checkbox inside its label: the label is the target.
    const label = el.closest("label");
    const target = label && el.matches("input") ? label.getBoundingClientRect() : box;
    if (target.width < px || target.height < px) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 24)}" ${Math.round(target.width)}x${Math.round(target.height)}`);
  }
  return out;
}

describe("development screens, beyond axe", () => {
  test("keyboard: every Tab stop shows its focus, is on screen, and stays in an open sheet", async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    const problems: string[] = [];
    const names = await screens(page);
    console.log(`keyboard: ${names.length} screens`);
    for (const name of names) {
      await open(page, name);
      // Start from the document, as a keyboard user arriving on the screen.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
      const modal = await page.evaluate(() => [...document.querySelectorAll("[aria-modal=true]")].some((m) => m.getClientRects().length));
      let stops = 0;
      for (let i = 0; i < TABS; i++) {
        await page.keyboard.press("Tab");
        const stop = await page.evaluate(focusStop);
        if (stop.body) continue;
        stops++;
        if (!stop.shown) problems.push(`${name}: no visible focus on ${stop.label}`);
        if (!stop.visible) problems.push(`${name}: focus on a hidden or off-screen control ${stop.label}`);
        if (modal && !stop.trapped) problems.push(`${name}: Tab left the open sheet to ${stop.label}`);
      }
      if (stops === 0 && !/loading|empty/.test(name)) problems.push(`${name}: Tab reaches nothing`);
    }
    await ctx.close();
    expect([...new Set(problems)]).toEqual([]);
  }, 1_800_000);

  test("a sheet or viewer opened from the keyboard takes the focus, keeps Tab inside and gives it back on Escape", async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    const problems: string[] = [];
    const opened: string[] = [];
    // Openers of the chat screen: the photo viewer, the emoji picker, the attach tray. (Search,
    // chat info and the profile are wired by the real ChatLayout only; they are ModalShell sheets,
    // as the chat list's below.)
    const openers = ["button.att-image-link", "button[aria-label='Emoji']", "button[aria-label='More to send']"];
    const layers = (): Promise<number> => page.evaluate(() => [...document.querySelectorAll("[aria-modal=true], [role=dialog]")].filter((m) => m.getClientRects().length && !m.closest("[inert]")).length);
    // Phone size: there the profile, search and chat info open as sheets (on a desktop, as panes).
    await page.setViewportSize({ width: 390, height: 844 });
    for (const name of ["conversation"]) {
      for (const selector of openers) {
        await open(page, name);
        const opener = page.locator(`[data-screen] ${selector}`).first();
        if (!(await opener.count())) {
          problems.push(`${name}: no ${selector}`);
          continue;
        }
        await opener.focus();
        const before = await layers();
        await page.keyboard.press("Enter");
        await page.waitForFunction((n) => [...document.querySelectorAll("[aria-modal=true], [role=dialog]")].filter((m) => m.getClientRects().length && !m.closest("[inert]")).length > n, before, { timeout: 3_000 }).catch(() => undefined);
        if ((await layers()) <= before) {
          problems.push(`${name}: ${selector} opened nothing`);
          continue;
        }
        await page.waitForTimeout(300);
        opened.push(selector);
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `a11y-focus-${selector.replace(/[^a-z]+/gi, "-").replace(/^-|-$/g, "")}-web.png`) });
        for (let i = 0; i < 12; i++) {
          const where = await page.evaluate(() => {
            const layers = [...document.querySelectorAll("[aria-modal=true], [role=dialog]")].filter((m) => m.getClientRects().length && !m.closest("[inert]"));
            const inside = layers.some((l) => l.contains(document.activeElement));
            const at = document.activeElement;
            return inside ? "" : `${at?.tagName.toLowerCase()}.${String(at?.className).split(" ")[0]} "${at?.getAttribute("aria-label") ?? ""}", layers ${layers.map((l) => l.getAttribute("aria-label") ?? l.className).join(" / ")}`;
          });
          if (where) {
            problems.push(`${name}: after ${selector}, focus outside the layer after ${i} Tab, on ${where}`);
            break;
          }
          await page.keyboard.press("Tab");
        }
        await page.keyboard.press("Escape");
        await page.waitForTimeout(600);
        const back = await opener.evaluate((el) => el === document.activeElement).catch(() => false);
        if (!back) problems.push(`${name}: focus not back on ${selector} after Escape (on ${await page.evaluate(focusStop).then((f) => f.label)})`);
      }
    }
    // A chat row's actions (Shift+F10; a sheet on a phone): Escape gives the focus back to the row.
    // (The harness wires no action to a sheet; ModalShell gives focus back the same way for each.)
    await open(page, "chatlist-menu");
    await page.keyboard.press("Escape");
    const row = page.locator("[data-screen] #conversation-ivan");
    await row.focus();
    await page.keyboard.press("Shift+F10");
    const actions = page.getByRole("menuitem", { name: "Nickname" }).or(page.locator("[aria-modal=true]").getByRole("button", { name: "Nickname" })).first();
    if (await actions.waitFor({ state: "visible", timeout: 3_000 }).then(() => true, () => false)) {
      opened.push("chat row actions");
      await page.waitForTimeout(400);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
      if (!(await row.evaluate((el) => el === document.activeElement))) problems.push(`chatlist-menu: focus not back on the row after its actions (on ${await page.evaluate(focusStop).then((f) => f.label)})`);
    } else problems.push(`chatlist-menu: Shift+F10 on a row opened no actions (focus ${await page.evaluate(focusStop).then((f) => f.label)})`);
    await ctx.close();
    console.log(`focus return: opened ${opened.join(", ")}`);
    expect(problems).toEqual([]);
  }, 300_000);

  test("text at 200 %: nothing cut off, no sideways scroll, phone and desktop", async () => {
    const ctx = await context(200);
    const page = await ctx.newPage();
    const problems: string[] = [];
    for (const name of await screens(page)) {
      await open(page, name);
      for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(100);
        const found = await page.evaluate(overflow);
        for (const p of found) problems.push(`${name} at ${size.width} px: ${p}`);
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `a11y-text200-${name}-${size.width}${found.length ? "-fail" : ""}-web.png`) });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    await ctx.close();
    expect([...new Set(problems)]).toEqual([]);
  }, 1_800_000);

  test("targets: no control under 24 x 24 px, phone and desktop", async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    const problems: string[] = [];
    for (const name of await screens(page)) {
      await open(page, name);
      for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(100);
        for (const p of await page.evaluate(tinyTargets, 24)) problems.push(`${name} at ${size.width} px: ${p}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    await ctx.close();
    expect([...new Set(problems)]).toEqual([]);
  }, 1_800_000);
});
