// Each kind of code, drawn by QrCode.vue in a real browser at the
// smallest size a page gives it, is read back by the reader the product has.
// Run: bun test src/ui/qr.browser.test.ts
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";
import type * as Vue from "vue";
import type * as Qr from "./qr";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let page: Page;

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
  page = await (await browser.newContext({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 1 })).newPage();
  await page.goto(`${new URL(server.resolvedUrls?.local[0] ?? "").origin}/#/screens/chats-empty`);
  await page.locator(".app-frame").waitFor({ timeout: 30_000 });
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

const SECRET = "Zk3vQ8mT1xR7bLw0YcN5uHsA2dGfJ9ePqK4iVoXt6Bz";
/** [what, payload, the smallest side in pixels its page draws it at]. */
const CODES = [
  ["my code, the pile", `https://chat.getqxchat.example/app/#/join?invite=${SECRET}`, 168],
  ["invitation", `https://chat.getqxchat.example/app/#/join?invite=${SECRET}`, 220],
  ["group link", `https://chat.getqxchat.example/app/#group=${SECRET}`, 240],
  ["safety number", `QXSN:AQ${"q7Zk".repeat(21)}A`, 200],
  ["link a device", `cXhwOnBhaXI6djEB${SECRET}${SECRET}AbCdEfGhIjKl`, 180],
  ["sign in by code", "qxchat://oauth/qr#s=Zq3x9aR7mT2vK8pLx4Wd", 192],
] as const;

async function read(payload: string, size: number): Promise<string | null> {
  await page.evaluate(
    async ([value, side]) => {
      const vue = (await import(/* @vite-ignore */ String("/@id/vue"))) as typeof Vue;
      const code = (await import(/* @vite-ignore */ String("/src/ui/QrCode.vue"))) as { default: Vue.Component };
      document.querySelector("#qr-probe")?.remove();
      const host = document.body.appendChild(document.createElement("div"));
      host.id = "qr-probe";
      host.style.cssText = "position:fixed;inset:0 auto auto 0;z-index:9999;background:#101418;padding:8px";
      vue.createApp({ render: () => vue.h(code.default, { value, label: "probe", size: side }) }).mount(host);
    },
    [payload, size] as const
  );
  const shot = await page.locator("#qr-probe svg").screenshot();
  return page.evaluate(async (png) => {
    const { decodeQr } = (await import(/* @vite-ignore */ String("/src/ui/qr.ts"))) as typeof Qr;
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return decodeQr(context.getImageData(0, 0, image.width, image.height).data, image.width, image.height);
  }, shot.toString("base64"));
}

for (const [what, payload, size] of CODES) {
  test(`${what} is read at ${size} px`, async () => {
    expect(await read(payload, size)).toBe(payload);
  }, 30_000);
}

test("in high contrast the code is black on white", async () => {
  await read("x", 200);
  const fills = () => page.locator("#qr-probe svg").evaluate((svg) => [".qr-code__ground", ".qr-code__ink"].map((part) => getComputedStyle(svg.querySelector(part)!).fill));
  expect(await fills()).not.toEqual(["rgb(255, 255, 255)", "rgb(0, 0, 0)"]);
  await page.evaluate(() => (document.documentElement.dataset["contrast"] = "high"));
  expect(await fills()).toEqual(["rgb(255, 255, 255)", "rgb(0, 0, 0)"]);
}, 30_000);
