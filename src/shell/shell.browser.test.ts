// The shell in a real browser, on the harness's screens: the phone's bar, the
// row menu as a sheet, and the pile of an empty chats list.
// Run: bun test src/shell/shell.browser.test.ts
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let origin = "";

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  origin = new URL(server.resolvedUrls?.local[0] ?? "").origin;
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1440, height: 900 };
async function open(screen: string, viewport: { width: number; height: number }): Promise<Page> {
  if (!browser) throw new Error("no browser");
  const context = await browser.newContext({ viewport, locale: "en-US", reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(`${origin}/#/screens/${screen}`);
  await page.locator(".app-frame").waitFor({ timeout: 30_000 });
  return page;
}

test("the phone's bar: four places, the open one is told and its tab lies under it", async () => {
  const page = await open("chats", PHONE);
  const bar = page.locator(".place-bar");
  expect(await bar.locator("button").allInnerTexts()).toEqual(["Chats\n3", "Kêr", "Calls", "Settings"]);
  await bar.getByRole("button", { name: "Calls" }).click();
  expect(await bar.locator("[aria-current=page]").innerText()).toBe("Calls");
  const x = await bar.locator(".place-bar__half").evaluateAll((halves) => halves.map((half) => half.getBoundingClientRect().left));
  expect(x).toEqual([197, 290.5]);
  await page.context().close();
}, 60_000);

test("a row's menu is a sheet on a computer too: the focus on its first entry, the arrows move it, Escape gives it back", async () => {
  const page = await open("chats", COMPUTER);
  const row = page.getByRole("option", { name: /Ivan/ });
  await row.focus();
  await page.keyboard.press("Shift+F10");
  await page.locator(".m3-sheet").waitFor();
  const focused = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "menuitem");
  expect(await focused()).toBe("Pin");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  expect(await focused()).toBe("Mark as unread");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("conversation-ivan");
  await page.context().close();
}, 60_000);

test("a chat that calls me takes its colour, a muted one does not", async () => {
  const page = await open("chats", PHONE);
  const sheets = await page.locator(".chat-row").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.id.replace("conversation-", ""), row.getAttribute("data-sheet")])));
  expect([sheets["design"], sheets["leo"], sheets["news"], sheets["sofia"], sheets["noah"]]).toEqual(["chat", "chat", null, "red", null]);
  await page.context().close();
}, 60_000);

for (const [name, viewport] of [["phone", PHONE], ["computer", COMPUTER]] as const) {
  test(`the pile on a ${name}: one sheet open, its heading goes back to the code, the typed code sets its dash`, async () => {
    const page = await open("chats-empty", viewport);
    const expanded = () => page.locator("[data-pile-open]").evaluateAll((all) => all.filter((el) => el.getAttribute("aria-expanded") === "true").map((el) => el.getAttribute("data-pile-open")));
    await page.locator("[data-qr]").waitFor();
    expect(await expanded()).toEqual(["qr"]);
    await page.locator("[data-pile-open=code]").click();
    expect(await expanded()).toEqual(["code"]);
    expect(await page.locator("[data-qr]").count()).toBe(0);
    const field = page.locator("input[name=pile-code]");
    await field.pressSequentially("k7mp49tr");
    expect(await field.inputValue()).toBe("K7MP-49TR");
    await field.press("Enter");
    await page.getByRole("alert").waitFor();
    expect(await field.inputValue()).toBe("K7MP-49TR");
    await page.locator("[data-pile-open=code]").click();
    expect(await expanded()).toEqual(["qr"]);
    await page.context().close();
  }, 60_000);
}

test("at 200 % text every place's name stays whole inside its place, and the number beside its icon", async () => {
  for (const viewport of [PHONE, COMPUTER]) {
    const page = await open("chats", viewport);
    await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
    const cut = await page.locator(".place-bar__label:visible, .place-rail__label:visible").evaluateAll((labels) =>
      labels.filter((label) => {
        const name = label.getBoundingClientRect();
        const place = label.closest("button")?.getBoundingClientRect();
        return !place || name.left < place.left || name.right > place.right || name.height > 40;
      }).map((label) => label.textContent)
    );
    expect(cut).toEqual([]);
    const gap = await page.locator(".place-bar__count:visible, .place-rail__count:visible").evaluate((count) => {
      const icon = count.parentElement?.querySelector(".m3-icon")?.getBoundingClientRect();
      return icon ? count.getBoundingClientRect().left - icon.right : -1;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
    await page.context().close();
  }
}, 60_000);

// The keyboard: 330 px of a 844 px phone. main.ts gives the shell the height the visual viewport keeps (the window stays tall, as on an iPhone); the harness has no main.ts, so the frame gets it here.
for (const [size, width, text] of [["390 px", 390, "100%"], ["320 px", 320, "100%"], ["200 % text", 390, "200%"]] as const) {
  test(`the on-screen keyboard never covers the field, its error or its button (${size})`, async () => {
    for (const [screen, name] of [["chats-empty-code", "pile-code"], ["chats-empty-scan", "pile-link"]] as const) {
      const page = await open(screen, { width, height: 844 });
      await page.addStyleTag({ content: `:root { font-size: ${text} !important; }` });
      const field = page.locator(`input[name=${name}]`);
      await field.focus();
      if (name === "pile-code") {
        await field.pressSequentially("k7mp49tr");
        await field.press("Enter");
        await page.getByRole("alert").waitFor();
      }
      await page.locator(".app-frame").evaluate((el) => el.setAttribute("style", "flex: none; block-size: 514px"));
      await page.waitForTimeout(200);
      const covered = () => page.locator(name === "pile-code" ? ".heap__field, .heap__problem, .heap__form [type=submit]" : ".heap__field").evaluateAll((parts): string[] => {
        const room = document.querySelector(".heap__sheets")?.getBoundingClientRect();
        return parts.filter((part) => {
          const box = part.getBoundingClientRect();
          return !room || room.bottom > 514 || box.top < room.top - 1 || box.bottom > room.bottom + 1;
        }).map((part) => part.getAttribute("class") ?? "");
      });
      expect(await covered()).toEqual([]);
      await page.locator(".app-frame").evaluate((el) => el.removeAttribute("style"));
      await page.waitForTimeout(200);
      expect(await field.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.context().close();
    }
    const page = await open("chats", { width, height: 844 });
    await page.addStyleTag({ content: `:root { font-size: ${text} !important; }` });
    await page.locator(".chat-list__find").click();
    await page.locator(".app-frame").evaluate((el) => el.setAttribute("style", "flex: none; block-size: 514px"));
    const box = await page.locator(".chat-list__field").boundingBox();
    expect(box && box.y >= 0 && box.y + box.height < 514).toBe(true);
    await page.context().close();
  }, 60_000);
}

test("a feed read to its end stays at its end when the window changes size, and one left higher stays there", async () => {
  const page = await open("conversation", PHONE);
  const feed = page.locator(".feed");
  const gap = () => feed.evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight));
  await feed.evaluate((el) => (el.scrollTop = el.scrollHeight));
  for (const size of [{ width: 1280, height: 520 }, { width: 390, height: 500 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(300);
    expect(await gap()).toBeLessThanOrEqual(1);
  }
  // The page may be laid out, and the scroll told, before the size is.
  await feed.evaluate(async (el) => {
    el.style.maxBlockSize = "120px";
    el.scrollTop -= 100;
    el.dispatchEvent(new Event("scroll"));
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
  expect(await gap()).toBeLessThanOrEqual(1);
  await feed.evaluate((el) => {
    el.style.maxBlockSize = "";
  });
  await page.waitForTimeout(200);
  await feed.evaluate((el) => (el.scrollTop = 0));
  await page.waitForTimeout(100);
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(300);
  expect(await feed.evaluate((el) => el.scrollTop)).toBeLessThan(200);
  await page.context().close();
}, 60_000);

// The harness's fonts can come after the messages are drawn; so can a picture. Nobody scrolled.
test("a feed at its end stays there when what it holds grows late, even while the window changes size", async () => {
  const page = await open("conversation", PHONE);
  const feed = page.locator(".feed");
  const gap = () => feed.evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight));
  await feed.evaluate(async (el) => {
    el.scrollTop = el.scrollHeight;
    await new Promise((resolve) => setTimeout(resolve, 100));
    // In one frame: the end is set, the messages grow, and only then is the scroll told.
    const last = el.querySelector<HTMLElement>("[data-message-id]");
    if (last) last.style.paddingBlockEnd = "175px";
    el.dispatchEvent(new Event("scroll"));
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
  expect(await gap()).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 500 });
  await page.waitForTimeout(300);
  expect(await gap()).toBeLessThanOrEqual(1);
  await page.context().close();
}, 60_000);

// A message that arrives slides in from under the end: it makes the feed longer, for the time of its movement only.
test("after a message slid in, going up is still seen", async () => {
  const page = await open("conversation-long", PHONE);
  const feed = page.locator(".feed");
  await page.locator('[data-message-id="l999"]').waitFor({ timeout: 5_000 });
  await feed.evaluate(async (el) => {
    const wait = () => new Promise((resolve) => setTimeout(resolve, 150));
    const last = [...el.querySelectorAll<HTMLElement>("[data-message-id]")].at(-1);
    if (!last) return;
    last.style.translate = "0 90px";
    last.style.paddingBlockEnd = "40px";
    await wait();
    last.style.translate = "";
    await wait();
    el.scrollTop -= 900;
    await wait();
  });
  await page.locator(".message-list__jump").waitFor({ timeout: 3_000 });
  await page.context().close();
}, 60_000);

// A row grows in the frame that goes up to the button, so that scroll is not counted: the feed has left its end all the same.
test("the oldest messages, once asked for, have a way back to the latest", async () => {
  for (const viewport of [PHONE, { width: 1440, height: 900 }]) {
    const page = await open("conversation-long-older", viewport);
    const older = page.locator("[data-older-messages]");
    await page.locator('[data-message-id="l999"]').waitFor({ timeout: 5_000 });
    await older.evaluate((el: HTMLElement) => {
      const feed = el.closest(".feed");
      const row = feed?.querySelector<HTMLElement>("[data-message-id]");
      if (feed) feed.scrollTop = 0;
      if (row) row.style.paddingBlockEnd = "175px";
      el.click();
    });
    await page.locator('[data-message-id="l800"]').waitFor({ timeout: 5_000 });
    await page.click(".message-list__jump", { timeout: 3_000 });
    await page.locator('[data-message-id="l999"]').waitFor({ timeout: 3_000 });
    await page.context().close();
  }
}, 60_000);

// The keyboard again, in an open chat: the field, what it answers to and Send stay above it, the last message too.
for (const [size, width, text] of [["390 px", 390, "100%"], ["320 px", 320, "100%"], ["200 % text", 390, "200%"]] as const) {
  test(`the on-screen keyboard never covers the message field nor Send (${size})`, async () => {
    const page = await open("conversation", { width, height: 844 });
    await page.addStyleTag({ content: `:root { font-size: ${text} !important; }` });
    const field = page.locator(".composer__input");
    await field.focus();
    await field.pressSequentially("See you");
    await page.locator(".app-frame").evaluate((el) => el.setAttribute("style", "flex: none; block-size: 514px"));
    await page.waitForTimeout(300);
    for (const part of [field, page.locator(".composer__send"), page.locator(".conversation-header__name")]) {
      const box = await part.boundingBox();
      expect(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 514).toBe(true);
    }
    expect(await page.locator(".feed").evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight))).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.locator(".app-frame").evaluate((el) => el.removeAttribute("style"));
    expect(await field.evaluate((el) => el === document.activeElement)).toBe(true);
    await page.context().close();
  }, 60_000);
}

test("a run is one surface on the page's edge, ours in the page's colour; a changed key turns the page, not our messages", async () => {
  const page = await open("conversation", PHONE);
  const look = () => page.evaluate(() => {
    const colour = (sel: string) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).backgroundColor : ""; };
    const own = document.querySelector(".run.is-own")?.getBoundingClientRect();
    return { page: colour(".app-frame__detail"), own: colour(".run.is-own"), runs: [...document.querySelectorAll(".run:not(.feed__typing)")].map((run) => run.querySelectorAll("article").length), edge: own ? Math.round(innerWidth - own.right) : -1 };
  });
  const plain = await look();
  expect(plain.own).toBe(plain.page);
  expect(plain.edge).toBe(0);
  expect(plain.runs).toEqual([2, 2, 1, 1]);
  await page.goto(`${origin}/#/screens/key-changed`);
  await page.locator("[data-key-banner]").waitFor();
  const changed = await look();
  expect(changed.own).toBe(plain.own);
  expect(changed.page).not.toBe(plain.page);
  await page.context().close();
}, 60_000);

// The "@" hangs below its line's middle in SN Pro: what counts is where its ink is.
for (const text of ["100%", "200%"]) {
  test(`the @ of a mention sits in the middle of its badge, ${text} text`, async () => {
    if (!browser) throw new Error("no browser");
    const context = await browser.newContext({ viewport: PHONE, locale: "en-US", reducedMotion: "reduce", deviceScaleFactor: 4 });
    const page = await context.newPage();
    await page.goto(`${origin}/#/screens/chats`);
    await page.addStyleTag({ content: `:root { font-size: ${text} !important; }` });
    const badge = page.locator(".chat-row__count.is-mention").first();
    await badge.waitFor({ timeout: 30_000 });
    await badge.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    const shot = (await badge.screenshot()).toString("base64");
    // Ink is what differs from the badge's own colour, inside its round.
    const off = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const { width: w, height: h } = image;
      const canvas = new OffscreenCanvas(w, h).getContext("2d")!;
      canvas.drawImage(image, 0, 0);
      const data = canvas.getImageData(0, 0, w, h).data;
      const at = (x: number, y: number) => data.slice((y * w + x) * 4, (y * w + x) * 4 + 3);
      const ground = at(Math.round(w * 0.08), Math.round(h / 2));
      const far = (p: Uint8ClampedArray) => p.reduce((sum, v, i) => sum + Math.abs(v - ground[i]!), 0);
      const inked: [number, number][] = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2) < (h / 2) * 0.85) inked.push([x, y]);
      const most = Math.max(...inked.map(([x, y]) => far(at(x, y))));
      const ink = inked.filter(([x, y]) => far(at(x, y)) > most / 2);
      const middle = (values: number[]) => (Math.min(...values) + Math.max(...values) + 1) / 2;
      return { x: (middle(ink.map((p) => p[0])) - w / 2) / 4, y: (middle(ink.map((p) => p[1])) - h / 2) / 4, size: parseFloat(getComputedStyle(document.querySelector(".chat-row__count.is-mention")!).fontSize) };
    }, shot);
    console.log(text, off);
    expect(Math.abs(off.x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(off.y)).toBeLessThanOrEqual(0.5);
    await context.close();
  }, 60_000);
}
