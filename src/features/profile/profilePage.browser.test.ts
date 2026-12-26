/**
 * The profile page in a real browser: edited in place, one save bar, readable
 * on any banner and colour, down to 320 px at 200 % text.
 * Run: bun test src/features/profile/profilePage.browser.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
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
  readonly theme?: "light" | "dark";
  readonly text?: number;
  readonly motion?: "reduce" | "no-preference";
  readonly locale?: string;
}

async function open(screen: string, ready: string, look: Look = {}): Promise<Page> {
  const context = await browser!.newContext({ viewport: { width: look.width ?? 390, height: 844 }, colorScheme: look.theme ?? "light", reducedMotion: look.motion ?? "reduce" });
  await context.addInitScript(([theme, locale]) => {
    localStorage.setItem("qxchat2:locale", String(locale));
    localStorage.setItem("qxchat2:appearance", JSON.stringify({ theme }));
  }, [look.theme ?? "light", look.locale ?? "en"] as const);
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT);
  await page.goto(`${origin}/#/screens/${screen}`);
  await page.waitForSelector(ready, { timeout: 60_000 });
  if (look.text) await page.evaluate((size) => (document.documentElement.style.fontSize = `${size}%`), look.text);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const editor = (look?: Look): Promise<Page> => open("settings-profile", "[data-profile-name]", look);
const close = (page: Page): Promise<void> => page.context().close();
/** The last `profile.set` the page sent to the core. */
const sent = (page: Page): Promise<Record<string, unknown> | null> => page.evaluate(() => (Reflect.get(window, "sentProfile") as Record<string, unknown> | undefined) ?? null);

/** A plain picture of one colour, made in the page. */
async function picture(page: Page, colour: string, width: number, height: number): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const url = await page.evaluate(([c, w, h]) => {
    const canvas = document.createElement("canvas");
    canvas.width = Number(w);
    canvas.height = Number(h);
    const context = canvas.getContext("2d")!;
    context.fillStyle = String(c);
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  }, [colour, width, height] as const);
  return { name: "p.png", mimeType: "image/png", buffer: Buffer.from(url.split(",")[1] ?? "", "base64") };
}

/** Parts of the profile that stick out of it (runs in the page). */
function overflowing(): string[] {
  const out: string[] = [];
  for (const root of document.querySelectorAll<HTMLElement>(".pf")) {
    const box = root.getBoundingClientRect();
    if (box.right > innerWidth + 0.5 || box.left < -0.5) out.push("the profile leaves the window");
    // The pile runs to the edges of its sheet, or of our own page, as the banner does: what it holds stays inside the pile.
    const sheet = root.closest(".m3-sheet, .me-page")?.getBoundingClientRect() ?? box;
    for (const el of root.querySelectorAll<HTMLElement>("*")) {
      if (el.closest(".profile-card__banner, .m3-visually-hidden, .m3-menu") || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      const pile = el.closest(".profile-pile");
      const frame = el.closest(".banner-settings") ? sheet : !pile ? box : pile === el ? sheet : pile.getBoundingClientRect();
      if (r.width > 1 && (r.right > frame.right + 1 || r.left < frame.left - 1)) out.push(`${el.tagName.toLowerCase()}.${el.getAttribute("class")} sticks out`);
    }
  }
  const scroller = document.querySelector<HTMLElement>(".m3-sheet__body");
  if (scroller && scroller.scrollWidth > scroller.clientWidth + 1) out.push("the page scrolls sideways");
  return out;
}

/** Contrast of `selector`'s text against what is painted behind it, worst sampled pixel. */
async function contrast(page: Page, selector: string): Promise<number> {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  const ink = await target.evaluate((el) => {
    const c = document.createElement("canvas").getContext("2d")!;
    c.fillStyle = getComputedStyle(el).color;
    c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  });
  // The same box with its text unpainted.
  const hide = await page.addStyleTag({ content: `${selector}, ${selector} * { color: transparent !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important; } ${selector}::placeholder { color: transparent !important; }` });
  const box = (await target.boundingBox())!;
  const inset = Math.min(box.height / 4, 10);
  const shot = await page.screenshot({ clip: { x: box.x + inset, y: box.y + inset, width: box.width - 2 * inset, height: box.height - 2 * inset } });
  await hide.evaluate((node) => (node as Element).remove());
  return page.evaluate(async ([data, rgb]) => {
    const image = new Image();
    image.src = `data:image/png;base64,${String(data)}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const lum = (c: ArrayLike<number>): number => [0, 1, 2].reduce((sum, i) => {
      const v = (c[i] ?? 0) / 255;
      return sum + (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * ([0.2126, 0.7152, 0.0722][i] ?? 0);
    }, 0);
    const text = lum(rgb);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let worst = 21;
    for (let i = 0; i < pixels.length; i += 4) {
      const back = lum(pixels.subarray(i, i + 3));
      worst = Math.min(worst, (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05));
    }
    return worst;
  }, [shot.toString("base64"), ink] as const);
}

describe("the editor is the profile itself", () => {
  test("no save bar and no explanation until something changes; cancel puts all back", async () => {
    const page = await editor();
    expect(await page.locator("[data-profile-save]").count()).toBe(0);
    expect(await page.locator("[data-profile-editor] p").allInnerTexts()).toEqual([]);
    const name = page.getByRole("textbox", { name: "Display name" });
    const before = await name.inputValue();
    await name.fill("Someone else");
    await page.locator("[data-profile-save]").waitFor();
    await page.getByRole("button", { name: "Cancel" }).click();
    expect(await name.inputValue()).toBe(before);
    await page.locator("[data-profile-save]").waitFor({ state: "detached" });
    await close(page);
  }, 120_000);

  test("the status opens as a sheet of the pile; a state and how long it lasts are saved", async () => {
    const page = await editor();
    expect(await page.locator("[data-profile-editor] [aria-haspopup=menu]").count()).toBe(0);
    await page.locator("[data-profile-status]").click();
    await page.getByRole("radio", { name: "Available" }).click();
    await page.getByRole("radiogroup", { name: "Clear after" }).getByRole("radio", { name: "1 hour" }).click();
    await page.locator("[data-profile-status-done]").click();
    await page.locator("[data-block=status]").waitFor({ state: "detached" });
    const at = Date.now();
    await page.locator("[data-profile-save]").click();
    await page.locator("[data-profile-saved]").waitFor();
    const status = (await sent(page))?.["status"] as { kind: string; expiresAtMs: number };
    expect(status.kind).toBe("online");
    expect(Math.abs(status.expiresAtMs - at - 3_600_000)).toBeLessThan(60_000);
    await close(page);
  }, 120_000);

  test("a status text makes the status available; no status empties the tab", async () => {
    const page = await editor();
    await page.locator("[data-profile-status]").click();
    const sentence = page.getByRole("textbox", { name: "Status text" });
    const none = page.getByRole("radio", { name: "No status", exact: true });
    await none.click();
    await sentence.fill("Writing");
    expect(await page.getByRole("radio", { name: "Available" }).getAttribute("aria-checked")).toBe("true");
    await sentence.press("Enter");
    expect(await page.locator("[data-profile-status]").innerText()).toContain("Writing");
    await page.locator("[data-profile-status]").click();
    await none.click();
    expect(await sentence.inputValue()).toBe("");
    await close(page);
  }, 120_000);

  test("four links at most, removable, and a refused one says the rule", async () => {
    const page = await editor();
    const add = page.getByRole("button", { name: "Add a link" });
    const rows = page.locator("[data-profile-link]");
    for (let i = await rows.count(); i < 4; i++) await add.click();
    expect(await rows.count()).toBe(4);
    expect(await add.count()).toBe(0);
    await rows.nth(3).fill("http://plain.example");
    await page.locator("[data-profile-save]").click();
    await page.locator("[data-profile-editor] [role=alert]", { hasText: "https://" }).waitFor();
    expect(await page.locator("[data-profile-saved]").count()).toBe(0);
    await page.getByRole("button", { name: "Remove link 4" }).click();
    await page.waitForFunction(() => document.querySelectorAll("[data-profile-link]").length === 3, undefined, { timeout: WAIT });
    await close(page);
  }, 120_000);

  test("colours come from our pictures; the chosen one is saved as before, a number", async () => {
    const page = await editor();
    await page.locator("[data-banner-input]").setInputFiles(await picture(page, "rgb(30, 90, 200)", 1280, 451));
    await page.locator("[data-avatar-input]").setInputFiles(await picture(page, "rgb(200, 60, 30)", 256, 256));
    const swatches = page.getByRole("radiogroup", { name: "Accent colour" }).getByRole("radio");
    await page.waitForFunction(() => document.querySelectorAll("[data-profile-accent] [role=radio]").length >= 3, undefined, { timeout: WAIT });
    await swatches.nth(1).click();
    await page.locator("[data-profile-save]").click();
    await page.locator("[data-profile-saved]").waitFor();
    expect(typeof (await sent(page))?.["accent"]).toBe("number");
    expect(await page.evaluate(() => Reflect.get(window, "sentBanner") instanceof Uint8Array && Reflect.get(window, "sentAvatar") instanceof Uint8Array)).toBe(true);
    await close(page);
  }, 120_000);

  test("the banner keeps its stored shape, sharp above and blurred below, and its buttons are icons with names", async () => {
    const page = await editor();
    await page.locator("[data-banner-input]").setInputFiles(await picture(page, "rgb(30, 90, 200)", 1600, 1000));
    await page.locator(".profile-card__banner img").first().waitFor();
    const banner = await page.locator(".profile-card__banner").evaluate((el) => {
      const [sharp, soft] = el.querySelectorAll("img");
      const r = el.getBoundingClientRect();
      return { ratio: r.width / r.height, sharp: getComputedStyle(sharp!).filter, soft: getComputedStyle(soft!).filter };
    });
    expect(banner.ratio).toBeCloseTo(1280 / 451, 1);
    expect(banner.sharp).toBe("none");
    expect(banner.soft).toContain("blur");
    for (const name of ["Change banner", "Remove banner"]) expect((await page.getByRole("button", { name }).innerText()).trim()).toBe("");
    await close(page);
  }, 120_000);

  test("the photo buttons stay on the photo, clear of the name, each a 48 px target", async () => {
    const wrong: string[] = [];
    for (const [width, text] of [[320, 100], [320, 200], [390, 100], [1280, 100]] as const) {
      const page = await editor({ width, text });
      await page.locator("[data-avatar-input]").setInputFiles(await picture(page, "rgb(200, 60, 30)", 256, 256));
      await page.locator("[data-avatar-remove]").waitFor();
      wrong.push(...(await page.evaluate((at) => {
        const rect = (selector: string): DOMRect => document.querySelector(selector)!.getBoundingClientRect();
        const meet = (a: DOMRect, b: DOMRect): boolean => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        const photo = rect("[data-avatar-settings]");
        const name = rect("[data-profile-name]");
        const camera = rect("[data-avatar-pick]");
        const bin = rect("[data-avatar-remove]");
        const out: string[] = [];
        for (const [who, r] of [["camera", camera], ["bin", bin]] as const) {
          if (r.width < 47.5 || r.height < 47.5) out.push(`${at}: ${who} is ${r.width}x${r.height}`);
          if (r.left < photo.left - 0.5 || r.right > photo.right + 0.5 || r.bottom > photo.bottom + 0.5 || r.top < photo.top - 0.5) out.push(`${at}: ${who} leaves the photo`);
          if (meet(r, name)) out.push(`${at}: ${who} touches the name`);
        }
        if (meet(camera, bin)) out.push(`${at}: the buttons overlap`);
        return out;
      }, `${width}px ${text}%`)));
      await close(page);
    }
    expect(wrong).toEqual([]);
  }, 240_000);

  test("without pictures the flat accent tones are offered, by name", async () => {
    const page = await editor();
    const group = page.getByRole("radiogroup", { name: "Accent colour" });
    for (const name of ["No accent colour", "Blue", "Graphite", "Emerald", "Rose", "Amber"]) await group.getByRole("radio", { name, exact: true }).waitFor();
    await group.getByRole("radio", { name: "Rose", exact: true }).click();
    await page.locator("[data-profile-save]").click();
    await page.locator("[data-profile-saved]").waitFor();
    expect((await sent(page))?.["accent"]).toBe(0xf43f5e);
    await close(page);
  }, 120_000);

  test("our own colours come first, and choosing one moves none", async () => {
    const page = await editor();
    await page.locator("[data-avatar-input]").setInputFiles(await picture(page, "rgb(120, 40, 200)", 256, 256));
    await page.waitForFunction(() => document.querySelectorAll("[data-profile-accent] [role=radio]").length >= 7, undefined, { timeout: WAIT });
    const names = (): Promise<(string | null)[]> => page.locator("[data-profile-accent] [role=radio]").evaluateAll((all) => all.map((el) => el.getAttribute("aria-label")));
    const before = await names();
    expect(before.slice(0, 3)).toEqual(["No accent colour", "Colour 1", "Blue"]);
    await page.getByRole("radio", { name: "Amber", exact: true }).click();
    expect(await names()).toEqual(before);
    await close(page);
  }, 120_000);

  test("adding a link comes right after the links, among the blocks", async () => {
    const page = await editor();
    const place = await page.locator("[data-profile-link-add]").evaluate((add) => {
      const row = add.previousElementSibling;
      return { talk: add.parentElement?.className, after: row?.querySelector("[data-profile-link]") !== null && row !== null, shift: row ? Math.round(add.getBoundingClientRect().left - row.getBoundingClientRect().left) : null, height: add.getBoundingClientRect().height };
    });
    expect(place.talk).toBe("profile-pile__body");
    expect(place.after).toBe(true);
    expect(place.shift).toBe(0);
    expect(place.height).toBeGreaterThanOrEqual(48);
    await close(page);
  }, 120_000);

  test("every control is reached with the keyboard", async () => {
    const page = await editor();
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      seen.add(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim() ?? ""));
    }
    for (const name of ["Choose a picture", "Display name", "Pronouns", "About", "Add a link"]) expect([...seen]).toContain(name);
    expect([...seen].some((n) => n.startsWith("Status,"))).toBe(true);
    await close(page);
  }, 120_000);

  test("320 px, text at 200 %, 32 characters without a space, right to left: nothing sticks out", async () => {
    for (const [name, text] of [["Wolfeschlegelsteinhausenbergerdo", 100], ["Wolfeschlegelsteinhausenbergerdo", 200], ["محمد عبد الرحمن الطويل جدا", 200]] as const) {
      const page = await editor({ width: 320, text });
      await page.getByRole("textbox", { name: "Display name" }).fill(name);
      await page.getByRole("textbox", { name: "About" }).fill("a".repeat(120));
      await page.locator("[data-profile-status]").click();
      await page.getByRole("textbox", { name: "Status text" }).fill("b".repeat(60));
      await page.getByRole("textbox", { name: "Pronouns" }).fill("c".repeat(32));
      expect(await page.evaluate(overflowing)).toEqual([]);
      const field = page.getByRole("textbox", { name: "Display name" });
      expect(await field.evaluate((el) => (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 2 ? "" : `${el.scrollWidth} in ${el.clientWidth}, ${el.scrollHeight} in ${el.clientHeight}`))).toBe("");
      await close(page);
    }
  }, 180_000);

  test("readable on a white, a black and no banner, with extreme colours, light and dark", async () => {
    const low: string[] = [];
    for (const theme of ["light", "dark"] as const) {
      for (const banner of ["#ffffff", "#000000", null]) {
        const page = await editor({ theme });
        await page.locator("[data-profile-status]").click();
        await page.getByRole("textbox", { name: "Status text" }).fill("Thinking");
        await page.locator("[data-profile-status-done]").click();
        if (banner) {
          await page.locator("[data-banner-input]").setInputFiles(await picture(page, banner, 1280, 451));
          await page.locator(".profile-card__banner img").first().waitFor();
        }
        for (const accent of ["#ffffff", "#000000", "#ffff00", "#0000ff"]) {
          await page.evaluate((a) => document.querySelector<HTMLElement>(".pf")!.style.setProperty("--_accent", a), accent);
          await page.waitForTimeout(600);
          // The name is large text (3:1); the rest is not (4.5:1).
          for (const [selector, least] of [["[data-profile-name]", 3], [".status-tab__line", 4.5], ["[data-profile-pronouns]", 4.5], ["[data-profile-bio]", 4.5]] as const) {
            const found = await contrast(page, selector);
            if (found < least) low.push(`${theme}, banner ${banner}, accent ${accent}, ${selector}: ${found.toFixed(2)}`);
          }
        }
        await close(page);
      }
    }
    expect(low).toEqual([]);
  }, 300_000);

  test("the name and the description are plain, and the status is above the name", async () => {
    const page = await editor();
    const painted = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-profile-name], [data-profile-pronouns], [data-profile-bio]")].flatMap((field) => {
      const out: string[] = [];
      for (let el: HTMLElement | null = field; el && !el.matches(".pf"); el = el.parentElement) {
        if (getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)") out.push(`${el.tagName} ${el.className}`);
      }
      return out;
    }));
    expect(painted).toEqual([]);
    const [name, status] = await Promise.all(["[data-profile-name]", "[data-profile-status]"].map((s) => page.locator(s).boundingBox()));
    expect(status!.y + status!.height).toBeLessThanOrEqual(name!.y + 1);
    await close(page);
  }, 120_000);

  test("in forced colours the swatches keep their colour", async () => {
    const page = await editor();
    await page.emulateMedia({ forcedColors: "active" });
    const rose = page.getByRole("radio", { name: "Rose", exact: true });
    expect(await rose.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(244, 63, 94)");
    expect(await rose.evaluate((el) => getComputedStyle(el).forcedColorAdjust)).toBe("none");
    await close(page);
  }, 120_000);

  test("under reduced motion nothing slides", async () => {
    const page = await editor({ motion: "reduce" });
    await page.getByRole("textbox", { name: "Display name" }).fill("x");
    await page.locator("[data-profile-save]").waitFor();
    const moving = await page.evaluate(() => [...document.querySelectorAll(".pf, .pf *, .profile-page__save")].filter((el) => {
      const s = getComputedStyle(el);
      return s.transitionDuration.split(",").some((d) => parseFloat(d) > 0) && /translate|scale|margin|\ball\b/.test(s.transitionProperty);
    }).map((el) => el.getAttribute("class")));
    expect(moving).toEqual([]);
    await close(page);
  }, 120_000);
});

/** A red disc on nothing: the corners are fully transparent. */
async function cutOut(page: Page): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "rgb(200, 60, 30)";
    context.beginPath();
    context.arc(128, 128, 80, 0, 7);
    context.fill();
    return canvas.toDataURL("image/png");
  });
  return { name: "cut.png", mimeType: "image/png", buffer: Buffer.from(url.split(",")[1] ?? "", "base64") };
}

describe("a picture with a transparent background", () => {
  const paint = (page: Page, selector: string): Promise<string> => page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor);

  test("nothing is painted behind it, light and dark; initials keep their colour", async () => {
    for (const theme of ["light", "dark"] as const) {
      const page = await editor({ theme });
      expect(await paint(page, "[data-avatar-settings] .avatar")).not.toBe("rgba(0, 0, 0, 0)");
      await page.locator("[data-avatar-input]").setInputFiles(await cutOut(page));
      await page.locator("[data-avatar-settings] .avatar--image img").waitFor();
      expect(await paint(page, "[data-avatar-settings] .avatar")).toBe("rgba(0, 0, 0, 0)");
      await close(page);
    }
  }, 120_000);

  test("what is encoded and sent to the core is still transparent", async () => {
    const page = await editor();
    await page.locator("[data-avatar-input]").setInputFiles(await cutOut(page));
    await page.locator("[data-profile-save]").click();
    await page.locator("[data-profile-saved]").waitFor();
    const alpha = await page.evaluate(async () => {
      const bitmap = await createImageBitmap(new Blob([Reflect.get(window, "sentAvatar") as Uint8Array<ArrayBuffer>], { type: "image/webp" }));
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return [context.getImageData(2, 2, 1, 1).data[3], context.getImageData(bitmap.width / 2, bitmap.height / 2, 1, 1).data[3]];
    });
    expect(alpha).toEqual([0, 255]);
    await close(page);
  }, 120_000);
});

describe("a contact's profile", () => {
  test("in the sheet the banner reaches the top and both edges; long text stays inside at 320 px and 200 %", async () => {
    for (const screen of ["profile", "profile-banner"]) {
      for (const text of [100, 200]) {
        const page = await open(screen, ".profile-card", { width: 320, text });
        await page.waitForTimeout(800);
        const edges = await page.evaluate(() => {
          const sheet = document.querySelector(".m3-sheet")!.getBoundingClientRect();
          const banner = document.querySelector(".profile-card__banner")!.getBoundingClientRect();
          return [banner.top - sheet.top, banner.left - sheet.left, sheet.right - banner.right].map(Math.round);
        });
        expect(edges).toEqual([0, 0, 0]);
        await page.evaluate(() => {
          document.querySelector(".profile-card__name-text")!.textContent = "W".repeat(32);
          document.querySelector(".status-tab__line > span")!.textContent = "ab".repeat(32);
        });
        expect(await page.evaluate(overflowing)).toEqual([]);
        await close(page);
      }
    }
  }, 180_000);

  test("the name stays readable on a white and on a black banner", async () => {
    const low: string[] = [];
    for (const theme of ["light", "dark"] as const) {
      for (const colour of ["white", "black"]) {
        const page = await open("profile-banner", ".profile-card__banner img", { theme });
        await page.evaluate(async (fill) => {
          for (const img of document.querySelectorAll<HTMLImageElement>(".profile-card__banner img")) {
            img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="451"><rect width="100%" height="100%" fill="${fill}"/></svg>`)}`;
            await img.decode();
          }
        }, colour);
        await page.waitForTimeout(800);
        for (const [selector, least] of [[".profile-card__name-text", 3], [".pf__sub", 4.5], [".status-tab__line", 4.5]] as const) {
          const found = await contrast(page, selector);
          if (found < least) low.push(`${theme}, ${colour}, ${selector}: ${found.toFixed(2)}`);
        }
        await close(page);
      }
    }
    expect(low).toEqual([]);
  }, 180_000);
});

describe("the pile of blocks", () => {
  const pile = (look?: Look): Promise<Page> => open("profile-pile", "[data-profile-blocks]", look);
  const order = (page: Page): Promise<string[]> => page.locator("[data-block]").evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset["block"] ?? ""));
  const title = (page: Page, id: string) => page.locator(`[data-block=${id}] [data-block-title]`);

  test("a sheet moves with the arrows, keeps the focus, is removed and put back", async () => {
    const page = await pile();
    const first = await order(page);
    await title(page, "voice").focus();
    await page.keyboard.press("ArrowUp");
    expect((await order(page)).indexOf("voice")).toBe(first.indexOf("voice") - 1);
    expect(await page.evaluate(() => document.activeElement?.closest("[data-block]")?.getAttribute("data-block"))).toBe("voice");
    await title(page, "voice").click();
    await page.locator("[data-block=voice] [data-block-remove]").click();
    await page.waitForSelector("[data-block=voice]", { state: "detached" });
    await page.locator("[data-block-add]").click();
    await page.locator("[data-block-choice=voice]").click();
    expect((await order(page)).at(-1)).toBe("voice");
    await close(page);
  }, 120_000);

  test("the picked sheet follows the pointer", async () => {
    const page = await pile();
    await title(page, "localTime").click();
    const [from, to] = await Promise.all([title(page, "localTime").boundingBox(), title(page, "links").boundingBox()]);
    await page.mouse.move(from!.x + 20, from!.y + 20);
    await page.mouse.down();
    await page.mouse.move(to!.x + 20, to!.y + 4, { steps: 12 });
    await page.mouse.up();
    expect((await order(page))[0]).toBe("localTime");
    await close(page);
  }, 120_000);

  test("a refused microphone is said, and a bad link is not a site", async () => {
    const page = await pile();
    await page.context().clearPermissions();
    await page.evaluate(() => (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"))));
    await title(page, "voice").click();
    await page.getByRole("button", { name: "Record again" }).click();
    await page.getByRole("alert").filter({ hasText: "Microphone refused" }).waitFor();
    await title(page, "links").click();
    const field = page.locator("[data-profile-link]").first();
    expect(await page.locator("[data-block=links] small").first().innerText()).toBe("ana.example");
    await field.fill("https://me:secret@evil.example");
    await field.blur();
    expect(await field.getAttribute("aria-invalid")).toBe("true");
    expect(await page.locator("[data-block=links]").innerText()).toContain("https://");
    await close(page);
  }, 120_000);

  test("320 px at 200 %, five languages: nothing sticks out of the pile", async () => {
    const out: string[] = [];
    for (const locale of ["en", "fr", "es", "ru", "pl"]) {
      for (const screen of ["profile-pile", "profile-full"]) {
        const page = await open(screen, "[data-profile-blocks]", { width: 320, text: 200, locale });
        for (const id of ["voice", "links"]) await title(page, id).click();
        const wide = await page.evaluate(() => {
          const pile = document.querySelector("[data-profile-blocks]")!.getBoundingClientRect();
          return [...document.querySelectorAll("[data-profile-blocks] *")].filter((el) => !el.closest(".voice-block__waves, .status-tab__window, .profile-pile__glance") && el.getBoundingClientRect().right > pile.right + 1).map((el) => el.getAttribute("class"));
        });
        if (wide.length) out.push(`${locale} ${screen}: ${wide.slice(0, 3).join(" ")}`);
        await close(page);
      }
    }
    expect(out).toEqual([]);
  }, 300_000);

  test("nothing of the status tab shows through a transparent picture", async () => {
    const page = await open("profile-full", ".status-tab__tab", { width: 390 });
    const hits = await page.evaluate(() => {
      const photo = document.querySelector(".pf__photo .avatar")!.getBoundingClientRect();
      const tab = document.querySelector(".status-tab__tab")!.getBoundingClientRect();
      const y = tab.top + tab.height / 2;
      // Well inside the picture's outline, at the tab's height: the tab must not be there.
      const x = photo.left + photo.width * 0.75;
      return { under: tab.left < x, shown: document.elementsFromPoint(x, y).some((el) => el.closest(".status-tab")) };
    });
    expect(hits).toEqual({ under: true, shown: false });
    await close(page);
  }, 120_000);
});

describe("the settings pane", () => {
  test("never scrolls sideways at 320 px, text at 200 %, in any language", async () => {
    const wide: string[] = [];
    for (const locale of ["en", "fr", "es", "ru", "pl"]) {
      for (const screen of ["appearance", "badges", "settings-privacy", "settings-backups", "settings-profile"]) {
        const pane = "[data-settings-page], .settings-pane";
        const page = await open(screen, pane, { width: 320, text: 200, locale });
        await page.waitForTimeout(800);
        // Every subject of the page in turn; one without subjects as it is.
        for (const subject of ["", ...(await page.locator("[data-subject]").evaluateAll((all) => all.map((el) => el.getAttribute("data-subject") ?? "")))]) {
          if (subject) await page.locator(`[data-subject="${subject}"]`).click();
          const over = await page.locator(pane).first().evaluate((el) => Math.max(el.scrollWidth - el.clientWidth, ...[...el.querySelectorAll(".huge__page")].map((open) => open.scrollWidth - open.clientWidth)));
          if (over > 1) wide.push(`${locale} ${screen} ${subject}: ${over} px`);
        }
        await close(page);
      }
    }
    expect(wide).toEqual([]);
  }, 300_000);
});
