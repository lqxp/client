/**
 * WCAG 2.2 A/AA audit of the screens the E2E visits, with axe-core run
 * inside the page under test. axe-core is a development dependency of the
 * test harness only: it is read from node_modules here and evaluated in the
 * page through the DevTools protocol, never imported by src/ nor served
 * from dist/. Its one network path (fetching the page's stylesheets again,
 * `preload`) is switched off, and every audit counts the requests the page
 * made while axe ran so a change of that default would show up.
 *
 * Each screen is audited in light and dark, at a phone and a desktop size.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const AXE_PATH = require.resolve("axe-core/axe.min.js");
const AXE_SOURCE = readFileSync(AXE_PATH, "utf8");
export const AXE_VERSION = JSON.parse(readFileSync(require.resolve("axe-core/package.json"), "utf8")).version;

/** WCAG 2.0, 2.1 and 2.2, levels A and AA (axe-core rule tags). */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];
const SCHEMES = ["light", "dark"];
/** A 390 px wide phone (CSS pixels) and a laptop screen. */
const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
/** Longest wait for a dialog's opening animation or a theme switch to settle. */
const SETTLE_MS = 5000;
/** Material's minimum touch target, 48 dp, which is 48 CSS pixels on the web. */
const TOUCH_TARGET_PX = 48;

export const BLOCKING = new Set(["serious", "critical"]);

/**
 * Audits `page` as it is now under every scheme and size, then puts the
 * viewport and the colour scheme back. Appends one entry per violation to
 * `report.violations` and the controls narrower than the touch target at
 * phone size to `report.smallTargets`. With `shots`, saves a picture of each
 * combination in that directory.
 */
export async function auditScreen(page, screen, report, shots = "") {
  const viewport = page.viewportSize();
  const requests = [];
  // A decrypted picture that finishes downloading during the audit is a
  // blob: load of the app, the app polls its own server's /v2/ API on a
  // timer (Vitrine feed cosignatures) and loads parts of its own bundle
  // late (/assets/, or /src/ and /node_modules/.vite/ under the dev server,
  // e.g. the animated emoji data); axe's only network path
  // is stylesheets, which stay counted. Only those paths of the server under test are let
  // through (`report.serverHosts`, else the page's own host).
  const hosts = report.serverHosts ?? [new URL(page.url()).host];
  const count = (request) => {
    const url = new URL(request.url());
    const ownApi = hosts.includes(url.host) && (url.pathname.startsWith("/v2/") || (/^\/(?:(?:app\/)?assets|src|node_modules\/\.vite)\//.test(url.pathname) && !url.pathname.endsWith(".css")));
    if (url.protocol !== "blob:" && !ownApi) requests.push(`${screen}: ${request.method()} ${request.url()}`);
  };
  try {
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const [size, dimensions] of Object.entries(VIEWPORTS)) {
        await page.setViewportSize(dimensions);
        // Fonts and late assets may load while settling; only network started
        // by the audit itself (axe, never app requests) is counted.
        await settle(page, scheme);
        page.on("request", count);
        // A string is evaluated by the DevTools protocol, outside the page's CSP (no eval in the page).
        if (!(await page.evaluate(() => "axe" in window))) await page.evaluate(AXE_SOURCE);
        const found = await page.evaluate(runAxe, TAGS);
        page.off("request", count);
        for (const v of found) report.violations.push({ screen, scheme, size, ...v });
        if (shots) await page.screenshot({ path: join(shots, `${screen.replace(/[^a-z0-9]+/gi, "-")}-${scheme}-${size}.png`), animations: "disabled" });
        if (size === "phone" && scheme === "light") {
          for (const target of await page.evaluate(smallTargets, TOUCH_TARGET_PX)) report.smallTargets.push({ screen, ...target });
        }
        report.audits++;
      }
    }
  } finally {
    page.off("request", count);
    await page.emulateMedia({ colorScheme: null });
    if (viewport) await page.setViewportSize(viewport);
  }
  report.requests.push(...requests);
}

/** Waits for the theme to follow the emulated scheme and for running animations to end. */
async function settle(page, scheme) {
  await page.waitForFunction(
    (want) => {
      // A theme chosen in the settings does not follow the system.
      let chosen = "system";
      try {
        chosen = JSON.parse(localStorage.getItem("qxchat2:appearance") ?? "{}").theme ?? "system";
      } catch {
        // unreadable: the app falls back to the system theme too
      }
      const themed = chosen !== "system" || document.documentElement.dataset.theme === want;
      return themed && !document.querySelector(".qx-modal-enter-active, .qx-modal-leave-active");
    },
    scheme,
    { timeout: SETTLE_MS }
  );
  await still(page);
}

/**
 * Waits until nothing with an end has moved for three frames: an animation
 * or a colour change may start another one, and what follows a new window
 * size (a fitted title) is drawn one frame later.
 */
export async function still(page) {
  await page.evaluate(
    (ms) =>
      new Promise((done) => {
        const end = performance.now() + ms;
        let quiet = 0;
        const look = () => {
          const moving = document.getAnimations().some((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity);
          quiet = moving ? 0 : quiet + 1;
          if (quiet > 2 || performance.now() > end) done();
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
    SETTLE_MS
  );
}

/** Runs in the page: audits the document, returns the violations. */
async function runAxe(tags) {
  const results = await window.axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"], preload: false });
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.map((n) => ({ target: n.target.join(" "), summary: n.failureSummary?.split("\n").slice(1).join(" ").trim() ?? "" }))
  }));
}

/** Runs in the page: visible controls smaller than `px` in either dimension. */
function smallTargets(px) {
  // Inline-level and set among the words of a paragraph (its block holds text of its own).
  const inSentence = (el) => {
    if (!getComputedStyle(el).display.startsWith("inline")) return false;
    let block = el.parentElement;
    while (block && getComputedStyle(block).display.startsWith("inline")) block = block.parentElement;
    const words = (node) => [...node.childNodes].map((n) => (n === el ? "" : n.nodeType === Node.TEXT_NODE ? (n.textContent ?? "") : n instanceof HTMLElement && getComputedStyle(n).display.startsWith("inline") ? words(n) : "")).join("");
    return Boolean(block && words(block).trim());
  };
  const controls = document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=option], [role=checkbox], [role=switch]");
  const out = [];
  for (const el of controls) {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0 || getComputedStyle(el).visibility === "hidden" || el.closest("[inert], [aria-hidden=true]")) continue;
    // WCAG 2.5.8 "Inline": a target in a sentence (a link, a spoiler) is limited by the line height.
    if (inSentence(el)) continue;
    if (box.width < px || box.height < px) {
      const name = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 30) || el.getAttribute("name") || "";
      out.push({ control: `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}`, name, size: `${Math.round(box.width)}x${Math.round(box.height)}` });
    }
  }
  return out;
}

/** WCAG 2.5.8 (AA): the smallest target on the web. */
export const WCAG_TARGET_PX = 24;

/**
 * Audits `page` as it is now, in its current size and colour scheme (a
 * state of a real-server E2E): axe findings of any impact go to
 * `report.violations`, controls under 24 px to `report.smallTargets`.
 */
export async function auditState(page, screen, report) {
  if (!(await page.evaluate(() => "axe" in window))) await page.evaluate(AXE_SOURCE);
  const size = `${page.viewportSize()?.width ?? 0}px`;
  const scheme = await page.evaluate(() => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  for (const v of await page.evaluate(runAxe, TAGS)) report.violations.push({ screen, scheme, size, ...v });
  for (const target of await page.evaluate(smallTargets, WCAG_TARGET_PX)) report.smallTargets.push({ screen: `${screen} ${size}`, ...target });
  report.audits++;
}

/** Visible controls of `page` narrower or shorter than the 48 px touch target. */
export function touchTargetsBelow(page) {
  return page.evaluate(smallTargets, TOUCH_TARGET_PX);
}

/** WCAG relative luminance contrast of two computed CSS colours (rgb()/rgba(), alpha composited on `under`). */
export function contrastRatio(fg, bg, under = "rgb(255, 255, 255)") {
  const parse = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) throw new Error(`not an rgb colour: ${c}`);
    const [r, g, b, a = 1] = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const over = (top, base) => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a), a: 1 });
  const base = parse(under);
  const back = over(parse(bg), base);
  const front = over(parse(fg), back);
  const lum = ({ r, g, b }) => {
    const ch = (v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const [hi, lo] = [lum(front), lum(back)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** One line per rule and screen: impact, rule, where, how many nodes. */
export function summarize(violations) {
  const rows = new Map();
  for (const v of violations) {
    const key = `${v.impact} ${v.id} @ ${v.screen}`;
    const row = rows.get(key) ?? { combos: new Set(), nodes: new Set(), help: v.help };
    row.combos.add(`${v.scheme}/${v.size}`);
    for (const n of v.nodes) row.nodes.add(n.target);
    rows.set(key, row);
  }
  return [...rows].map(([key, row]) => `${key} [${[...row.combos].join(",")}] ${row.help}: ${[...row.nodes].slice(0, 4).join(" | ")}${row.nodes.size > 4 ? ` (+${row.nodes.size - 4})` : ""}`);
}

/**
 * Runs in the page: what holds the keyboard focus, and whether it shows: an
 * outline or focus shadow on the element, or an outline on the part that
 * draws its ring (a Material primitive's .m3-ring inside it, a checkbox's
 * box beside it, a container around it up to three levels), or a Material
 * text field, whose focus indicator thickens in the primary colour.
 */
function focusState() {
  const el = document.activeElement ?? document.body;
  const style = getComputedStyle(el);
  const outlined = (node) => {
    const s = getComputedStyle(node);
    return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
  };
  const ring = el.querySelector(".m3-ring");
  let around = el.parentElement;
  const siblings = [...(el.parentElement?.children ?? [])].filter((n) => n !== el);
  let ringed = Boolean(ring && outlined(ring)) || siblings.some(outlined) || Boolean(el.closest(".m3-field"));
  for (let i = 0; i < 3 && around && !ringed; i++, around = around.parentElement) ringed = outlined(around);
  // A field of the arrival pages shows focus by its ground (with the caret):
  // it must differ from that of every other field of the page, transitions over.
  const field = el.closest(".pile .big-field");
  if (field && !ringed) {
    const ground = (f) => {
      f.getAnimations().forEach((animation) => animation.finish());
      return getComputedStyle(f).backgroundColor;
    };
    const others = [...field.closest(".pile").querySelectorAll(".big-field")].filter((f) => f !== field && !f.matches(":focus-within, .is-error"));
    ringed = others.length > 0 && others.every((f) => ground(f) !== ground(field));
  }
  const label = (el.getAttribute("aria-label") || el.getAttribute("name") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
  return {
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute("role") ?? "",
    name: el.getAttribute("name") ?? "",
    label,
    body: el === document.body,
    inDialog: Boolean(el.closest("[role=dialog]")),
    shown: (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none" || ringed
  };
}

/**
 * Presses Tab (Shift+Tab with `back`) until `reached(focus)` holds, at most
 * `max` times. Returns every focus stop on the way; throws with the trail
 * when the target is never reached.
 */
export async function tabTo(page, reached, { back = false, max = 30 } = {}) {
  const trail = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(back ? "Shift+Tab" : "Tab");
    const focus = await page.evaluate(focusState);
    trail.push(focus);
    if (reached(focus)) return trail;
  }
  throw new Error(`keyboard: target not reached in ${max} ${back ? "Shift+Tab" : "Tab"} presses: ${trail.map((f) => f.label || f.tag).join(" > ")}`);
}

export async function focused(page) {
  return page.evaluate(focusState);
}
