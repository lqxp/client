// The code-block Copy button and ||spoilers|| of rendered markdown in real
// browsers: Copy writes the code to the clipboard and says so on the button,
// a spoiler opens on click, Enter or Space and then reads as plain text.
// Run: bun test src/ui/markdownActions.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, firefox, type Browser, type BrowserType, type Page } from "playwright";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ENTRY = path.join(path.dirname(new URL(import.meta.url).pathname), "testing", "markdownActions.entry.ts");
const PAGE = `<!doctype html><meta charset="utf-8"><title>markdown</title><div id="root"></div><script type="module" src="/entry.js"></script>`;

let server: Bun.Server | null = null;
const browsers: Browser[] = [];

beforeAll(async () => {
  const built = await Bun.build({ entrypoints: [ENTRY], target: "browser", format: "esm", minify: false });
  const output = built.outputs[0];
  if (!built.success || !output) throw new Error(`bundle failed: ${built.logs.map(String).join("\n")}`);
  const script = await output.text();
  server = Bun.serve({
    port: 0,
    hostname: "localhost",
    fetch: (req: Request) =>
      new URL(req.url).pathname === "/entry.js"
        ? new Response(script, { headers: { "content-type": "text/javascript" } })
        : new Response(PAGE, { headers: { "content-type": "text/html" } }),
  });
}, 60_000);

afterAll(async () => {
  for (const b of browsers) await b.close();
  await server?.stop(true);
}, 30_000);

async function open(type: BrowserType): Promise<Page> {
  const browser = await type.launch(type === chromium && CHROMIUM ? { executablePath: CHROMIUM } : {});
  browsers.push(browser);
  const context = await browser.newContext();
  if (type === chromium) await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${server?.port ?? 0}` });
  const page = await context.newPage();
  await page.goto(`http://localhost:${server?.port ?? 0}/`);
  await page.locator("#root .codeblock").waitFor();
  return page;
}

for (const [label, type] of [["chromium", chromium], ["firefox", firefox]] as const) {
  describe(`markdown actions in ${label}`, () => {
    let page: Page;
    beforeAll(async () => {
      page = await open(type);
    }, 60_000);

    test("Copy puts the code on the clipboard and confirms on the button", async () => {
      const button = page.getByRole("button", { name: "Copy code" });
      await button.click();
      const copied = page.getByRole("button", { name: "Copied" });
      await copied.waitFor({ timeout: 5000 });
      expect(await copied.innerText()).toBe("Copied");
      if (type === chromium) expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("let a = 1 < 2;\nreturn a;");
      // The confirmation goes back to the plain button.
      await page.getByRole("button", { name: "Copy code" }).waitFor({ timeout: 5000 });
    }, 30_000);

    test("a refused clipboard write says the copy failed", async () => {
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new DOMException("denied", "NotAllowedError")) } });
      });
      await page.getByRole("button", { name: "Copy code" }).click();
      await page.getByRole("button", { name: "Copy failed" }).waitFor({ timeout: 5000 });
      await page.reload();
      await page.locator("#root .codeblock").waitFor();
    }, 30_000);

    test("a spoiler opens on click and reads as its text afterwards", async () => {
      const spoiler = page.getByRole("button", { name: "Hidden text" }).first();
      await spoiler.click();
      const opened = page.locator("[data-spoiler]").first();
      expect(await opened.getAttribute("class")).toContain("is-revealed");
      expect(await opened.getAttribute("role")).toBeNull();
      expect(await opened.getAttribute("aria-label")).toBeNull();
      expect(await page.getByRole("button", { name: "Hidden text" }).count()).toBe(2);
    }, 30_000);

    test("Enter and Space open a focused spoiler and keep the focus on it", async () => {
      for (const key of ["Enter", " "]) {
        const spoiler = page.getByRole("button", { name: "Hidden text" }).first();
        await spoiler.focus();
        const id = await spoiler.getAttribute("data-test-id");
        await page.keyboard.press(key === " " ? "Space" : key);
        const opened = page.locator(`[data-test-id="${id}"]`);
        expect(await opened.getAttribute("class")).toContain("is-revealed");
        expect(await opened.evaluate((el) => el === document.activeElement)).toBe(true);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
      }
      expect(await page.getByRole("button", { name: "Hidden text" }).count()).toBe(0);
      expect(await page.evaluate(() => window.__outerKeys)).toBe(0);
    }, 30_000);
  });
}
