// Math and diagrams drawn in real browsers: KaTeX loads from our
// own origin only, its fonts too; trust-gated commands, macro bombs, deep
// nesting, script in labels and diagram click/call directives are refused
// and show their source; no request leaves the page's origin.
// Run: bun test src/features/richmath/richmath.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import path from "node:path";
import { chromium, firefox, type Browser, type BrowserType, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
const SHOTS = process.env.QXP_SHOTS ?? "";

let server: ViteDevServer | null = null;
let origin = "";
const browsers: Browser[] = [];

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("vite gave no URL");
  origin = new URL(url).origin;
}, 60_000);

afterAll(async () => {
  for (const b of browsers) await b.close();
  await server?.close();
}, 30_000);

interface Opened {
  page: Page;
  requests: string[];
  errors: string[];
}

async function open(type: BrowserType, query = ""): Promise<Opened> {
  const browser = await type.launch(type === chromium && CHROMIUM ? { executablePath: CHROMIUM } : {});
  browsers.push(browser);
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(String(e)));
  // Anything for another origin is answered with nothing, and stays in `requests`.
  await page.route((url) => url.origin !== origin, (route) => route.abort());
  await page.goto(`${origin}/src/features/richmath/testing/richmath.html${query}`);
  await page.waitForFunction(() => window.__richmathDone === true, undefined, { timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  return { page, requests, errors };
}

for (const [label, type] of [["chromium", chromium], ["firefox", firefox]] as const) {
  describe(`richmath in ${label}`, () => {
    let o: Opened;
    beforeAll(async () => {
      o = await open(type);
    }, 90_000);

    test("ordinary formulas and diagrams are drawn", async () => {
      const p = o.page;
      expect(await p.locator("#formulas .katex").count()).toBe(4);
      expect(await p.locator("#formulas .katex-display").count()).toBe(3);
      expect(await p.locator("#diagrams svg.richmath-diagram__svg").count()).toBe(2);
      expect(await p.locator("#diagrams svg text").allTextContents()).toContain("Has math?");
      expect(o.errors).toEqual([]);
    });

    test("no request leaves our origin, and KaTeX's fonts come from it", () => {
      const foreign = o.requests.filter((u) => new URL(u).origin !== origin);
      expect(foreign).toEqual([]);
      expect(o.requests.some((u) => /KaTeX_[A-Za-z]+-[A-Za-z]+.*\.woff2/.test(u))).toBe(true);
    });

    test("trust-gated commands and refused input show their source, never a link or an image", async () => {
      const p = o.page;
      expect(await p.locator("a, img, image, iframe, object, embed, foreignObject, script:not([type=module]):not([src])").count()).toBe(0);
      expect(await p.locator("[class*=evil], #evil, [data-evil]").count()).toBe(0);
      const notes = await p.locator("#hostile .richmath__note").allTextContents();
      expect(notes).toHaveLength(12);
      expect(notes.filter((n) => n.startsWith("Not supported")).length).toBeGreaterThanOrEqual(8);
      expect(notes).toContain("Too complex to draw: source shown");
      expect(notes).toContain("Too long to draw: source shown");
      expect(notes).toContain("Too big to draw: source shown");
      expect(await p.locator("#hostile code.richmath__src").first().textContent()).toBe(String.raw`\url{https://evil.example/u}`);
      expect(await p.locator("#formulas .richmath--refused code").textContent()).toBe(String.raw`\href{https://evil.example}{click}`);
    });

    test("script in a diagram label is text, never run", async () => {
      const p = o.page;
      expect(await p.evaluate(() => "__pwned" in window)).toBe(false);
      expect(await p.locator("#diagrams svg text").allTextContents()).toContain("<script>window.__pwned=1</script>");
    });

    test("huge sizes are capped", async () => {
      // \rule{100000em}{1em} is refused or capped to maxSize (10em) by KaTeX.
      const width = await o.page.evaluate(() => Math.max(...[...document.querySelectorAll("#hostile .katex")].map((e) => e.getBoundingClientRect().width), 0));
      expect(width).toBeLessThan(400);
    });

    test("past 40 formulas a message keeps the rest as source", async () => {
      expect(await o.page.locator("#many .katex").count()).toBe(40);
      expect(await o.page.locator("#many .richmath__note").count()).toBe(5);
    });

    test("math fonts only inside formulas; the rest is SN Pro", async () => {
      const fonts = await o.page.evaluate(() =>
        [...document.querySelectorAll(".richmath__toggle, .richmath__note, .richmath__src, .richmath-diagram__label, #formulas")].map((e) => `${e.tagName}.${e.getAttribute("class") ?? e.id}: ${getComputedStyle(e).fontFamily}`),
      );
      expect(fonts.length).toBeGreaterThan(10);
      expect(fonts.filter((f) => !f.split(": ")[1]!.startsWith('"SN Pro"'))).toEqual([]);
    });

    test("Source toggles between the drawing and the source", async () => {
      const p = o.page;
      const block = p.locator("#formulas .richmath--block").first();
      const toggle = block.locator(".richmath__toggle");
      await toggle.click();
      expect(await toggle.getAttribute("aria-pressed")).toBe("true");
      expect(await toggle.textContent()).toBe("Drawing");
      expect(await block.locator(".richmath__src").isVisible()).toBe(true);
      expect(await block.locator(".richmath__out").isVisible()).toBe(false);
      await toggle.click();
      expect(await block.locator(".richmath__out").isVisible()).toBe(true);
    });

    if (label === "chromium" && SHOTS)
      test("screenshots", async () => {
        // Every refusal at once and the per-message cap; the chat itself is shot by e2e-qxp2.
        // Light only: this bare page has no theme switch (dark is shot in the chat by e2e-qxp2).
        await o.page.locator("#hostile").screenshot({ path: path.join(SHOTS, "math-hostile-phone-light-web.png") });
        await o.page.locator("#many").screenshot({ path: path.join(SHOTS, "math-toomany-phone-light-web.png") });
        const fr = await open(type, "?lang=fr");
        await fr.page.locator("#formulas").screenshot({ path: path.join(SHOTS, "math-drawn-phone-light-web-fr.png") });
        await fr.page.locator("#diagrams").screenshot({ path: path.join(SHOTS, "diagram-drawn-phone-light-web-fr.png") });
        await fr.page.locator("#hostile").screenshot({ path: path.join(SHOTS, "math-hostile-phone-light-web-fr.png") });
        expect(await fr.page.locator("#hostile .richmath__note").allTextContents()).toContain("Trop long à dessiner : source affichée");
      }, 60_000);
  });
}
