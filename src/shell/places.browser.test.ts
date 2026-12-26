/**
 * The pages of the logged-in app that open inside it (Calls, People, a
 * group's page, search, the emoji panel), in the real ChatLayout on a worker
 * that answers from a table.
 * Run: bun test src/shell/places.browser.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
/** Every wait fails on its own, with the selector in its message. */
const WAIT = 10_000;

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

interface Look {
  readonly width?: number;
  readonly height?: number;
  readonly theme?: "light" | "dark";
  readonly text?: number;
  readonly touch?: boolean;
}
const PC = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;

async function open(screen: string, look: Look = PHONE): Promise<Page> {
  const context = await browser!.newContext({ viewport: { width: look.width ?? 390, height: look.height ?? 844 }, colorScheme: look.theme ?? "dark", reducedMotion: "reduce", hasTouch: look.touch ?? false });
  await context.addInitScript((theme) => {
    localStorage.setItem("qxchat2:locale", "en");
    localStorage.setItem("qxchat2:appearance", JSON.stringify({ theme }));
  }, look.theme ?? "dark");
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT);
  await page.goto(`${origin}/#/screens/${screen}`);
  await page.waitForSelector(".app-frame", { timeout: 60_000 });
  if (look.text) await page.evaluate((size) => (document.documentElement.style.fontSize = `${size}%`), look.text);
  // Only the screens on the real layout say when their fake worker answered.
  if (screen.startsWith("app-")) await page.waitForFunction(() => document.documentElement.dataset["layout"] === "ready");
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const close = (page: Page): Promise<void> => page.context().close();
const wide = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
/** Buttons on screen under 48 px, or with words cut. */
const badButtons = (page: Page, inside: string): Promise<string[]> =>
  page.evaluate((root) => [...document.querySelectorAll<HTMLElement>(`${root} button`)].filter((b) => b.checkVisibility()).flatMap((b) => {
    const box = b.getBoundingClientRect();
    const name = b.getAttribute("aria-label") ?? b.textContent.trim();
    // A target may reach past the box (IconButton's ::after).
    const reach = Number.parseFloat(getComputedStyle(b, "::after").blockSize) || 0;
    return [...(Math.max(box.height, reach) < 47.5 ? [`${name}: ${Math.round(box.height)} high`] : []), ...(b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).overflow !== "visible" ? [`${name}: cut`] : []), ...(name ? [] : ["a button without a name"])];
  }), inside);

describe("the calls", () => {
  test("a computer shows the newest call's person beside the list; another row runs into its page", async () => {
    const page = await open("app-calls", PC);
    expect(await page.locator(".caller__name").innerText()).toBe("Ana Morel");
    await page.locator("[data-call-open]", { hasText: "Léo Martin" }).click();
    expect(await page.locator(".caller__name").innerText()).toBe("Léo Martin");
    const [row, pane] = await Promise.all([page.locator(".call-log__row.is-active").boundingBox(), page.locator(".app-frame__detail").boundingBox()]);
    expect(Math.abs(row!.x + row!.width - pane!.x)).toBeLessThanOrEqual(1);
    await page.waitForFunction(() => new Set([".call-log__row.is-active", ".app-frame__detail"].map((s) => getComputedStyle(document.querySelector(s)!).backgroundColor)).size === 1);
    await close(page);
  }, 60_000);

  test("a call touched opens in place; deleted, the person's page stays and the list has one less", async () => {
    const page = await open("app-calls", PC);
    const rows = await page.locator("[data-call-entry]").count();
    await page.locator("[data-call-with] button").nth(1).click();
    expect(await page.locator("[data-call-duration]").innerText()).toBe("4:18");
    await page.locator("[data-call-delete]").click();
    await page.waitForFunction((n) => document.querySelectorAll("[data-call-entry]").length === n, rows - 1);
    expect(await page.locator(".caller__name").innerText()).toBe("Ana Morel");
    await close(page);
  }, 60_000);

  test("on a phone the page takes the screen, the arrow comes back, and Message opens the chat", async () => {
    const page = await open("app-calls");
    expect(await page.locator("[data-caller]").count()).toBe(0);
    await page.locator("[data-call-open]").first().click();
    await page.locator("[data-caller-back]").click();
    await page.locator("[data-call-open]").first().click();
    await page.locator("[data-caller-message]").click();
    await page.locator('textarea[name="message"]').waitFor();
    await close(page);
  }, 60_000);

  test("clearing asks first; then the page is empty, over both columns", async () => {
    const page = await open("app-calls", PC);
    await page.locator("[data-call-history-clear]").click();
    expect(await page.locator("[data-call-entry]").count()).toBeGreaterThan(0);
    await page.locator("[data-call-history-clear-yes]").click();
    await page.locator(".call-log__none").waitFor();
    expect((await page.locator(".call-log__none").boundingBox())!.width).toBeGreaterThan(1200);
    await close(page);
  }, 60_000);

  test("fits 320 px with text at 200 %, every button in reach", async () => {
    const page = await open("app-calls-long", { width: 320, text: 200 });
    expect([await wide(page), await badButtons(page, "[data-call-history]")]).toEqual([0, []]);
    await page.locator("[data-call-open]").first().click();
    await page.locator("[data-caller]").waitFor();
    expect([await wide(page), await badButtons(page, "[data-caller]")]).toEqual([0, []]);
    await close(page);
  }, 60_000);
});

describe("the people", () => {
  test("everyone by name, a shield for who was verified, the first one beside the list", async () => {
    const page = await open("app-people", PC);
    const names = await page.locator("[data-person] .call-log__name > :first-child").allInnerTexts();
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    expect(await page.locator(".caller__name").innerText()).toBe(names[0]!);
    expect(await page.locator("[data-person]", { hasText: "Ana Morel" }).innerText()).toContain("verified");
    await close(page);
  }, 60_000);

  test("the search narrows the list and says when nobody is left; Escape brings everyone back", async () => {
    const page = await open("app-people", PC);
    const field = page.locator('input[name="people-search"]');
    await field.fill("mar");
    expect(await page.locator("[data-person]").count()).toBe(1);
    await field.fill("zzz");
    expect(await page.locator('[data-people] [role="status"]').innerText()).toBe("Nobody found");
    await field.press("Escape");
    expect(await page.locator("[data-person]").count()).toBe(8);
    await close(page);
  }, 60_000);

  test("from the keyboard: a person, then the message field of the chat", async () => {
    const page = await open("app-people", PC);
    await page.locator("[data-person]", { hasText: "Léo" }).focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector(".caller__name")?.textContent === "Léo Martin");
    await page.locator("[data-caller-message]").press("Enter");
    await page.waitForFunction(() => document.activeElement?.matches('textarea[name="message"]'));
    await close(page);
  }, 60_000);

  test("a key that changed: the warning sign, in the list, on the page and in Calls, never a check", async () => {
    for (const [screen, row] of [["app-people-alarm", "[data-person]"], ["app-calls-alarm", "[data-call-open]"]] as const) {
      const page = await open(screen, PC);
      const theirs = page.locator(row, { hasText: "Ana Morel" }).first();
      expect(await theirs.locator('.call-log__name [aria-label="Key changed"]').count()).toBe(1);
      expect(await theirs.innerText()).not.toContain("verified");
      await theirs.click();
      await page.locator('.caller__name [aria-label="Key changed"]').waitFor();
      expect(await page.locator('[aria-label="Key changed"]').count()).toBeGreaterThan(1);
      await close(page);
    }
  }, 90_000);

  test("fits 320 px with text at 200 %, every button in reach", async () => {
    const page = await open("app-people-long", { width: 320, text: 200 });
    expect([await wide(page), await badButtons(page, "[data-people]")]).toEqual([0, []]);
    await close(page);
  }, 60_000);

  test("nobody yet: one thing to do", async () => {
    const page = await open("app-people-empty", PC);
    expect(await page.locator("[data-people] button").count()).toBe(1);
    expect(await page.locator("[data-caller]").count()).toBe(0);
    await close(page);
  }, 60_000);
});

describe("a group's page", () => {
  const MEMBERS = "[data-subject=members]";
  const lines = (page: Page): Promise<string[]> => page.locator("[data-subject]").evaluateAll((all) => all.map((el) => el.getAttribute("data-subject") ?? ""));
  const sent = (page: Page): Promise<unknown> => page.evaluate((): unknown => Reflect.get(window, "coreChanges"));

  test("the chat says how many wait; its picture opens the requests, and the page is no dialog", async () => {
    const page = await open("app-group-chat", PC);
    expect((await page.locator("[data-header-waiting]").innerText()).trim()).toBe("2 waiting");
    await page.locator("[data-group-header] .conversation-header__who").click();
    await page.locator("[data-group-info=requests]").waitFor();
    expect(await page.locator("[role=dialog]").count()).toBe(0);
    expect(await lines(page)).toEqual(["group", "members", "requests", "invite", "rights", "messages", "notifications", "media", "leave"]);
    await close(page);
  }, 60_000);

  test("Escape gives the chat back with its words and its place, and the focus on what opened the page", async () => {
    const page = await open("app-group-chat", PC);
    await page.locator("textarea").first().fill("not sent yet");
    const list = page.locator(".message-list, [data-message-list]").first();
    await list.evaluate((el) => (el.scrollTop = 120));
    const before = await list.evaluate((el) => el.scrollTop);
    await page.locator("[data-group-header] .conversation-header__info").click();
    await page.locator("[data-group-info]").waitFor();
    expect(await page.locator(".app-frame__detail").evaluate((el) => (el as HTMLElement).inert)).toBe(true);
    await page.keyboard.press("Escape");
    await page.locator("[data-group-info]").waitFor({ state: "detached" });
    expect(await page.locator("textarea").first().inputValue()).toBe("not sent yet");
    expect(await list.evaluate((el) => el.scrollTop)).toBe(before);
    await page.waitForFunction(() => document.activeElement?.classList.contains("conversation-header__info"));
    await close(page);
  }, 60_000);

  test("who is only a member has what they may use, and reads the description", async () => {
    const page = await open("app-group-member", PC);
    expect(await lines(page)).toEqual(["group", "members", "notifications", "media", "leave"]);
    expect(await page.locator("[data-group-description]").count()).toBe(1);
    expect(await page.locator("[data-group-about-save]").count()).toBe(0);
    await page.locator(MEMBERS).click();
    await page.locator("[data-member]", { hasText: "Noah" }).click();
    expect(await page.locator("[data-member-remove], [data-member-role]").count()).toBe(0);
    await close(page);
  }, 60_000);

  test("the open line runs into its page, for each subject", async () => {
    const page = await open("app-group", PC);
    for (const subject of ["group", "members", "requests", "invite", "rights", "messages", "notifications", "media"]) {
      await page.locator(`[data-subject=${subject}]`).click();
      await page.locator(`[data-group-subject=${subject}]`).waitFor();
      await page.waitForFunction(() => {
        const [line, pane] = [".group-line.is-open", ".group-page__page"].map((s) => document.querySelector(s)!);
        const [a, b] = [line!.getBoundingClientRect(), pane!.getBoundingClientRect()];
        return Math.abs(a.right - b.left) <= 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && b.top >= 7 && b.bottom <= innerHeight && getComputedStyle(line!).backgroundColor === getComputedStyle(pane!).backgroundColor;
      });
    }
    await close(page);
  }, 60_000);

  test("requests: one answer, then the next has the focus; the last answered, the line goes", async () => {
    const page = await open("app-group", PC);
    await page.locator("[data-subject=requests]").click();
    await page.locator("[data-approve]").first().click();
    await page.waitForFunction(() => document.querySelectorAll("[data-join-request]").length === 1 && document.activeElement?.hasAttribute("data-approve"));
    expect(await page.locator("[data-join-requests-all]").count()).toBe(0);
    await page.keyboard.press("Enter");
    await page.locator("[data-subject=requests]").waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.hasAttribute("data-subject"));
    expect(await sent(page)).toEqual([{ kind: "decide", request: "r1", accept: true }, { kind: "decide", request: "r2", accept: true }]);
    await close(page);
  }, 60_000);

  test("all accepted, the second refused: it stays and the page says so", async () => {
    const page = await open("app-group-tired", PC);
    await page.locator("[data-subject=requests]").click();
    await page.locator("[data-approve-all]").click();
    await page.locator("[data-group-subject=requests] [role=alert]").waitFor();
    expect(await page.locator("[data-join-request]").allInnerTexts().then((all) => all.map((words) => words.split("\n")[0]))).toEqual(["Yann Le Bihan"]);
    await close(page);
  }, 60_000);

  test("two hundred members: the search finds one, or says nobody", async () => {
    const page = await open("app-group-crowd", PC);
    await page.locator(MEMBERS).click();
    expect(await page.locator("[data-member]").count()).toBe(200);
    const field = page.locator("[data-group-member-search]");
    await field.fill("guest 194");
    expect(await page.locator("[data-member]").count()).toBe(1);
    await field.fill("zzz");
    await page.locator("[data-group-member-none]").waitFor();
    await close(page);
  }, 60_000);

  test("the roles are offered from the least to the most: Member, Moderator, Admin", async () => {
    const page = await open("app-group", PC);
    await page.locator(MEMBERS).click();
    await page.locator("[data-member]", { hasText: "Noah" }).click();
    const words = (await page.locator("[data-member-role]").innerText()).split("\n").map((word) => word.trim()).filter((word) => ["Member", "Moderator", "Admin"].includes(word));
    expect(words).toEqual(["Member", "Moderator", "Admin"]);
    await close(page);
  }, 60_000);

  test("to remove and ban asks, with the focus on Cancel; done, the member is gone", async () => {
    const page = await open("app-group", PC);
    await page.locator(MEMBERS).click();
    await page.locator("[data-member]", { hasText: "Noah" }).click();
    await page.locator("[data-member-ban]").click();
    await page.waitForFunction(() => document.activeElement?.hasAttribute("data-question-no"));
    expect(await sent(page)).toEqual([]);
    await page.locator("[data-member-confirm-yes]").click();
    await page.locator("[data-group-question]").waitFor({ state: "detached" });
    expect(await page.locator("[data-member]", { hasText: "Noah" }).count()).toBe(0);
    await close(page);
  }, 60_000);

  test("refused, the whole question is red and the same button tries again", async () => {
    const page = await open("app-group-refuse", PC);
    await page.locator("[data-subject=leave]").click();
    await page.locator("[data-group-leave-yes]").click();
    await page.locator("[data-group-question][data-sheet=red] [role=alert]").waitFor();
    await page.locator("[data-group-leave-yes]").click();
    await page.waitForFunction(() => (Reflect.get(window, "coreChanges") as unknown[]).length === 2);
    await close(page);
  }, 60_000);

  test("a link revoked leaves the list and the line's count", async () => {
    const page = await open("app-group", PC);
    await page.locator("[data-subject=invite]").click();
    expect(await page.locator("[data-subject=invite]").innerText()).toContain("1");
    await page.locator("[data-invite-revoke]").click();
    await page.locator("[data-invite-link-row]").waitFor({ state: "detached" });
    expect(await page.locator("[data-subject=invite]").innerText()).not.toContain("1");
    await close(page);
  }, 60_000);

  test("permissions saved, then changed again: a late reading of the group takes nothing back", async () => {
    const page = await open("app-group", PC);
    await page.locator("[data-subject=rights]").click();
    const pane = page.locator("[data-group-subject=rights]");
    const [calls, admins] = [pane.getByRole("switch", { name: "Group calls" }), pane.getByRole("switch", { name: "Only admins start calls" })];
    const before = await calls.isChecked();
    await calls.click();
    await page.locator("[data-group-settings-save]").click();
    await pane.getByRole("status").filter({ hasText: "Saved" }).waitFor({ state: "attached" });
    await calls.click();
    await page.evaluate(async () => {
      const store = "/src/qxp2/store/groups.ts";
      await ((await import(store)) as { groups: { load(id: string): Promise<void> } }).groups.load("g-1");
    });
    expect(await calls.isChecked()).toBe(before);
    expect(await admins.count()).toBe(1);
    await page.locator("[data-group-settings-save]").click();
    await page.waitForFunction(() => (Reflect.get(window, "coreChanges") as unknown[]).length === 2);
    expect(await sent(page)).toEqual([{ kind: "policy", change: { callsEnabled: !before } }, { kind: "policy", change: { callsEnabled: before } }]);
    await close(page);
  }, 60_000);

  test("on a phone: member, members, lines, chat, one step at a time", async () => {
    const page = await open("app-group", PHONE);
    await page.locator(MEMBERS).click();
    await page.locator("[data-member]", { hasText: "Noah" }).click();
    await page.locator("[data-member-sheet]").waitFor();
    await page.keyboard.press("Escape");
    await page.locator("[data-group-members]").waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-subject") === "members");
    await page.locator(".group-page__back").click();
    await page.locator("[data-group-info]").waitFor({ state: "detached" });
    expect(await page.locator("[data-group-header]").isVisible()).toBe(true);
    await close(page);
  }, 60_000);

  test("the description's field and its button stay above an on-screen keyboard", async () => {
    const page = await open("app-group", { width: 390, height: 420 });
    await page.locator("[data-subject=group]").click();
    await page.locator("[data-group-description-field]").focus();
    const boxes = await Promise.all(["[data-group-description-field]", "[data-group-about-save]"].map((s) => page.locator(s).boundingBox()));
    for (const box of boxes) expect(box!.y + box!.height).toBeLessThanOrEqual(420);
    await close(page);
  }, 60_000);

  test("fits 320 px with text at 200 %, and a window of 899 has the phone's pages", async () => {
    const page = await open("app-group-long", { width: 320, height: 700, text: 200 });
    for (const subject of ["group", "members", "requests", "invite", "rights", "messages", "notifications", "media"]) {
      expect(await badButtons(page, ".group-page")).toEqual([]);
      await page.locator(`[data-subject=${subject}]`).click();
      await page.locator(`[data-group-subject=${subject}]`).waitFor();
      const out = await page.locator(".group-page").evaluate((el) => (el.scrollWidth > el.clientWidth ? [...el.querySelectorAll("*")].filter((x) => x.getBoundingClientRect().right > innerWidth).map((x) => x.className) : []));
      expect([subject, await wide(page), out]).toEqual([subject, 0, []]);
      expect(await badButtons(page, ".group-page")).toEqual([]);
      await page.locator(".group-page__back").click();
    }
    await close(page);
    const middle = await open("app-group", { width: 899, height: 800 });
    expect(await middle.locator("[data-group-info=lines]").count()).toBe(1);
    await close(middle);
  }, 60_000);
});

describe("the emoji panel", () => {
  const CELL = ".emoji-picker__cell";

  test("on a phone it goes on under the field in the page's colour; on a computer it rises from the foot", async () => {
    const phone = await open("app-emoji", PHONE);
    const [form, panel] = await Promise.all([phone.locator(".composer__row").boundingBox(), phone.locator(".emoji-picker").boundingBox()]);
    expect([panel!.x, panel!.width, Math.round(panel!.y + panel!.height)]).toEqual([0, 390, 844]);
    expect(panel!.y).toBeGreaterThanOrEqual(form!.y + form!.height);
    expect(await phone.evaluate(() => getComputedStyle(document.querySelector(".emoji-picker")!).backgroundColor === getComputedStyle(document.querySelector(".app-frame__detail")!).backgroundColor)).toBe(true);
    expect(await badButtons(phone, ".emoji-picker")).toEqual([]);
    await close(phone);
    const pc = await open("app-emoji", PC);
    const [row, box] = await Promise.all([pc.locator(".composer__row").boundingBox(), pc.locator(".emoji-picker").boundingBox()]);
    expect([box!.width, Math.round(box!.x + box!.width)]).toEqual([496, Math.round(row!.x + row!.width)]);
    expect(await pc.locator("[role=tab]").count()).toBe(10);
    await close(pc);
  }, 60_000);

  test("from the keyboard: a tone, a group, along the grid, an emoji; Escape goes back to its button", async () => {
    const page = await open("app-emoji", PC);
    await page.locator(".emoji-picker__hand").focus();
    await page.keyboard.press("Enter");
    await page.locator(".emoji-picker__tone").nth(3).focus();
    await page.keyboard.press("Enter");
    await page.locator("[role=tab][aria-selected=true]").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(await page.locator("[role=tab][aria-selected=true]").getAttribute("aria-label")).toBe("People and body");
    expect(await page.locator(`${CELL}[tabindex="0"]`).count()).toBe(1);
    await page.locator(CELL).first().focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    expect(await page.locator("textarea").first().inputValue()).toBe("🤚🏽");
    await page.keyboard.press("Escape");
    await page.locator(".emoji-picker").waitFor({ state: "detached" });
    await close(page);
  }, 60_000);

  test("eight hundred emoji scroll without holding the page up, and only those near the window are drawn", async () => {
    const page = await open("app-emoji", PC);
    await page.locator(".emoji-picker__search-input").fill("f");
    await page.waitForFunction((cell) => document.querySelectorAll(cell).length > 800, CELL);
    const skipped = await page.locator(CELL).evaluateAll((all) => all.filter((el) => !el.firstElementChild!.checkVisibility({ contentVisibilityAuto: true })).length);
    expect(skipped).toBeGreaterThan(400);
    // What the page itself holds up: this machine paints without a graphics card, its frames say nothing.
    const slowest = await page.locator(".emoji-picker__results").evaluate(async (el) => {
      await new Promise((done) => setTimeout(done, 500));
      let worst = 0;
      const watch = new PerformanceObserver((list) => (worst = Math.max(worst, ...list.getEntries().map((e) => e.duration))));
      watch.observe({ type: "longtask" });
      for (let i = 0; i < 60; i++) {
        el.scrollTop += 120;
        await new Promise(requestAnimationFrame);
      }
      await new Promise((done) => setTimeout(done, 100));
      watch.disconnect();
      return worst;
    });
    expect(slowest).toBeLessThan(250);
    await close(page);
  }, 60_000);

  test("nothing found is said, and an emoji in a sentence leaves its line as high as the others", async () => {
    const page = await open("app-emoji", PC);
    await page.locator(".emoji-picker__search-input").fill("xqxq");
    expect(await page.locator(".emoji-picker__none").innerText()).toBe("No emoji found");
    const heights = await page.evaluate(() => {
      const text = document.querySelector(".bubble__text")!;
      const high = (html: string): number => ((text.innerHTML = html), text.getBoundingClientRect().height);
      return [high("yes"), high('yes <span class="emoji">🔥</span>')];
    });
    expect(heights[1]).toBe(heights[0]);
    await close(page);
  }, 60_000);

  test("any emoji as a reaction: beside the message on a computer, from the bottom on a phone", async () => {
    for (const look of [PC, PHONE]) {
      const page = await open("app-group-chat", look);
      const bubble = page.locator(".msg .bubble").last();
      if (look === PC) {
        await bubble.hover();
        await page.getByRole("button", { name: "React", exact: true }).last().click();
        await page.getByRole("button", { name: "More reactions" }).click();
      } else {
        await bubble.click({ button: "right" });
        await page.locator(".message-menu__reaction .m3-icon").click();
      }
      const picker = page.locator("[data-reaction-picker]");
      await picker.waitFor();
      await page.waitForTimeout(500);
      const box = (await picker.boundingBox())!;
      if (look === PC) expect([box.width, box.y >= 12, box.y + box.height <= 888]).toEqual([496, true, true]);
      else expect([box.x, Math.round(box.y + box.height)]).toEqual([0, 844]);
      expect(await picker.locator(".emoji-picker__fast").count()).toBe(6);
      await page.keyboard.press("Escape");
      await picker.waitFor({ state: "detached" });
      await close(page);
    }
  }, 60_000);
});

describe("the search", () => {
  const FIELD = 'input[name="chat-search"]';
  const HIT = "[data-msg-search-hit]";
  const focused = (page: Page): Promise<string | null> => page.evaluate(() => document.activeElement?.getAttribute("name") ?? null);

  test("a space stands between who said it and what was said", async () => {
    const page = await open("app-chats", PC);
    await page.keyboard.press("Control+k");
    await page.locator(FIELD).fill("power");
    await page.locator(HIT).first().waitFor();
    const lines = await page.locator(".find-row__text:has(.find-row__who)").allInnerTexts();
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((line) => !/^[^:]+:\s\S/.test(line))).toEqual([]);
    await close(page);
  }, 60_000);

  test("a found word has one rounded mark, in the results and in the message, and no letter moves", async () => {
    for (const [name, look] of [["pc", PC], ["phone", PHONE]] as const) {
      const page = await open("app-chats", look);
      await page.keyboard.press("Control+k");
      await page.locator(FIELD).fill("power");
      await page.locator(HIT).first().waitFor();
      const shape = (of: string) => page.locator(of).first().evaluate((mark) => {
        const s = getComputedStyle(mark);
        return [s.borderTopLeftRadius, s.paddingLeft, s.paddingRight, s.paddingTop, s.marginLeft, s.marginRight, s.getPropertyValue("box-decoration-break") || s.getPropertyValue("-webkit-box-decoration-break")];
      });
      const listed = await shape(".find-row__text .find-mark");
      await page.locator(HIT).first().click();
      await page.locator("[data-message-id] .find-mark").first().waitFor();
      const read = await shape("[data-message-id] .find-mark");
      expect(read).toEqual(listed);
      expect(Number.parseFloat(read[0]!)).toBeGreaterThan(0);
      expect(Number.parseFloat(read[1]!) + Number.parseFloat(read[4]!)).toBe(0);
      expect(read.at(-1)).toBe("clone");
      // Seen, not only there: a ground of its own, and letters that stand on it, in our bubbles and theirs.
      const paints = await page.locator("[data-message-id] .find-mark").first().evaluate((mark) => {
        const ground = getComputedStyle(mark).backgroundColor;
        let under = mark.parentElement;
        while (under && getComputedStyle(under).backgroundColor === "rgba(0, 0, 0, 0)") under = under.parentElement;
        return { ground, letters: getComputedStyle(mark).color, bubble: under ? getComputedStyle(under).backgroundColor : "", own: !!mark.closest(".is-own") };
      });
      console.log("PAINT", JSON.stringify(paints));
      expect([paints.ground, paints.letters === paints.ground, paints.ground === paints.bubble]).not.toContain("rgba(0, 0, 0, 0)");
      expect([paints.letters === paints.ground, paints.ground === paints.bubble]).toEqual([false, false]);
      await page.screenshot({ path: `shots-out/mark-${name}.png` });
      // Theirs too ("yes" and "power strip" are always ours in this thread, "clean" always theirs).
      await page.keyboard.press("Control+k");
      await page.locator(FIELD).fill("clean");
      // Not the first row at once: the hits of "power" are still there for a moment.
      await page.locator(HIT).filter({ hasText: "clean" }).first().click();
      const theirs = "[data-message-id]:not(.is-own):not(:has(.is-own)) .find-mark";
      await page.locator(theirs).first().waitFor();
      expect(await shape(theirs)).toEqual(listed);
      await close(page);
    }
  }, 60_000);

  test("on a computer: words, the hits, one read beside them, up and down, and the words marked in the chat", async () => {
    const page = await open("app-chats", PC);
    await page.keyboard.press("Control+k");
    expect(await focused(page)).toBe("chat-search");
    expect(await page.locator("[data-search-face]").count()).toBe(5);
    await page.locator(FIELD).fill("p");
    await page.waitForTimeout(400);
    expect(await page.locator("[data-msg-search-none]").count()).toBe(0);
    await page.locator(FIELD).fill("power");
    await page.locator(HIT).first().waitFor();
    const many = await page.locator(HIT).count();
    expect(await page.locator(HIT).first().locator("mark").innerText()).toBe("power");
    expect(await page.locator("[data-search-said]").innerText()).toBe(`${many} messages found`);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.locator("[data-search-place]").getByText(`2 of ${many}`).waitFor();
    expect(await focused(page)).toBe("chat-search");
    await page.waitForFunction(() => [...document.querySelectorAll("[data-message-id] .find-mark")].map((m) => m.textContent).join() === "power");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement?.closest("[data-message-id]")?.textContent?.includes("power strip"));
    // Nothing of it is written down.
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("power");
    await page.locator(FIELD).focus();
    await page.keyboard.press("Escape");
    expect(await page.locator("[data-search-recent]").innerText()).toBe("power");
    await page.keyboard.press("Escape");
    await page.locator("#conversation-c-0").waitFor();
    expect(await page.locator("[data-message-id] .find-mark").count()).toBe(0);
    await close(page);
  }, 60_000);

  test("Ctrl+F in a chat puts it in the sentence; Backspace takes it away; nothing found offers one piece less", async () => {
    const page = await open("app-group-chat", PC);
    await page.locator("#conversation-c-0").click();
    await page.locator('textarea[name="message"]').press("Control+f");
    await page.locator('[data-search-piece="chat"]').getByText("Ana Morel").waitFor();
    await page.keyboard.type("power");
    await page.locator(HIT).first().waitFor();
    const inside = await page.locator(HIT).count();
    await page.locator('[data-search-piece="chat"]').click();
    await page.waitForFunction(([hit, n]) => document.querySelectorAll(hit).length > n, [HIT, inside] as const);
    await page.locator("[data-search-empty]").click();
    await page.locator('[data-search-face="c-1"]').click();
    await page.keyboard.type("power");
    const less = page.locator("[data-search-fewer]");
    await less.waitFor();
    expect(await page.locator("[data-msg-search-none]").innerText()).toBe("No message found");
    await less.click();
    await page.locator(HIT).first().waitFor();
    await page.locator(FIELD).fill("");
    await page.locator('[data-search-face="c-0"]').click();
    await page.keyboard.press("Backspace");
    expect(await page.locator("[data-search-piece]").count()).toBe(0);
    await close(page);
  }, 60_000);

  test("a name is a chat to open, or, after other words, a piece to take", async () => {
    const page = await open("app-chats", PC);
    await page.locator(FIELD).fill("power ana");
    // Nobody wrote both: the hits are the ones of that chat.
    await page.locator(HIT).first().waitFor();
    await page.locator('[data-search-offer="c-0"]').click();
    expect(await page.locator(FIELD).inputValue()).toBe("power");
    await page.locator('[data-search-piece="chat"]').waitFor();
    await page.locator("[data-search-empty]").click();
    await page.locator(FIELD).fill("ana");
    expect(await page.locator('[data-search-name="c-0"] mark').innerText()).toBe("Ana");
    await page.locator('[data-search-name="c-0"]').click();
    await page.locator('#conversation-c-0[aria-selected="true"]').waitFor();
    await close(page);
  }, 60_000);

  test("a kind: files, links and photos of every chat, then of one", async () => {
    const page = await open("app-chats", PC);
    await page.locator(FIELD).focus();
    await page.locator("[data-search-kind=files]").click();
    await page.locator(HIT).first().waitFor();
    expect(await page.locator(HIT).count()).toBe(10);
    await page.locator("[data-search-kind=media]").click();
    await page.locator(".find-photo").first().waitFor();
    // Each is one square, with nothing cut under it.
    expect(await page.locator(".find-photo").evaluateAll((all) => all.every((p) => p.scrollHeight <= p.clientHeight + 1 && (p as HTMLElement).innerText.trim() === ""))).toBe(true);
    await page.locator("[data-search-kind=links]").click();
    await page.locator(".find-photo").first().waitFor({ state: "detached" });
    await page.locator(HIT).last().click();
    await page.locator("[data-search-place]").getByText("4 of 4").waitFor();
    expect(await page.locator("[data-search-kind=links]").getAttribute("aria-pressed")).toBe("true");
    await page.locator(FIELD).fill("power");
    expect(await page.locator("[data-search-kind=links]").getAttribute("aria-pressed")).toBe("false");
    await close(page);
  }, 60_000);

  test("on a phone: from a chat, its messages, one read with the bar in place of the field, and back", async () => {
    const page = await open("app-group-chat", { ...PHONE, touch: true });
    await page.keyboard.press("Control+f");
    await page.locator('[data-search-piece="chat"]').waitFor();
    expect(await page.locator(".app-frame__bar").isVisible()).toBe(false);
    await page.keyboard.type("power");
    await page.locator(".find-cut").first().waitFor();
    await page.locator(".find-cut").first().click();
    const jump = page.locator("[data-search-jump]");
    await jump.waitFor();
    expect(await page.locator(".composer").count()).toBe(0);
    expect(await page.locator("[data-search-newer]").isDisabled()).toBe(true);
    await page.locator("[data-search-older]").click();
    await jump.getByText(/^2 of/).waitFor();
    await page.locator(".conversation-header").getByRole("button", { name: "Back" }).click();
    await page.locator(".find-cut").first().waitFor();
    await page.locator(".find-cut").first().click();
    await jump.getByRole("button", { name: "Close the search" }).click();
    await page.locator(".composer").waitFor();
    await close(page);
  }, 60_000);

  test("waiting, refused, and 320 px with text at 200 %", async () => {
    const wait = await open("app-chats-wait", PC);
    await wait.locator(FIELD).fill("power");
    await wait.locator("[data-msg-search] [role=progressbar]").waitFor();
    await close(wait);
    const refused = await open("app-chats-refuse", PC);
    await refused.locator(FIELD).fill("power");
    expect(await refused.locator("[data-search-failed]").getAttribute("data-sheet")).toBe("red");
    await close(refused);
    const small = await open("app-group-chat", { width: 320, height: 640, text: 200, touch: true });
    await small.keyboard.press("Control+f");
    await small.locator(FIELD).fill("power");
    await small.locator(HIT).first().scrollIntoViewIfNeeded();
    expect(await small.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    expect(await small.locator('[data-search-piece="chat"]').isVisible()).toBe(true);
    // With the on-screen keyboard up, the field and a hit stay in sight.
    await small.setViewportSize({ width: 320, height: 420 });
    expect((await small.locator(FIELD).boundingBox())!.y).toBeLessThan(420);
    await close(small);
  }, 60_000);
});

describe("a new group", () => {
  const start = async (screen: string, look: Look): Promise<Page> => {
    const page = await open(screen, look);
    await page.locator(".app-frame__new, .place-rail__new").locator("visible=true").first().click();
    await page.locator("[role=dialog]").getByText("New group").click();
    await page.locator("[data-group-create]").waitFor();
    return page;
  };
  const NAME = "[data-group-create] textarea";
  const sheet = (page: Page): Promise<string | null> => page.locator("[data-group-create]").getAttribute("data-sheet");

  test("one button, inside the chosen kind; the arrows choose; created, the group opens", async () => {
    for (const look of [PHONE, PC]) {
      const page = await start("app-chats", look);
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("TEXTAREA");
      expect(await page.locator(".new-group__kind.is-open [data-group-create-submit]").count()).toBe(1);
      expect(await page.locator("[data-group-create-submit]").count()).toBe(1);
      await page.locator("[data-group-kind=classic]").focus();
      await page.keyboard.press("ArrowDown");
      expect(await page.locator("[data-group-create] [aria-checked=true]").getAttribute("data-group-kind")).toBe("community");
      expect(await page.locator("[data-group-create-submit]").count()).toBe(1);
      expect(await badButtons(page, "[data-group-create]")).toEqual([]);
      await page.locator(NAME).fill("LAN in Brest");
      expect(await page.locator(".new-group__tile").innerText()).toBe("LB");
      await page.locator(NAME).press("Enter");
      await page.locator("[data-group-header]").waitFor();
      expect(await page.locator("[data-group-create]").count()).toBe(0);
      await close(page);
    }
  }, 90_000);

  test("empty, too long, refused: the page is red, the error is its title, the name stays", async () => {
    const page = await start("app-chats-refuse", PHONE);
    await page.locator("[data-group-create-submit]").click();
    expect(await sheet(page)).toBe("red");
    expect(await page.locator("[role=alert]").innerText()).toContain("Give the group a name");
    const long = "a very long name ".repeat(5);
    await page.locator(NAME).fill(long);
    expect(await sheet(page)).toBe("gold");
    await page.locator(NAME).press("Enter");
    expect(await sheet(page)).toBe("red");
    await page.locator(NAME).fill("Hikers");
    await page.locator("[data-group-create-submit]").click();
    await page.locator("[role=alert]").waitFor();
    expect(await sheet(page)).toBe("red");
    expect(await page.locator(NAME).inputValue()).toBe("Hikers");
    await page.keyboard.press("Escape");
    await page.locator("[data-group-create]").waitFor({ state: "detached" });
    await close(page);
  }, 60_000);

  test("while it is made: the cube, the name, the sentence", async () => {
    const page = await start("app-chats-wait", PC);
    await page.locator(NAME).fill("Hikers");
    await page.locator(NAME).press("Enter");
    await page.locator("[data-group-pending] [data-cube=busy]").waitFor();
    expect(await page.locator("[data-group-pending]").innerText()).toContain("Hikers");
    await close(page);
  }, 60_000);

  test("the on-screen keyboard leaves the name and its error in sight, at 320 px and 200 % too", async () => {
    for (const look of [PHONE, { width: 320, height: 640, text: 200 }]) {
      const page = await start("app-chats", look);
      await page.locator(NAME).press("Enter");
      await page.setViewportSize({ width: look.width, height: Math.round(look.height * 0.6) });
      await page.waitForFunction((bottom) => {
        const r = document.querySelector("[data-group-create] textarea")!.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= bottom;
      }, Math.round(look.height * 0.6));
      if (!("text" in look)) expect((await page.locator("[data-group-create-submit]").boundingBox())!.y).toBeLessThan(look.height * 0.6 - 40);
      expect(await wide(page)).toBe(0);
      await close(page);
    }
  }, 60_000);
});

test("a photo or a voice note coming moves nothing: as high while it loads, when it fails, and once here", async () => {
  const page = await open("attachment-phases");
  const heights = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-attachment]")].map((a) => `${a.dataset["attachment"]} ${Math.round(a.getBoundingClientRect().height)}`));
  expect(heights).toHaveLength(8);
  expect([...new Set(heights)]).toHaveLength(2);
  await close(page);
}, 60_000);

describe("the call", () => {
  const ROOM = ".call-room";
  /** What is out of the window, or smaller than a finger. */
  const lost = (page: Page): Promise<string[]> =>
    page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".call-room button, .call-incoming button")].filter((b) => b.checkVisibility()).flatMap((b) => {
      const r = b.getBoundingClientRect();
      const reach = Number.parseFloat(getComputedStyle(b, "::after").blockSize) || 0;
      const name = b.getAttribute("aria-label") ?? b.textContent.trim();
      return [...(r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 ? [`${name}: outside`] : []), ...(Math.max(r.height, reach) < 47.5 && !b.closest(".is-docked") ? [`${name}: ${Math.round(r.height)} high`] : [])];
    }));

  test("forty-eight people: nobody overlaps, the rest is a number that opens the list", async () => {
    for (const look of [PC, PHONE, { width: 844, height: 390 }, { width: 320, height: 640, text: 200 }]) {
      const page = await open("call-crowd", look);
      await page.locator("[data-call-rest]").waitFor();
      const seen = await page.evaluate(() => {
        const faces = [...document.querySelectorAll(".call-room__grid .call-tile__face, .call-room__rest")].map((f) => f.getBoundingClientRect());
        const over = faces.flatMap((a, i) => faces.slice(i + 1).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)).length;
        return { over, shown: faces.length - 1, rest: Number(document.querySelector("[data-call-rest]")!.textContent.replace("+", "")), least: Math.min(...faces.map((f) => f.width)), out: faces.filter((f) => f.left < -1 || f.right > innerWidth + 1).length };
      });
      expect(seen).toMatchObject({ over: 0, out: 0 });
      expect(seen.shown + seen.rest).toBe(48);
      expect(seen.least).toBeGreaterThanOrEqual(55.5);
      expect(await lost(page)).toEqual([]);
      await page.locator("[data-call-rest]").click();
      await page.locator("[role=dialog] [data-call-people] li").first().waitFor();
      await close(page);
    }
  }, 120_000);

  test("one line at a time, and the changed key is one that opens the check", async () => {
    const page = await open("call-key-changed", PHONE);
    expect(await page.locator(".call-line").count()).toBe(1);
    const line = page.locator("button[data-call-key-changed]");
    expect(await line.getAttribute("data-call-verify")).toBe("");
    expect(await page.locator("[data-call-trust]").getAttribute("data-call-trust")).toBe("changed");
    await close(page);
  }, 60_000);

  test("over: why, and to call again only when that makes sense; broken off, the whole page is red", async () => {
    const none = await open("call-no-answer", PHONE);
    expect(await none.locator("[data-call-ended]").innerText()).toBe("Ana Morel did not answer.");
    expect(await none.locator(".call-end button.is-main").count()).toBe(1);
    expect(await none.locator("[data-call-again]").count()).toBe(1);
    expect(await lost(none)).toEqual([]);
    await close(none);
    const over = await open("call-over", PC);
    expect(await over.locator("[data-call-again]").count()).toBe(0);
    expect(await over.locator("[data-call-close].is-main").count()).toBe(1);
    await close(over);
    const broken = await open("call-broken", PHONE);
    expect(await broken.locator(ROOM).getAttribute("data-sheet")).toBe("red");
    await close(broken);
  }, 60_000);

  test("docked, the layer lies on the page's top edge and the page starts under it", async () => {
    for (const look of [PC, PHONE]) {
      const page = await open("call-mini", look);
      await page.waitForFunction(() => Math.abs(document.querySelector(".call-room")!.getBoundingClientRect().bottom - document.querySelector(".app-frame")!.getBoundingClientRect().top) <= 1);
      const layer = (await page.locator(ROOM).boundingBox())!;
      expect([layer.x, layer.y, layer.width]).toEqual([0, 0, look.width]);
      expect(await lost(page)).toEqual([]);
      await close(page);
    }
  }, 60_000);

  test("ringing takes no focus: what is typed goes on, F6 goes to the answer and back", async () => {
    const page = await open("call-incoming", PC);
    await page.locator(".call-incoming").waitFor();
    expect(await page.evaluate(() => document.querySelector(".call-incoming")!.contains(document.activeElement))).toBe(false);
    await page.locator(".composer textarea").focus();
    await page.keyboard.type("a b");
    expect(await page.locator(".composer textarea").inputValue()).toContain("a b");
    await page.keyboard.press("F6");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-call-accept"))).toBe("video");
    await page.keyboard.press("F6");
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("TEXTAREA");
    await close(page);
  }, 60_000);

  test("320 px with text at 200 %, and a phone lying down: every button in sight", async () => {
    for (const look of [{ width: 320, height: 640, text: 200 }, { width: 844, height: 390 }])
      for (const screen of ["call-one", "call-six", "call-incoming", "call-no-answer", "call-key-changed", "share-viewer", "call-mini"]) {
        const page = await open(screen, look);
        await page.locator(".call-room, .call-incoming").first().waitFor();
        expect([screen, look.width, await lost(page), await wide(page)]).toEqual([screen, look.width, [], 0]);
        await close(page);
      }
  }, 180_000);
});
