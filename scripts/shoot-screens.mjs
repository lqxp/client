// Screenshots of the development-only screens (`/#/screens/<name>`, fixtures
// in src/ui/testing/screenFixtures.ts) at desktop and phone size, light and
// dark, for comparing with the approved prototype renders.
//
// Usage: node scripts/shoot-screens.mjs <name...> [--out <dir>] [--desktop WxH] [--strip <prefix>] [--locale fr]
// --strip drops a prefix from the file names (devportal-home → home-…).
// --locale fr shoots in that language and adds "-fr" before .png.
// --full also grows the window by what the screen's own scrolling pane hides.
// CHROMIUM may point to a Chromium binary (Playwright's own is the default).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const option = (flag) => {
  const at = args.indexOf(flag);
  if (at < 0) return null;
  const value = args[at + 1] ?? "";
  args.splice(at, 2);
  return value;
};
const out = option("--out");
const OUT = out !== null ? path.resolve(out) : path.resolve(ROOT, "..", "..", "screens", "web-redesign");
const desktop = (option("--desktop") ?? "1440x900").split("x").map(Number);
const strip = option("--strip") ?? "";
const locale = option("--locale") ?? "en";
const fullAt = args.indexOf("--full");
const full = fullAt >= 0;
if (full) args.splice(fullAt, 1);
const names = args;
if (names.length === 0) {
  console.error("usage: node scripts/shoot-screens.mjs <name...> [--out <dir>]");
  process.exit(2);
}

const VIEWPORTS = { desktop: { width: desktop[0] ?? 1440, height: desktop[1] ?? 900 }, phone: { width: 390, height: 844 } };
const THEMES = ["light", "dark"];

mkdirSync(OUT, { recursive: true });
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false, fs: { strict: false } }, logLevel: "error" });
await server.listen();
const local = server.resolvedUrls?.local[0];
if (!local) throw new Error("the dev server reports no local URL");
const origin = new URL(local).origin;
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const problems = [];

try {
  for (const [device, viewport] of Object.entries(VIEWPORTS)) {
    for (const theme of THEMES) {
      const context = await browser.newContext({ viewport, reducedMotion: "reduce", colorScheme: theme, deviceScaleFactor: 1 });
      // Only the dev server may answer.
      await context.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(origin) || url.startsWith(origin.replace("http", "ws"))) return route.continue();
        problems.push(`foreign request: ${url}`);
        return route.abort();
      });
      await context.addInitScript(([value, lang]) => {
        localStorage.setItem("qxchat2:locale", lang);
        localStorage.setItem("qxchat2:appearance", JSON.stringify({ theme: value }));
      }, [theme, locale]);
      const page = await context.newPage();
      page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
      for (const name of names) {
        await page.goto(`${origin}/#/screens/${name}`);
        // The screen's chunk loads after the route's: wait for its first element.
        await page.waitForSelector("[data-screen] > *, [data-screen-missing]", { timeout: 60_000 });
        if (await page.$("[data-screen-missing]")) throw new Error(`no screen "${name}"`);
        await page.waitForLoadState("networkidle");
        await page.evaluate(() => document.fonts.ready);
        const loaded = await page.evaluate(() => document.fonts.check('16px "SN Pro"') && [...document.fonts].some((f) => f.family.replace(/"/g, "") === "SN Pro" && f.status === "loaded"));
        if (!loaded) throw new Error("SN Pro did not load");
        if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== theme) throw new Error(`data-theme is not ${theme}`);
        await page.waitForTimeout(300);
        // The app never scrolls the page; a screen taller than the window
        // scrolls its own root, so the window grows to show all of it.
        let tall = await page.evaluate(() => document.querySelector("[data-screen] > *")?.scrollHeight ?? 0);
        if (full) {
          const hidden = await page.evaluate(() =>
            Math.max(0, ...[...document.querySelectorAll("body *")].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY)).map((el) => el.scrollHeight - el.clientHeight)),
          );
          tall = Math.max(tall, viewport.height + hidden);
        }
        if (tall > viewport.height) {
          await page.setViewportSize({ width: viewport.width, height: tall });
          await page.waitForTimeout(300);
        }
        const file = path.join(OUT, `${strip && name.startsWith(strip) ? name.slice(strip.length) : name}-${device}-${theme}${locale === "en" ? "" : `-${locale}`}.png`);
        await page.screenshot({ path: file });
        await page.setViewportSize(viewport);
        console.log(file);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
