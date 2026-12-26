// The primitives gallery in real browsers, served by the Vite dev server
// (the only build that has the route): axe-core finds no serious or critical
// WCAG 2.2 A/AA violation in light and dark, at phone and desktop size, in
// each of the five languages; every control is at least 48 px; the keyboard
// reaches every control with a visible focus ring and drives the menu, the
// tooltip, toggles and the one-of-N groups; SN Pro is the only face; no animation
// conflicts, and under reduced motion nothing moves or loops; no request
// leaves the dev server.
// Run: bun test src/ui/m3/gallery/gallery.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, firefox, type Browser, type BrowserType, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";
import { readFileSync } from "node:fs";
import { auditScreen, BLOCKING, summarize, type A11yReport } from "../../../../scripts/a11y.mjs";
import { installMotionSampler } from "../../../../scripts/motion-sampler.mjs";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..", "..");
const LOCALES = ["en", "fr", "es", "ru", "pl"];
const FAST_EFFECTS_MS = Number(/--m-fast-effects-duration:\s*(\d+)ms/.exec(readFileSync(path.join(ROOT, "src", "styles", "tokens.css"), "utf8"))?.[1]);
/** One frame at 60 Hz on top of the fast effects spring, as in the E2E. */
const REDUCED_LIMIT_MS = FAST_EFFECTS_MS + 17;

let server: ViteDevServer | null = null;
let origin = "";
const browsers: Browser[] = [];

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  origin = new URL(url).origin;
}, 120_000);

afterAll(async () => {
  for (const b of browsers) await b.close();
  await server?.close();
}, 30_000);

interface Opened {
  page: Page;
  problems: string[];
}

async function open(type: BrowserType, options: { reducedMotion?: "reduce" | "no-preference"; locale?: string } = {}): Promise<Opened> {
  const browser = await type.launch(type === chromium && CHROMIUM ? { executablePath: CHROMIUM } : {});
  browsers.push(browser);
  const context = await browser.newContext({ reducedMotion: options.reducedMotion ?? "no-preference", viewport: { width: 1280, height: 900 } });
  const problems: string[] = [];
  // Only the dev server may answer: anything else is recorded and refused.
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(origin) || url.startsWith(origin.replace("http", "ws"))) return route.continue();
    problems.push(`foreign request: ${url}`);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  await page.addInitScript(installMotionSampler, { reducedLimitMs: REDUCED_LIMIT_MS });
  // The first load starts in `locale`; a language chosen later survives reloads.
  await page.addInitScript((locale) => {
    if (!localStorage.getItem("qxchat2:locale")) localStorage.setItem("qxchat2:locale", locale);
  }, options.locale ?? "en");
  await page.goto(`${origin}/#/gallery`);
  await page.waitForSelector(".m3-gallery", { timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  return { page, problems };
}

/**
 * Runs in the page: the visible focus indicator of the focused control, once
 * its transitions have ended. Buttons draw an outline (on themselves or on
 * their visible part, .m3-ring; a native checkbox, radio or switch on the
 * drawn box beside the input). A text field shows focus as Material does: its
 * active indicator or outline grows to 2 px in the accent colour.
 */
async function focusRing(): Promise<{ name: string; shown: boolean; width: number }> {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return { name: "", shown: false, width: 0 };
  const name = (el.getAttribute("aria-label") || el.closest("label")?.textContent || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
  const scope = el.closest(".m3-field") ?? el.parentElement ?? el;
  await Promise.all(scope.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
  let width = 0;
  const field = el.closest(".m3-field");
  if (field) {
    const indicator = field.querySelector(".m3-field__indicator");
    const outline = field.querySelector(".m3-field__outline");
    if (indicator) {
      const style = getComputedStyle(indicator);
      // `scale: 1 0.5` keeps half the 2 px height until the field has focus.
      width = parseFloat(style.height) * (style.scale === "none" ? 1 : Number(style.scale.split(" ").pop()));
    }
    if (outline) width = parseFloat(getComputedStyle(outline).borderTopWidth);
    return { name, shown: width >= 2, width };
  }
  const candidates = [el, el.querySelector(".m3-ring"), ...(el.parentElement ? [...el.parentElement.querySelectorAll(".m3-ring")] : [])];
  for (const c of candidates) {
    if (!(c instanceof Element)) continue;
    const style = getComputedStyle(c);
    if (style.outlineStyle !== "none") width = Math.max(width, parseFloat(style.outlineWidth));
  }
  return { name, shown: width >= 2, width };
}

/** Runs in the page: every control a keyboard user must reach. */
function tabbables(): number {
  // A native radio group is one tab stop: the checked radio, else the first.
  const groups = new Set<string>();
  return [...document.querySelectorAll<HTMLElement>(".m3-gallery button, .m3-gallery input, .m3-gallery [role=radio]")].filter((el) => {
    if (el.matches(":disabled") || el.tabIndex < 0) return false;
    const box = el.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return false;
    if (el instanceof HTMLInputElement && el.type === "radio") {
      if (groups.has(el.name)) return false;
      groups.add(el.name);
    }
    return true;
  }).length;
}

describe("primitives gallery", () => {
  test("axe: no serious or critical violation, light and dark, phone and desktop, five languages; 48 px targets", async () => {
    const report: A11yReport = { violations: [], smallTargets: [], audits: 0, requests: [] };
    const { page, problems } = await open(chromium);
    for (const locale of LOCALES) {
      await page.evaluate((code) => {
        localStorage.setItem("qxchat2:locale", code);
      }, locale);
      await page.reload();
      await page.waitForSelector(".m3-gallery", { timeout: 60_000 });
      await page.waitForLoadState("networkidle");
      // The colour emoji font comes with its first glyph: all faces before axe, which counts what the page asks for.
      await page.evaluate(() => Promise.all([...document.fonts].map((face) => face.load())).then(() => document.fonts.ready));
      expect(await page.evaluate(() => document.documentElement.lang)).toBe(locale);
      await auditScreen(page, `gallery ${locale}`, report);
    }
    const blocking = report.violations.filter((v) => BLOCKING.has(v.impact ?? ""));
    console.log(`axe: ${report.audits} audits, ${report.violations.length} findings, ${blocking.length} serious or critical`);
    if (report.violations.length) console.log(summarize(report.violations).join("\n"));
    expect(report.audits).toBe(LOCALES.length * 4);
    expect(summarize(blocking)).toEqual([]);
    expect(report.smallTargets).toEqual([]);
    expect(report.requests).toEqual([]);
    expect(problems).toEqual([]);
  }, 600_000);

  for (const type of [chromium, firefox]) {
    test(`${type.name()}: Tab reaches every control with a visible ring, and back`, async () => {
      const { page, problems } = await open(type);
      const expected = await page.evaluate(tabbables);
      const seen = new Set<string>();
      const hidden: string[] = [];
      const inGallery = () => page.evaluate(() => Boolean(document.activeElement?.closest(".m3-gallery")));
      // Controls outside the gallery (none today) come first in the tab order.
      for (let i = 0; i < 10 && !(await inGallery()); i++) await page.keyboard.press("Tab");
      // Past the last control Chromium leaves the page and Firefox wraps to
      // the first one again: either ends the walk.
      let stops = 0;
      for (let i = 0; i < expected + 5; i++) {
        if (i > 0) await page.keyboard.press("Tab");
        if (!(await inGallery())) break;
        const key = await page.evaluate(() => String([...document.querySelectorAll("*")].indexOf(document.activeElement ?? document.body)));
        if (seen.has(key)) break;
        seen.add(key);
        stops++;
        const ring = await page.evaluate(focusRing);
        if (!ring.shown) hidden.push(ring.name);
      }
      expect(hidden).toEqual([]);
      expect(stops).toBe(expected);
      await page.keyboard.press("Shift+Tab");
      expect((await page.evaluate(focusRing)).shown).toBe(true);
      expect(problems).toEqual([]);
    }, 180_000);

    test(`${type.name()}: the keyboard drives toggles, radios, the menu and the tooltip`, async () => {
      const { page, problems } = await open(type);
      // A toggle button flips with Space.
      const toggle = page.locator(".m3-gallery .m3-button.is-toggle").filter({ hasText: "Favourite" }).first();
      await toggle.focus();
      await page.keyboard.press("Space");
      await expect(toggle.getAttribute("aria-pressed")).resolves.toBe("true");
      await page.keyboard.press("Enter");
      await expect(toggle.getAttribute("aria-pressed")).resolves.toBe("false");

      // Arrow keys move through a radio group.
      const standard = page.getByRole("radio", { name: "Standard", exact: true });
      await standard.focus();
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("radio", { name: "Maximum", exact: true }).isChecked()).resolves.toBe(true);
      // The disabled option is skipped and the group wraps; it stays one tab stop.
      await page.keyboard.press("ArrowRight");
      await expect(standard.isChecked()).resolves.toBe(true);
      expect(await page.evaluate(() => document.activeElement?.getAttribute("tabindex"))).toBe("0");
      expect(await page.locator("[role=radiogroup][aria-label='Privacy profile'] [tabindex='0']").count()).toBe(1);

      // The slider steps through its stops and says the value.
      const slider = page.getByRole("slider", { name: "Text size" });
      await slider.focus();
      await page.keyboard.press("ArrowRight");
      expect(await slider.getAttribute("aria-valuetext")).toBe("115%");

      // The menu: Enter opens on the first item, arrows wrap, Escape closes and returns.
      const trigger = page.locator(".m3-gallery__anchor > .m3-button");
      await trigger.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("menu", { name: "Options", exact: true }).waitFor();
      const focusedItem = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
      expect(await focusedItem()).toContain("Edit");
      await page.keyboard.press("ArrowUp");
      expect(await focusedItem()).toContain("Read receipts");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      expect(await focusedItem()).toContain("Share");
      await page.keyboard.press("Escape");
      await page.getByRole("menu").waitFor({ state: "detached" });
      expect(await page.evaluate(() => document.activeElement?.matches(".m3-gallery__anchor > .m3-button"))).toBe(true);

      // A checkable item stays open and flips its state.
      await page.keyboard.press("Enter");
      const receipts = page.getByRole("menuitemcheckbox", { name: "Read receipts", exact: true });
      await receipts.focus();
      await page.keyboard.press("Enter");
      await expect(receipts.getAttribute("aria-checked")).resolves.toBe("false");
      await page.keyboard.press("Escape");

      // The tooltip shows on focus and hides with Escape.
      const settings = page.getByRole("button", { name: "Settings", exact: true }).first();
      await settings.focus();
      const tip = page.getByRole("tooltip", { name: "Lock the app now" });
      await tip.waitFor({ state: "visible" });
      expect(await settings.getAttribute("aria-describedby")).toBe(await tip.getAttribute("id"));
      await page.keyboard.press("Escape");
      await tip.waitFor({ state: "hidden" });

      // The snackbar is announced politely and its action takes the keyboard.
      await page.getByRole("button", { name: "Show snackbar" }).focus();
      await page.keyboard.press("Enter");
      await page.getByText("Message deleted").waitFor();
      expect(await page.locator(".m3-snackbar-region").getAttribute("role")).toBe("status");
      await page.getByRole("button", { name: "Undo" }).focus();
      await page.keyboard.press("Enter");
      await page.getByText("Message deleted").waitFor({ state: "detached" });

      expect(await page.evaluate(() => window.__qxpMotion?.violations)).toEqual([]);
      expect(problems).toEqual([]);
    }, 120_000);

    test(`${type.name()}: reduced motion stops every loop and every spatial move`, async () => {
      const { page, problems } = await open(type, { reducedMotion: "reduce" });
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
      expect(running).toBe(0);
      // Interact: toggles, a menu, a switch; each change may fade but never move.
      await page.locator(".m3-gallery .m3-button.is-toggle").first().click();
      await page.locator(".m3-switch").first().click();
      await page.locator(".m3-gallery__anchor > .m3-button").click();
      await page.getByRole("menu").waitFor();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(REDUCED_LIMIT_MS * 3);
      expect(await page.evaluate(() => window.__qxpMotion?.violations)).toEqual([]);
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length)).toBe(0);
      expect(problems).toEqual([]);
    }, 120_000);
  }

  test("chromium: SN Pro is the only text face, and the indicators loop without animation conflicts", async () => {
    const { page, problems } = await open(chromium);
    const faces = await page.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, "")));
    // The one emoji font, limited to emoji code points by unicode-range.
    expect([...new Set(faces)].sort()).toEqual(["Noto Color Emoji", "SN Pro"]);
    const families = await page.evaluate(() => [...new Set([...document.querySelectorAll(".m3-gallery *")].filter((el) => el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())).map((el) => getComputedStyle(el).fontFamily))]);
    expect(families.every((f) => f.startsWith('"SN Pro"'))).toBe(true);
    const loops = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length);
    // Two loading indicators (turn and morph), two wavy and two indeterminate bars, two circles.
    expect(loops).toBeGreaterThanOrEqual(10);
    await page.waitForTimeout(1500);
    const sampler = await page.evaluate(() => ({ frames: window.__qxpMotion?.frames, violations: window.__qxpMotion?.violations }));
    expect(sampler.frames).toBeGreaterThan(30);
    expect(sampler.violations).toEqual([]);
    expect(problems).toEqual([]);
  }, 120_000);

  for (const type of [chromium, firefox]) {
    test(`${type.name()}: a phone sheet rests at half, takes the keyboard, follows a drag and closes`, async () => {
      const { page, problems } = await open(type);
      await page.setViewportSize({ width: 390, height: 844 });
      const offset = () => page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>(".m3-sheet");
        return panel ? Number.parseFloat(getComputedStyle(panel).translate.split(" ")[1] ?? "0") || 0 : -1;
      });
      const settled = () => page.waitForFunction(() => !document.querySelector(".m3-sheet")?.getAnimations().some((a) => a.playState === "running"));
      const opener = page.locator("[data-gallery-sheet=half]");
      await opener.click();
      const sheet = page.getByRole("dialog", { name: "Lists" });
      await sheet.waitFor();
      await settled();
      // Half the 844 px viewport shows: the 796 px panel sits 374 px down.
      expect(Math.round(await offset())).toBe(796 - 422);
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest("[role=dialog]")))).toBe(true);
      // The page behind cannot be reached while the sheet is open.
      expect(await page.evaluate(() => document.querySelector<HTMLElement>("#app")?.inert)).toBe(true);

      // Tab stays inside: handle, close button, and round again.
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => Boolean(document.activeElement?.closest("[role=dialog]")))).toBe(true);
      }

      const handle = page.getByRole("button", { name: "Expand sheet" });
      await handle.focus();
      expect((await page.evaluate(focusRing)).shown).toBe(true);
      await page.keyboard.press("ArrowUp");
      await settled();
      expect(await offset()).toBe(0);
      await page.getByRole("button", { name: "Collapse sheet" }).press("Enter");
      await settled();
      expect(Math.round(await offset())).toBe(796 - 422);

      // Dragged down past the threshold from half, it leaves and gives the focus back.
      const box = await page.getByRole("button", { name: "Expand sheet" }).boundingBox();
      if (!box) throw new Error("no handle");
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      for (let dy = 20; dy <= 200; dy += 20) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + dy, { steps: 2 });
      await page.mouse.up();
      await sheet.waitFor({ state: "hidden" });
      expect(await page.evaluate(() => document.activeElement?.matches("[data-gallery-sheet=half]"))).toBe(true);
      expect(await page.evaluate(() => document.querySelector<HTMLElement>("#app")?.inert)).toBe(false);

      // A short sheet: no handle button, Escape closes and returns the focus.
      await page.locator("[data-gallery-sheet=content]").click();
      const short = page.getByRole("dialog", { name: "Delete this chat?" });
      await short.waitFor();
      expect(await short.locator(".m3-sheet__handle").getAttribute("aria-hidden")).toBe("true");
      await page.keyboard.press("Escape");
      await short.waitFor({ state: "hidden" });
      expect(await page.evaluate(() => document.activeElement?.matches("[data-gallery-sheet=content]"))).toBe(true);

      // The select button opens a menu on the chosen entry; arrows and Enter choose.
      await page.locator("[data-gallery-select] .m3-button").click();
      const list = page.getByRole("menu", { name: "Options" });
      await list.waitFor();
      expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-checked"))).toBe("true");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await list.waitFor({ state: "detached" });
      expect(await page.locator("[data-gallery-select] .m3-button").innerText()).toContain("Month");
      expect(await page.getByRole("button", { name: "Options, Month" }).count()).toBe(1);

      expect(await page.evaluate(() => window.__qxpMotion?.violations)).toEqual([]);
      expect(problems).toEqual([]);
    }, 120_000);
  }

  test("chromium: a finger pulls the sheet up from half, and down to close", async () => {
    const { page, problems } = await open(chromium);
    await page.setViewportSize({ width: 390, height: 844 });
    const cdp = await page.context().newCDPSession(page);
    const touch = async (points: [number, number][]) => {
      const [first, ...rest] = points;
      if (!first) return;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: first[0], y: first[1] }] });
      for (const [x, y] of rest) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    const offset = () => page.evaluate(() => Number.parseFloat(getComputedStyle(document.querySelector(".m3-sheet") ?? document.body).translate.split(" ")[1] ?? "0") || 0);
    const settled = () => page.waitForFunction(() => !document.querySelector(".m3-sheet")?.getAnimations().some((a) => a.playState === "running"));
    await page.locator("[data-gallery-sheet=half]").click();
    const sheet = page.getByRole("dialog", { name: "Lists" });
    await sheet.waitFor();
    await settled();
    // Up from the content at half: the sheet opens fully instead of scrolling.
    await touch([[195, 700], [195, 690], [195, 640], [195, 580], [195, 520]]);
    await settled();
    expect(await offset()).toBe(0);
    // Down from the content, scrolled to its top: back to half, then away.
    await touch([[195, 300], [195, 310], [195, 380], [195, 450]]);
    await settled();
    expect(Math.round(await offset())).toBe(796 - 422);
    await touch([[195, 600], [195, 610], [195, 700], [195, 800]]);
    await sheet.waitFor({ state: "hidden" });
    expect(await page.evaluate(() => window.__qxpMotion?.violations)).toEqual([]);
    expect(problems).toEqual([]);
  }, 120_000);

  test("chromium: open sheets pass axe in light and dark, phone and desktop; reduced motion only fades them", async () => {
    const report: A11yReport = { violations: [], smallTargets: [], audits: 0, requests: [] };
    const { page, problems } = await open(chromium, { reducedMotion: "reduce" });
    for (const which of ["content", "half"]) {
      await page.locator(`[data-gallery-sheet=${which}]`).click();
      await page.getByRole("dialog").waitFor();
      await auditScreen(page, `sheet ${which}`, report);
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
    }
    const blocking = report.violations.filter((v) => BLOCKING.has(v.impact ?? ""));
    if (report.violations.length) console.log(summarize(report.violations).join("\n"));
    expect(summarize(blocking)).toEqual([]);
    expect(report.smallTargets).toEqual([]);
    expect(await page.evaluate(() => window.__qxpMotion?.violations)).toEqual([]);
    expect(problems).toEqual([]);
  }, 300_000);
});
