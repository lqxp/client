// Performance gates on the development screens, in Chromium:
// - 1 000 messages keep the page under 3 000 nodes, all the way up the history;
// - appending a message renders one MessageBubble, not the whole list;
// - nothing loops under reduced motion; animated emoji and endless CSS
//   animations run only on screen; a hidden page runs no timer;
// - the open inbox costs under 2 % of one core when idle (CPU ticks of the
//   browser's process tree from /proc, as scripts/perf-web.mjs measures).
// Each test prints its numbers. Run: bun test src/ui/testing/perf.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
const CLK_TCK = Number(spawnSync("getconf", ["CLK_TCK"], { encoding: "utf8" }).stdout.trim()) || 100;

let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let browserPids: number[] = [];
let origin = "";
const pageErrors: string[] = [];

function procStat(pid: number): { ppid: number; ticks: number } {
  const raw = readFileSync(`/proc/${pid}/stat`, "utf8");
  const rest = raw.slice(raw.lastIndexOf(")") + 2).split(" ");
  return { ppid: Number(rest[1]), ticks: Number(rest[11]) + Number(rest[12]) };
}

function stats(): Map<number, { ppid: number; ticks: number }> {
  const out = new Map<number, { ppid: number; ticks: number }>();
  for (const name of readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue;
    try {
      out.set(Number(name), procStat(Number(name)));
    } catch {
      // The process ended between the listing and the read.
      continue;
    }
  }
  return out;
}

/** CPU ticks (user + system) of the browser's processes and all their descendants. */
function browserTicks(): number {
  const all = stats();
  const stack = [...browserPids];
  let ticks = 0;
  while (stack.length) {
    const pid = stack.pop() ?? 0;
    ticks += all.get(pid)?.ticks ?? 0;
    for (const [child, s] of all) if (s.ppid === pid) stack.push(child);
  }
  return ticks;
}

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  origin = new URL(url).origin;
  const before = new Set([...stats()].filter(([, s]) => s.ppid === process.pid).map(([pid]) => pid));
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
  // Only Chromium: the dev server's own helpers (esbuild) are children of this process too.
  const isBrowser = (pid: number) => /chrom|headless_shell/i.test(readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0")[0] ?? "");
  browserPids = [...stats()].filter(([pid, s]) => s.ppid === process.pid && !before.has(pid) && isBrowser(pid)).map(([pid]) => pid);
  if (browserPids.length === 0) throw new Error("the browser process was not found under this test");
}, 120_000);

afterAll(async () => {
  expect(pageErrors).toEqual([]);
  await browser?.close();
  await server?.close();
}, 30_000);

async function open(name: string, options: BrowserContextOptions = {}): Promise<Page> {
  if (!browser) throw new Error("no browser");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  await context.addInitScript(() => localStorage.setItem("qxchat2:locale", "en"));
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(`${name}: ${error.message}`));
  await page.goto(`${origin}/#/screens/${name}`);
  await page.waitForSelector("[data-screen] > *", { timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Endless animations, running or paused off screen, as "element.class" (runs in the page). */
function endless(): string[] {
  return document
    .getAnimations()
    .filter((a) => a.effect?.getComputedTiming().iterations === Infinity)
    .map((a) => {
      const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
      return target ? `${target.tagName.toLowerCase()}.${target.getAttribute("class") ?? ""}` : "?";
    });
}

/** Endless animations and emoji players whose element is not on screen (runs in the page). */
function offscreen(): string[] {
  const out: string[] = [];
  const feed = document.querySelector(".feed")?.getBoundingClientRect();
  // The player starts 128 px before an emoji scrolls in (player.ts rootMargin).
  const near = (box: DOMRect) => !!feed && box.bottom > feed.top - 128 && box.top < feed.bottom + 128;
  for (const frame of document.querySelectorAll(".emoji__frame")) if (!near(frame.getBoundingClientRect())) out.push(`emoji player at ${Math.round(frame.getBoundingClientRect().top)} px`);
  for (const a of document.getAnimations()) {
    if (a.playState !== "running" || a.effect?.getComputedTiming().iterations !== Infinity) continue;
    const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
    const box = target?.getBoundingClientRect();
    const seen = !!box && box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
    if (!seen) out.push(`endless animation off screen: ${target?.getAttribute("class") ?? "?"}`);
  }
  return out;
}

describe("performance", () => {
  test("1 000 messages stay under 3 000 nodes, all the way up", async () => {
    const page = await open("conversation-long");
    const count = () => page.evaluate(() => document.getElementsByTagName("*").length);
    const first = () => page.evaluate(() => document.querySelector(".feed [data-message-id]")?.getAttribute("data-message-id") ?? "");
    let most = await count();
    const atStart = most;
    for (let i = 0; i < 60 && (await first()) !== "l0"; i++) {
      await page.evaluate(() => document.querySelector(".feed")?.scrollTo({ top: 0 }));
      await page.waitForTimeout(80);
      most = Math.max(most, await count());
    }
    console.log(`1 000 messages: ${atStart} nodes at the bottom, at most ${most} scrolling to the first message`);
    expect(await first()).toBe("l0");
    expect(most).toBeLessThan(3000);
    await page.context().close();
  }, 120_000);

  test("appending a message renders only the new row", async () => {
    const page = await open("conversation-long");
    const renders = await page.evaluate(async () => {
      const app: unknown = Reflect.get(document.querySelector("#app") ?? {}, "__vue_app__");
      const config: unknown = app && typeof app === "object" ? Reflect.get(app, "config") : null;
      if (!config || typeof config !== "object") throw new Error("no Vue app on #app");
      // Vue then measures every component render (development builds).
      // Vue clears each measure at once: an observer still sees them.
      Reflect.set(config, "performance", true);
      const names: string[] = [];
      const observer = new PerformanceObserver((list) => names.push(...list.getEntries().map((m) => m.name)));
      observer.observe({ type: "measure" });
      const t0 = performance.now();
      dispatchEvent(new Event("screens:append"));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const ms = performance.now() - t0;
      names.push(...observer.takeRecords().map((m) => m.name));
      observer.disconnect();
      return { bubbles: names.filter((n) => n === "<MessageBubble> render").length, lists: names.filter((n) => n === "<MessageList> render").length, ms };
    });
    console.log(`append: ${renders.bubbles} MessageBubble render(s), ${renders.lists} MessageList render(s), ${renders.ms.toFixed(1)} ms to the second frame`);
    expect(renders.lists).toBe(1);
    expect(renders.bubbles).toBe(1);
    await page.context().close();
  }, 120_000);

  test("reduced motion: nothing loops and no emoji plays", async () => {
    // Control: the same screens without the setting do loop.
    const moving = await open("primitives");
    await moving.waitForTimeout(300);
    const loops = await moving.evaluate(endless);
    await moving.context().close();
    expect(loops.length).toBeGreaterThan(0);

    const still: string[] = [];
    for (const name of ["primitives", "chats", "call-group", "conversation-long"]) {
      const page = await open(name, { reducedMotion: "reduce" });
      // Animated emoji load once the page is idle (requestIdleCallback, 5 s at most).
      await page.waitForTimeout(name === "conversation-long" ? 6000 : 500);
      const found = [...(await page.evaluate(endless)), ...(await page.evaluate(() => [...document.querySelectorAll(".emoji__frame")].map(() => "emoji player")))];
      if (found.length) still.push(`${name}: ${found.join(", ")}`);
      await page.context().close();
    }
    console.log(`reduced motion: ${loops.length} endless animation(s) on primitives without it, ${still.length} screen(s) moving with it`);
    expect(still).toEqual([]);
  }, 120_000);

  test("animations run only on screen", async () => {
    const page = await open("conversation-long");
    // Every tenth message is an emoji; how many rows fit under the last one is the page's matter, so it is brought in.
    await page.locator(".bubble__alone").last().scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelectorAll(".emoji__frame").length > 0, null, { timeout: 15_000 });
    const atBottom = await page.evaluate(() => document.querySelectorAll(".emoji__frame").length);
    expect(await page.evaluate(offscreen)).toEqual([]);
    // Halfway up: the players below have stopped, the ones now shown start.
    await page.evaluate(() => {
      const feed = document.querySelector(".feed");
      feed?.scrollTo({ top: feed.scrollHeight / 2 });
    });
    await page.waitForTimeout(500);
    const halfway = await page.evaluate(() => document.querySelectorAll(".emoji__frame").length);
    expect(await page.evaluate(offscreen)).toEqual([]);
    for (const name of ["primitives", "chats", "call-group", "settings"]) {
      const other = await open(name);
      await other.waitForTimeout(300);
      expect({ name, off: await other.evaluate(offscreen) }).toEqual({ name, off: [] });
      await other.context().close();
    }
    console.log(`emoji players: ${atBottom} at the bottom, ${halfway} halfway up; none off screen`);
    await page.context().close();
  }, 120_000);

  test("a hidden page runs no timer", async () => {
    // Headless Chromium never reports a page hidden (minimising the window
    // leaves visibilityState "visible"), so the page is told it is, the way
    // a real tab switch tells it. requestAnimationFrame and CSS animations
    // stop in a hidden tab without the app's help.
    const page = await open("profile", {});
    await page.evaluate(() => {
      let ticks = 0;
      const every = window.setInterval.bind(window);
      const later = window.setTimeout.bind(window);
      Reflect.set(window, "__ticks", () => ticks);
      // Count from now on: every interval and timeout callback that runs.
      window.setInterval = ((fn: () => void, ms?: number) => every(() => (ticks++, fn()), ms)) as typeof setInterval;
      window.setTimeout = ((fn: () => void, ms?: number) => later(() => (ticks++, fn()), ms)) as typeof setTimeout;
    });
    const ticks = () => page.evaluate(() => (Reflect.get(window, "__ticks") as () => number)());
    const hide = (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
        Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    // The activity's elapsed time ticks every second while shown.
    await hide(true);
    await hide(false);
    await page.waitForTimeout(2500);
    const shown = await ticks();
    await hide(true);
    const atHide = await ticks();
    await page.waitForTimeout(3000);
    const whileHidden = (await ticks()) - atHide;
    console.log(`timers: ${shown} callback(s) in 2.5 s shown, ${whileHidden} in 3 s hidden`);
    expect(shown).toBeGreaterThan(0);
    expect(whileHidden).toBe(0);
    await page.context().close();
  }, 60_000);

  test("the open inbox idles under 2 % of one core", async () => {
    const page = await open("chats");
    // Settle: fonts, the emoji bundle, the emoji's three plays.
    await page.waitForTimeout(15_000);
    const t0 = Date.now();
    const ticks0 = browserTicks();
    await page.waitForTimeout(30_000);
    const seconds = (Date.now() - t0) / 1000;
    const cpu = (100 * (browserTicks() - ticks0)) / CLK_TCK / seconds;
    console.log(`idle inbox: ${cpu.toFixed(2)} % of one core over ${seconds.toFixed(0)} s (browser process tree, ${browserPids.length} root process(es))`);
    expect(cpu).toBeLessThan(2);
    await page.context().close();
  }, 120_000);
});
