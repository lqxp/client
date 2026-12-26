// Arrival and unlock in the real app, with a stand-in for the worker: the
// order of the pages and where the focus goes, the 24 words nobody can pass
// without the file or the proof, the password that does not outlive them, a
// refused login and a refused passphrase, waiting, opening, reduced motion.
// Run: bun test src/shell/arrival/arrival.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
const b64 = (bytes: number) => Buffer.alloc(bytes, 7).toString("base64");
const ME = "a".repeat(32);
const PASSWORD = "correct horse battery";
const drawn = (prefix: string) => Array.from({ length: 24 }, (_, i) => `${prefix}${"abcdefghijklmnopqrstuvwx".charAt(i)}`);
const FIRST = drawn("lemon");
const SECOND = drawn("grape");

const CONFIG = {
  schema: 1,
  qxp2: {
    enabled: true, guichetUrl: "wss://chat.example/g", posteRpcUrl: "wss://chat.example/p", posteFeedUrl: "wss://chat.example/f", vitrineUrl: "https://chat.example/v",
    guichetStatic: b64(1216), posteStatic: b64(1216), checkpointKey: b64(1952), logKey: b64(32), issuer: "g.example", origin: "p.example", feedId: 1, witnesses: [b64(1952)], witnessThreshold: 1
  }
};

const snapshot = (over: object = {}, vault: object = {}) => ({
  loggedIn: false, login: null, fingerprint: null, contacts: [], pending: 0,
  feed: { initialized: false, epoch: 0, firstSeq: 0, treeSize: 0 }, badges: [], recoveryRequired: false, backupEnabled: false,
  configSeq: null, configOutdated: false, feedSplitView: false, channel: null, unread: [], chatFlags: [], groups: [], ...over,
  vault: {
    account: ME, locked: false, unreadable: null, refused: null, repairs: { repaired: 0, lostMessages: 0, unreadablePages: 0 }, passphrase: false, webauthn: null, autoLockMinutes: null, maxFailures: null, failures: 0,
    accounts: [{ id: ME, label: null, protected: false, createdMs: 1 }], ...vault
  }
});
const OUT = snapshot();
const NEW = snapshot({ loggedIn: true, login: "lea.m", recoveryRequired: true });
const IN = snapshot({ loggedIn: true, login: "lea.m" });
const LOCKED = { locked: true, passphrase: true };

/** The answers to one request, one after the other; the last one stays. */
interface Answer {
  result?: unknown;
  error?: string;
  /** Milliseconds before the answer. */
  after?: number;
}
type Answers = Record<string, Answer | Answer[]>;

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

const said: string[] = [];

async function start(answers: Answers, options: { motion?: boolean; picker?: "saved" | "refused" | "broken" | "late"; init?: string; path?: string } = {}): Promise<Page> {
  if (!browser) throw new Error("no browser");
  const page = await browser.newPage({ locale: "en-US", reducedMotion: options.motion ? "no-preference" : "reduce", viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(20_000);
  page.on("console", (message) => said.push(message.text()));
  await page.route("**/runtime-config.json", (route) => route.fulfill({ json: CONFIG }));
  if (options.init) await page.addInitScript(options.init);
  const table: Answers = { "recovery.generate": [{ result: { words: FIRST, confirm: [2, 9, 23] } }, { result: { words: SECOND, confirm: [0, 1, 2] } }], "invites.create": { result: `https://chat.example/#/join?invite=${"x".repeat(43)}` }, "profile.avatar": { result: null }, ...answers };
  await page.addInitScript(
    ([all, picker]) => {
      const asked: object[] = [];
      const files: string[] = [];
      Reflect.set(window, "__asked", asked);
      Reflect.set(window, "__files", files);
      const turn = new Map<string, number>();
      class OneAccount {
        onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
        onerror: (() => void) | null = null;
        postMessage(request: { id: number; op: string }): void {
          const { id, op } = request;
          asked.push(request);
          const list: Answer[] = [all[op] ?? { error: "internal" }].flat();
          const n = turn.get(op) ?? 0;
          turn.set(op, n + 1);
          const { result, error, after } = list[Math.min(n, list.length - 1)] ?? {};
          const data = error ? { id, op, ok: false, error: { code: error } } : { id, op, ok: true, result };
          setTimeout(() => this.onmessage?.(new MessageEvent("message", { data })), after ?? 0);
        }
        terminate(): void {}
      }
      Reflect.set(window, "Worker", OneAccount);
      Reflect.set(window, "showSaveFilePicker", () => {
        if (picker === "refused") return Promise.reject(new DOMException("closed", "AbortError"));
        if (picker === "broken") return Promise.reject(new Error("disk"));
        if (picker === "late") return Promise.reject(new DOMException("no recent press", "SecurityError"));
        return Promise.resolve({ createWritable: () => Promise.resolve({ write: (text: string) => Promise.resolve(void files.push(text)), close: () => Promise.resolve() }) });
      });
    },
    [table, options.picker ?? "saved"] as const
  );
  await page.goto(`${origin}${options.path ?? "/"}`);
  return page;
}

const asked = (page: Page, op: string) => page.evaluate((name) => (Reflect.get(window, "__asked") as { op: string; [key: string]: unknown }[]).filter((r) => r.op === name), op);
const held = (page: Page) =>
  page.evaluate(async () => {
    const path: string = "/src/shell/arrival/arrival.ts";
    const module = (await import(path)) as { heldPassword: { get: () => string } };
    return module.heldPassword.get();
  });
/** The page asked for is alone: the one before has left. */
const at = (page: Page, name: string) =>
  page.waitForFunction((n) => [...document.querySelectorAll("[data-arrival]")].map((e) => e.getAttribute("data-arrival")).join() === n, name);
const focused = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("name") ?? document.activeElement?.tagName ?? null);
/** Playwright waits for a button that says aria-disabled; a person can press it, and it answers. */
const press = (page: Page, button: string) => page.click(button, { force: true });
const submit = (page: Page, name: string) => press(page, `[data-arrival="${name}"] [type=submit]`);
/** What the page says: the error that took the place of its title, else the line under the fields. */
const line = async (page: Page) => {
  const wrong = page.locator("[data-arrival] h1 [role=alert]");
  return (await wrong.count()) ? wrong.last().innerText() : (await page.locator("[data-arrival] :is(#arrival-status, #at-status)").allInnerTexts()).join("").trim();
};
const red = (page: Page) => page.locator('[data-arrival] .pile__sheet[data-sheet="red"]').count();

async function toPhoto(page: Page): Promise<void> {
  await page.click("[data-arrival-create]");
  await page.click("[data-arrival-no-invitation]");
  await at(page, "name");
  await page.fill("[name=login]", "lea.m");
  await page.fill("[name=displayName]", "Léa");
  await submit(page, "name");
  await at(page, "password");
  await page.fill("[name=password]", PASSWORD);
  await page.fill("[name=confirm]", PASSWORD);
  await submit(page, "password");
  await at(page, "photo");
}
async function toWords(page: Page): Promise<void> {
  await toPhoto(page);
  await page.click("[data-arrival-submit]");
  await page.waitForSelector("[data-recovery-words]");
}

describe("sign-up", () => {
  test("the pages follow in order, each with its focus, and leave nothing typed behind", async () => {
    const page = await start({ init: { result: OUT }, "account.register": { result: NEW, after: 1500 }, "recovery.confirm": { result: IN } });
    await at(page, "welcome");
    await page.click("[data-arrival-create]");
    await page.click("[data-arrival-no-invitation]");
    await at(page, "name");
    expect(await focused(page)).toBe("login");
    await page.fill("[name=login]", "lea.m");
    // The login is a secret: it is never proposed as the name friends see.
    expect(await page.inputValue("[name=displayName]")).toBe("");
    await submit(page, "name");
    expect(await focused(page)).toBe("displayName");
    expect(await line(page)).toBe("Your friends need a name");
    await page.fill("[name=displayName]", "Léa");
    await page.keyboard.press("Enter");
    await at(page, "password");
    await page.waitForSelector("[name=login]", { state: "detached" });
    expect(await focused(page)).toBe("password");
    await page.fill("[name=password]", PASSWORD);
    await page.fill("[name=confirm]", PASSWORD);
    await page.keyboard.press("Enter");
    await at(page, "photo");
    await page.waitForSelector("[name=password]", { state: "detached" });
    expect(await focused(page)).toBe("H1");
    await page.click("[data-arrival-submit]");
    await page.waitForSelector("[data-cube=busy]");
    await page.waitForSelector("[data-recovery-words]");
    expect(await asked(page, "account.register")).toMatchObject([{ login: "lea.m", password: PASSWORD, displayName: "Léa" }]);
    expect(page.url()).toBe(`${origin}/#/`);
    expect(await page.content()).not.toContain(PASSWORD);
    await page.close();
  }, 120_000);

  test("two passwords that differ do not pass, nor does a short one", async () => {
    const page = await start({ init: { result: OUT } });
    await page.click("[data-arrival-create]");
    await page.click("[data-arrival-no-invitation]");
    await page.fill("[name=login]", "lea.m");
    await page.fill("[name=displayName]", "Léa");
    await submit(page, "name");
    await at(page, "password");
    await page.fill("[name=password]", "short");
    await page.fill("[name=confirm]", "short");
    await submit(page, "password");
    expect(await focused(page)).toBe("password");
    await page.fill("[name=password]", PASSWORD);
    await page.fill("[name=confirm]", `${PASSWORD}!`);
    await submit(page, "password");
    expect(await focused(page)).toBe("confirm");
    expect(await line(page)).toContain("differ");
    expect(await page.locator('[data-arrival="photo"]').count()).toBe(0);
    await page.close();
  }, 120_000);

  test("a login already taken is said at the creation, on its page, with the rest kept", async () => {
    const page = await start({ init: { result: OUT }, "account.register": { error: "conflict" } });
    await toPhoto(page);
    await page.click("[data-arrival-submit]");
    await at(page, "name");
    expect(await line(page)).toBe("Taken");
    expect([await page.inputValue("[name=login]"), await page.inputValue("[name=displayName]")]).toEqual(["lea.m", "Léa"]);
    expect(await held(page)).toBe("");
    await submit(page, "name");
    expect(await page.locator('[data-arrival="password"]').count()).toBe(0);
    await page.fill("[name=login]", "lea.n");
    await submit(page, "name");
    await at(page, "password");
    expect(await page.inputValue("[name=password]")).toBe(PASSWORD);
    await page.close();
  }, 120_000);

  test("a double press creates one account", async () => {
    const page = await start({ init: { result: OUT }, "account.register": [{ result: NEW, after: 200 }, { error: "conflict", after: 200 }] });
    await toPhoto(page);
    await page.evaluate(() => { const b = document.querySelector<HTMLElement>("[data-arrival-submit]"); b?.click(); b?.click(); });
    await page.waitForSelector("[data-recovery-words]");
    await page.waitForTimeout(500);
    expect((await asked(page, "account.register")).length).toBe(1);
    await page.close();
  }, 120_000);

  test("work under 0.3 s shows no cube", async () => {
    const page = await start({ init: { result: OUT }, "account.register": { result: NEW, after: 120 } });
    await toPhoto(page);
    await page.evaluate(() => {
      Reflect.set(window, "__busy", false);
      new MutationObserver(() => {
        if (document.querySelector("[data-cube=busy]")) Reflect.set(window, "__busy", true);
      }).observe(document.body, { subtree: true, childList: true });
    });
    await page.click("[data-arrival-submit]");
    await page.waitForSelector("[data-recovery-words]");
    expect(await page.evaluate(() => Reflect.get(window, "__busy") as boolean)).toBe(false);
    await page.close();
  }, 120_000);
});

const TOKEN = `${"Ab-_".repeat(10)}xyA`;
/** The invitation of each sign-up sent to the worker, as bytes; null without one. */
const invites = (page: Page) =>
  page.evaluate(() =>
    (Reflect.get(window, "__asked") as { op: string; invite?: Iterable<number> | null }[]).filter((r) => r.op === "account.register").map((r) => (r.invite ? [...r.invite] : null))
  );
const BYTES = [...Buffer.from(TOKEN, "base64url")];

describe("a personal invitation", () => {
  test("the link leads straight to the sign-up, leaves the address and the history, and goes with the account", async () => {
    const page = await start({ init: { result: OUT }, "account.register": [{ error: "network" }, { result: NEW }] }, { path: `/signup#${TOKEN}` });
    await at(page, "name");
    expect(await line(page)).toBe("Your invitation is ready");
    expect(new URL(page.url()).pathname).toBe("/");
    expect(await page.evaluate(() => `${location.href} ${JSON.stringify(history.state)} ${JSON.stringify({ ...localStorage })} ${JSON.stringify({ ...sessionStorage })} ${document.documentElement.outerHTML}`)).not.toContain(TOKEN);
    await page.fill("[name=login]", "lea.m");
    await page.fill("[name=displayName]", "Léa");
    await submit(page, "name");
    await page.fill("[name=password]", PASSWORD);
    await page.fill("[name=confirm]", PASSWORD);
    await submit(page, "password");
    await at(page, "photo");
    // Cut half way: the invitation is still in hand for the next try.
    await page.click("[data-arrival-submit]");
    await page.waitForSelector("[data-arrival=photo] h1 [role=alert]");
    await page.click("[data-arrival-submit]");
    await page.waitForSelector("[data-recovery-words]");
    expect(await invites(page)).toEqual([BYTES, BYTES]);
    await page.close();
  }, 120_000);

  test("without a link: a damaged one is said, a message around a good one is read", async () => {
    const page = await start({ init: { result: OUT }, "account.register": { result: NEW } });
    await page.click("[data-arrival-create]");
    await at(page, "invitation");
    expect(await focused(page)).toBe("invitation");
    await submit(page, "invitation");
    expect(await line(page)).toBe("You need an invitation to create an account");
    await page.fill("[name=invitation]", `https://chat.example/app/signup#${TOKEN.slice(0, 40)}`);
    expect(await line(page)).toBe("This link is not a complete invitation");
    await submit(page, "invitation");
    expect(await page.locator('[data-arrival="name"]').count()).toBe(0);
    await page.fill("[name=invitation]", `Here it is: https://chat.example/app/signup#${TOKEN} see you!`);
    await submit(page, "invitation");
    await at(page, "name");
    expect(await line(page)).toBe("Your invitation is ready");
    await page.close();
  }, 120_000);

  test("a damaged link opens the page that asks for one", async () => {
    const page = await start({ init: { result: OUT } }, { path: `/signup#${TOKEN.slice(1)}` });
    await at(page, "invitation");
    expect(await line(page)).toBe("This link is not a complete invitation");
    expect(new URL(page.url()).pathname).toBe("/");
    await page.close();
  }, 120_000);

  test("none, then a dead one: each is said on the page that takes another, and nothing typed is lost", async () => {
    const page = await start({ init: { result: OUT }, "account.register": [{ error: "unauthorized" }, { error: "unauthorized" }, { result: NEW }] });
    await toPhoto(page);
    const other = `${"xY9_".repeat(10)}xyA`;
    for (const [said, token] of [["You need an invitation to create an account", TOKEN], ["This invitation no longer works. Ask for another one.", other]] as const) {
      await page.click("[data-arrival-submit]");
      await at(page, "invitation");
      expect(await line(page)).toBe(said);
      // Going on without one would only be refused again.
      expect(await page.locator("[data-arrival-no-invitation]").count()).toBe(0);
      expect([await red(page), await page.locator("[data-arrival] [type=submit]").getAttribute("aria-disabled")]).toEqual([1, "true"]);
      await page.fill("[name=invitation]", token);
      await submit(page, "invitation");
      await at(page, "photo");
    }
    await page.click("[data-arrival-submit]");
    await page.waitForSelector("[data-recovery-words]");
    expect(await invites(page)).toEqual([null, BYTES, [...Buffer.from(other, "base64url")]]);
    await page.close();
  }, 120_000);

  test("sign-ups closed: said where it is, with a way back", async () => {
    const page = await start({ init: { result: OUT }, "account.register": { error: "unsupported" } });
    await toPhoto(page);
    await page.click("[data-arrival-submit]");
    await at(page, "invitation");
    expect([await line(page), await red(page), await page.locator(".pile__way").count()]).toEqual(["Sign-ups are closed", 1, 0]);
    await submit(page, "invitation");
    await at(page, "invitation");
    // The arrow leads back to where nothing typed is lost.
    await page.keyboard.press("Escape");
    await at(page, "photo");
    await page.close();
  }, 120_000);

  test("a login already taken offers to log in: the account may be theirs", async () => {
    const page = await start({ init: { result: OUT }, "account.register": { error: "conflict" } });
    await toPhoto(page);
    await page.click("[data-arrival-submit]");
    await page.click("[data-arrival-mine]");
    await at(page, "login");
    expect([await page.inputValue("[name=login]"), await page.inputValue("[name=password]")]).toEqual(["lea.m", ""]);
    await page.close();
  }, 120_000);

  test("somebody already in is told that it is not used", async () => {
    const page = await start({ init: { result: IN } }, { path: `/signup#${TOKEN}` });
    await page.waitForSelector("[data-signup-invite]");
    await page.click("[data-signup-invite] button");
    expect(await page.locator("[data-signup-invite]").count()).toBe(0);
    await page.close();
  }, 120_000);
});

describe("the 24 words", () => {
  const signedUp: Answers = { init: { result: OUT }, "account.register": { result: NEW } };

  const files = (page: Page) => page.evaluate((): unknown => Reflect.get(window, "__files"));
  /** Whether the browser would ask before the page is closed. */
  const guarded = (page: Page) => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));

  test("Download registers the words first, then gives the file; Continue comes after both", async () => {
    const page = await start({ ...signedUp, "recovery.confirm": { result: IN, after: 1500 } });
    await toWords(page);
    const next = page.locator("[data-recovery-next]");
    expect(await next.count()).toBe(0);
    expect(await held(page)).toBe(PASSWORD);
    // Pressed twice: registered once.
    await page.evaluate(() => { const b = document.querySelector<HTMLElement>("[data-recovery-save]"); b?.click(); b?.click(); });
    await page.waitForSelector("[data-cube=busy]");
    expect(await files(page)).toEqual([]);
    await next.waitFor();
    expect(await files(page)).toEqual([`${FIRST.join(" ")}\n`]);
    // Dropped as soon as the words are registered, and not asked for again.
    expect(await held(page)).toBe("");
    expect(await page.locator("[name=recoveryPassword]").count()).toBe(0);
    expect(await page.locator("[data-recovery-words] code").allInnerTexts()).toEqual(FIRST);
    await next.click();
    await page.waitForSelector(".app-frame");
    expect(await asked(page, "recovery.confirm")).toMatchObject([{ password: PASSWORD, answers: [FIRST[2], FIRST[9], FIRST[23]] }]);
    // Signing up ends here: no page comes between the words and the list.
    expect(await page.locator("[data-arrival]").count()).toBe(0);
    await page.close();
  }, 120_000);

  test("a picture that was not saved is said over the chats", async () => {
    const page = await start({ ...signedUp, "profile.setAvatar": { error: "network" }, "recovery.confirm": { result: IN } });
    await toPhoto(page);
    await page.setInputFiles("[data-avatar-input]", path.join(ROOT, "public", "social-card.png"));
    await page.waitForSelector("[data-photo=image]");
    await page.click("[data-arrival-submit]");
    await page.waitForSelector("[data-recovery-words]");
    await page.click("[data-recovery-save]");
    await page.click("[data-recovery-next]");
    await page.waitForSelector(".app-frame");
    await page.click("[data-photo-failed] button");
    expect(await page.locator("[data-photo-failed]").count()).toBe(0);
    await page.close();
  }, 120_000);

  for (const picker of ["refused", "broken"] as const) {
    test(`a ${picker} save keeps Continue off`, async () => {
      const page = await start({ ...signedUp, "recovery.confirm": { result: IN } }, { picker });
      await toWords(page);
      await page.click("[data-recovery-save]");
      if (picker === "broken") await page.waitForFunction(() => document.querySelector("#recovery-title")?.textContent?.trim() === "The file was not saved");
      else await page.waitForTimeout(300);
      expect(await page.locator("[data-recovery-next]").count()).toBe(0);
      // Enter in no field, nor a script's submit, goes round it.
      await page.evaluate(() => document.querySelector("form")?.dispatchEvent(new Event("submit", { cancelable: true })));
      expect(await page.locator("[data-recovery-words] code").allInnerTexts()).toEqual(FIRST);
      expect(await guarded(page)).toBe(true);
      // The other way still asks for the words, and registers nothing twice.
      await page.click("[data-recovery-written]");
      await at(page, "check");
      for (const [i, word] of ["lemonc", "wrong", "lemonx"].entries()) await page.fill(`[name=recoveryWord${i}]`, word);
      await press(page, "[data-recovery-confirm]");
      expect(await line(page)).toBe("One of the words is not the right one");
      await page.fill("[name=recoveryWord1]", "lemonj");
      await press(page, "[data-recovery-confirm]");
      await page.waitForSelector(".app-frame");
      expect((await asked(page, "recovery.confirm")).length).toBe(1);
      await page.close();
    }, 120_000);
  }

  test("a press too old for a file window still gives the file", async () => {
    const page = await start({ ...signedUp, "recovery.confirm": { result: IN } }, { picker: "late" });
    await toWords(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("[data-recovery-save]")]);
    expect(download.suggestedFilename()).toBe("qxchat-24-words.txt");
    await page.waitForSelector("[data-recovery-next]");
    await page.close();
  }, 120_000);

  test("leaving before the file or the proof asks first, by the browser or inside the app", async () => {
    const page = await start({ ...signedUp, "recovery.confirm": { result: IN } });
    const questions: string[] = [];
    page.on("dialog", (dialog) => {
      questions.push(dialog.message());
      void dialog.dismiss();
    });
    expect(await guarded(page)).toBe(false);
    await toWords(page);
    expect(await guarded(page)).toBe(true);
    await page.evaluate(() => (location.hash = "#/join"));
    await page.waitForFunction(() => location.hash === "#/");
    expect(questions).toEqual(["Without them or your password, your account is lost."]);
    expect(await page.locator("[data-recovery-words] code").allInnerTexts()).toEqual(FIRST);
    await page.click("[data-recovery-save]");
    await page.waitForSelector("[data-recovery-next]");
    expect(await guarded(page)).toBe(false);
    await page.evaluate(() => (location.hash = "#/join"));
    await page.waitForTimeout(300);
    expect(questions.length).toBe(1);
    await page.close();
  }, 120_000);

  test("written on paper: three words typed back, and a wrong one is said", async () => {
    const page = await start({ ...signedUp, "recovery.confirm": [{ error: "invalid" }, { result: IN }] });
    await toWords(page);
    await page.click("[data-recovery-written]");
    await at(page, "check");
    expect(await focused(page)).toBe("recoveryWord0");
    expect(await page.locator("[data-recovery-position]").evaluateAll((all) => all.map((e) => e.getAttribute("data-recovery-position")))).toEqual(["2", "9", "23"]);
    await page.waitForSelector("[data-recovery-words]", { state: "detached" });
    await page.fill("[name=recoveryWord0]", "lemonc");
    await press(page, "[data-recovery-confirm]");
    expect(await focused(page)).toBe("recoveryWord1");
    expect(await asked(page, "recovery.confirm")).toEqual([]);
    await page.fill("[name=recoveryWord1]", "wrong");
    await page.fill("[name=recoveryWord2]", " LemonX ");
    await press(page, "[data-recovery-confirm]");
    await page.waitForFunction(() => document.activeElement?.getAttribute("name") === "recoveryWord0");
    expect(await line(page)).toBe("One of the words is not the right one");
    await page.fill("[name=recoveryWord1]", "lemonj");
    await press(page, "[data-recovery-confirm]");
    await page.waitForSelector(".app-frame");
    expect((await asked(page, "recovery.confirm")).at(-1)).toMatchObject({ password: PASSWORD, answers: ["lemonc", "lemonj", "lemonx"] });
    await page.close();
  }, 120_000);

  test("a save that fails keeps the same words and can be tried again", async () => {
    const page = await start({ ...signedUp, "recovery.confirm": [{ error: "network", after: 1500 }, { result: IN }] });
    await toWords(page);
    // The list never shows before the words are saved, not even for a moment.
    await page.evaluate(() => {
      new MutationObserver(() => {
        if (document.querySelector(".app-frame")) Reflect.set(window, "__early", true);
      }).observe(document.body, { subtree: true, childList: true });
    });
    await page.click("[data-recovery-save]");
    await page.waitForSelector("[data-cube=busy]");
    await page.waitForFunction(() => document.querySelector("#recovery-title [role=alert]") !== null);
    // Refused: no file.
    expect(await files(page)).toEqual([]);
    expect(await page.locator("[data-recovery-next]").count()).toBe(0);
    await at(page, "recovery");
    expect(await page.evaluate((): unknown => Reflect.get(window, "__early"))).toBeUndefined();
    expect(await page.locator("[data-recovery-words] code").allInnerTexts()).toEqual(FIRST);
    expect((await asked(page, "recovery.generate")).length).toBe(1);
    expect(await held(page)).toBe(PASSWORD);
    await page.click("[data-recovery-save]");
    await page.click("[data-recovery-next]");
    expect(await files(page)).toEqual([`${FIRST.join(" ")}\n`]);
    await page.waitForSelector(".app-frame");
    await page.close();
  }, 120_000);

  test("opened again: new words, the password asked, and the older file declared void", async () => {
    const page = await start({ init: { result: NEW }, "recovery.confirm": [{ error: "credentials" }, { result: IN }] });
    await page.waitForSelector("[data-recovery-words]");
    expect(await page.innerText("[data-recovery-again]")).toBe("These are new words. An older file no longer works.");
    await page.click("[data-recovery-save]");
    expect(await focused(page)).toBe("recoveryPassword");
    expect(await asked(page, "recovery.confirm")).toEqual([]);
    await page.fill("[name=recoveryPassword]", "not this one");
    await page.click("[data-recovery-save]");
    await page.waitForFunction(() => document.querySelector("#recovery-title")?.textContent?.trim() === "Wrong password");
    expect(await page.locator("[data-recovery-words] code").allInnerTexts()).toEqual(FIRST);
    await page.fill("[name=recoveryPassword]", PASSWORD);
    await page.click("[data-recovery-save]");
    await page.click("[data-recovery-next]");
    await page.waitForSelector(".app-frame");
    await page.close();
  }, 120_000);

  test("the password is gone once the page is left", async () => {
    const page = await start(signedUp);
    await toWords(page);
    expect(await held(page)).toBe(PASSWORD);
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    expect(await held(page)).toBe("");
    // The words stay: only the password is asked for again.
    await page.click("[data-recovery-written]");
    await page.waitForSelector("[name=recoveryPassword]");
    expect(await page.locator("[data-recovery-words] code").allInnerTexts()).toEqual(FIRST);
    // The same words, so the file saved from them is still good: nothing says otherwise.
    expect(await page.locator("[data-recovery-again]").count()).toBe(0);
    await page.close();
  }, 120_000);
});

describe("coming back", () => {
  test("a refused login keeps the fields and says so", async () => {
    const page = await start({ init: { result: OUT }, "account.login": { error: "credentials", after: 1500 } });
    await page.click("[data-arrival-login]");
    await at(page, "login");
    await page.fill("[name=login]", "lea.m");
    await page.fill("[name=password]", "not this one");
    await submit(page, "login");
    await page.waitForSelector("[data-cube=busy]");
    // The page that leaves for the cube still says "login": wait for the one that comes back.
    await page.waitForSelector("[data-cube=busy]", { state: "detached" });
    await at(page, "login");
    expect(await line(page)).toBe("Wrong login or password");
    expect([await page.inputValue("[name=login]"), await page.inputValue("[name=password]")]).toEqual(["lea.m", "not this one"]);
    await page.close();
  }, 120_000);

  test("recovery: a mistyped word is caught here, and two new passwords must agree", async () => {
    const page = await start({ init: { result: OUT }, "recovery.check": [{ result: false }, { result: true }], "recovery.login": { result: IN }, "backup.restore": { error: "notFound" }, snapshot: { result: IN } });
    await page.click("[data-arrival-login]");
    await page.click("[data-arrival-forgot]");
    await at(page, "words");
    await page.fill("[name=login]", "lea.m");
    await page.fill("[name=recoveryWords]", FIRST.slice(0, 17).join(" "));
    expect(await page.innerText(".big-field__count")).toBe("17 of 24");
    await page.fill("[name=recoveryWords]", FIRST.join(" ").replace("lemonc", "lemmonc"));
    await page.waitForFunction(() => document.querySelector("#arrival-title")?.textContent?.includes("One of the words is wrong"));
    await submit(page, "words");
    expect(await focused(page)).toBe("recoveryWords");
    await page.fill("[name=recoveryWords]", FIRST.join(" "));
    await page.waitForFunction(() => document.querySelector(".big-field__count")?.textContent === "24 of 24" && !document.querySelector("h1 [role=alert]"));
    await submit(page, "words");
    await at(page, "newPassword");
    await page.fill("[name=password]", PASSWORD);
    await submit(page, "newPassword");
    expect(await focused(page)).toBe("confirm");
    expect(await asked(page, "recovery.login")).toEqual([]);
    await page.fill("[name=confirm]", PASSWORD);
    await submit(page, "newPassword");
    await page.waitForSelector(".app-frame");
    expect(await asked(page, "recovery.login")).toMatchObject([{ login: "lea.m", words: FIRST.join(" "), newPassword: PASSWORD }]);
    await page.close();
  }, 120_000);
});

/** Times, in the page, from the click until the canvas of the cube is empty again. */
const OPENING = `
  window.__drawn = [];
  const clear = CanvasRenderingContext2D.prototype.clearRect;
  const curve = CanvasRenderingContext2D.prototype.quadraticCurveTo;
  let shape = "";
  CanvasRenderingContext2D.prototype.clearRect = function (...a) { window.__drawn.push({ t: performance.now(), shape }); shape = ""; return clear.apply(this, a); };
  CanvasRenderingContext2D.prototype.quadraticCurveTo = function (...a) { if (shape.length < 4000) shape += a.map(Math.round).join() + ";"; return curve.apply(this, a); };
`;

describe("unlock", () => {
  test("a wrong passphrase is said, emptied and can be typed again at once; the right one opens", async () => {
    const locked = snapshot({}, { ...LOCKED, maxFailures: 5, failures: 3 });
    const page = await start({ init: { result: locked }, "vault.unlockPassphrase": [{ result: { outcome: "wrong", snapshot: snapshot({}, { ...LOCKED, maxFailures: 5, failures: 4 }) } }, { result: { outcome: "unlocked", snapshot: IN } }] });
    await page.waitForSelector("[data-lock]");
    expect(await focused(page)).toBe("unlockPassphrase");
    expect(await page.innerText("[data-lock-attempts]")).toBe("2 tries left before erasure");
    await page.fill("[name=unlockPassphrase]", "wrong one");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("#lock-title")?.textContent === "Wrong passphrase");
    expect(await page.inputValue("[name=unlockPassphrase]")).toBe("");
    expect(await focused(page)).toBe("unlockPassphrase");
    expect(await page.innerText("[data-lock-attempts]")).toBe("Last try before erasure");
    await page.keyboard.type("the right one");
    expect(await page.innerText("#lock-title")).toBe("QxChat is locked");
    await page.keyboard.press("Enter");
    await page.waitForSelector(".app-frame");
    await page.close();
  }, 120_000);

  test("nothing of the account shows while it is locked", async () => {
    const page = await start({ init: { result: snapshot({}, { ...LOCKED, accounts: [{ id: ME, label: "lea.m", protected: true, createdMs: 1 }] }) } });
    await page.waitForSelector("[data-lock]");
    expect(await page.innerText("body")).not.toContain("lea.m");
    await page.close();
  }, 120_000);

  test("Forgotten? says what the words bring back, and opens the arrival on them", async () => {
    const page = await start({ init: { result: snapshot({}, LOCKED) }, "accounts.add": { result: OUT } });
    await page.click("[data-lock-forgotten]");
    expect(await focused(page)).not.toBe("unlockPassphrase");
    expect(await page.innerText("[data-lock]")).toContain("This device’s messages stay closed.");
    await page.click("[data-lock-back]");
    expect(await focused(page)).toBe("unlockPassphrase");
    await page.click("[data-lock-forgotten]");
    await page.click("[data-lock-words]");
    await at(page, "words");
    await page.close();
  }, 120_000);

  test("erased after too many tries: the page says it and leads to the login", async () => {
    const page = await start({ init: { result: snapshot({}, { ...LOCKED, maxFailures: 5, failures: 4 }) }, "vault.unlockPassphrase": { result: { outcome: "wiped", snapshot: OUT } } });
    await page.fill("[name=unlockPassphrase]", "wrong one");
    await page.keyboard.press("Enter");
    await page.waitForSelector("[data-wiped]");
    await page.click("[data-wiped] [type=submit]");
    await at(page, "login");
    await page.close();
  }, 120_000);

  test("the opening is over within 0.8 s and never in the way of the chats", async () => {
    const page = await start({ init: { result: snapshot({}, LOCKED) }, "vault.unlockPassphrase": { result: { outcome: "unlocked", snapshot: IN } } }, { motion: true, init: OPENING });
    await page.fill("[name=unlockPassphrase]", "the right one");
    await page.evaluate(() => {
      new MutationObserver((_, watcher) => {
        if (!document.querySelector(".app-frame")) return;
        watcher.disconnect();
        const canvas = document.querySelector(".cube-canvas");
        const covered = document.elementFromPoint(200, 300) === canvas;
        Reflect.set(window, "__opened", { t: performance.now(), covered });
      }).observe(document.body, { subtree: true, childList: true });
    });
    await page.keyboard.press("Enter");
    await page.waitForSelector(".app-frame");
    await page.waitForTimeout(1500);
    const { t, covered, last } = await page.evaluate(() => {
      const opened = Reflect.get(window, "__opened") as { t: number; covered: boolean };
      const frames = Reflect.get(window, "__drawn") as { t: number }[];
      return { ...opened, last: frames.at(-1)?.t ?? 0 };
    });
    expect(covered).toBe(false);
    expect(last - t).toBeGreaterThan(300);
    expect(last - t).toBeLessThan(900);
    await page.close();
  }, 120_000);

  test("a slow start: the cube is drawn all the time, from the splash to the welcome page", async () => {
    const page = await start({ init: { result: OUT, after: 1500 } }, { motion: true, init: OPENING });
    await page.waitForSelector("#splash", { state: "detached" });
    await page.evaluate(() => Reflect.set(window, "__drawn", []));
    await page.waitForTimeout(500);
    const shapes = await page.evaluate(() => (Reflect.get(window, "__drawn") as { shape: string }[]).slice(1).map((f) => f.shape));
    // Hundreds of points, not one: the cube has its size and its place.
    expect(new Set((shapes.at(-1) ?? "").split(";")).size).toBeGreaterThan(50);
    await at(page, "welcome");
    await page.close();
  }, 120_000);

  for (const motion of [true, false]) {
    test(motion ? "waiting turns the layers" : "reduced motion: waiting turns nothing, only the colour changes", async () => {
      const page = await start({ init: { result: snapshot({}, LOCKED) }, "vault.unlockPassphrase": { result: { outcome: "wrong", snapshot: snapshot({}, LOCKED) }, after: 2500 } }, { motion, init: OPENING });
      await page.waitForSelector("[data-lock]");
      await page.fill("[name=unlockPassphrase]", "some words here");
      await page.waitForTimeout(1500);
      await page.evaluate(() => Reflect.set(window, "__drawn", []));
      await page.keyboard.press("Enter");
      await page.waitForTimeout(1500);
      const shapes = await page.evaluate(() => (Reflect.get(window, "__drawn") as { shape: string }[]).slice(1).map((f) => f.shape));
      expect(shapes.length).toBeGreaterThan(10);
      if (motion) expect(new Set(shapes).size).toBeGreaterThan(10);
      else expect(new Set(shapes).size).toBe(1);
      await page.close();
    }, 120_000);
  }
});

describe("the public @name", () => {
  test("free, taken or reserved while typing; red only on the answer; Continue only for a free one", async () => {
    if (!browser) throw new Error("no browser");
    const page = await browser.newPage({ locale: "en-US", reducedMotion: "reduce" });
    await page.goto(`${origin}/#/screens/arrival-at`);
    await page.waitForSelector("[name=atName]", { timeout: 60_000 });
    const off = () => page.locator("[type=submit]").getAttribute("aria-disabled");
    const says = (text: string) => page.waitForFunction((wanted) => document.querySelector("#at-status")?.textContent?.trim() === wanted, text);
    for (const short of ["l..a", "le"]) {
      await page.fill("[name=atName]", short);
      expect(await line(page)).toContain("at least 3 characters");
      expect([await red(page), await off()]).toEqual([0, "true"]);
    }
    for (const [name, answer] of [["lea", "Taken"], ["qxchat", "Reserved"]] as const) {
      await page.fill("[name=atName]", name);
      expect(await red(page)).toBe(0);
      await says(answer);
      expect([await red(page), await off(), await page.innerText("h1")]).toEqual([1, "true", "Your @"]);
    }
    await page.fill("[name=atName]", "lea.m");
    expect(await red(page)).toBe(0);
    await says("Free");
    expect(await off()).toBe("false");
    await page.close();
  }, 120_000);

  test("once the server offers names, the page comes after the words; Later leads to the chats", async () => {
    const page = await start({ init: { result: NEW }, "recovery.confirm": { result: IN } });
    await page.fill("[name=recoveryPassword]", PASSWORD);
    await page.evaluate(async () => {
      const path: string = "/src/shell/arrival/atName.ts";
      const module = (await import(path)) as { atNames: { value: unknown } };
      // The answer to a name comes late: it never overwrites the state of the next one.
      module.atNames.value = { check: (name: string) => new Promise((done) => setTimeout(() => done(name === "slow" ? "taken" : "free"), name === "slow" ? 900 : 0)), claim: () => Promise.resolve() };
    });
    await page.click("[data-recovery-save]");
    await page.click("[data-recovery-next]");
    await at(page, "at");
    await page.fill("[name=atName]", "slow");
    await page.waitForTimeout(600);
    await page.fill("[name=atName]", "quick");
    await page.waitForTimeout(1200);
    expect([await line(page), await red(page)]).toEqual(["Free", 0]);
    await page.click("[data-arrival-later]");
    await page.waitForSelector(".app-frame");
    await page.close();
  }, 120_000);

  test("until then, sign-up never opens it", async () => {
    const page = await start({ init: { result: NEW }, "recovery.confirm": { result: IN } });
    await page.fill("[name=recoveryPassword]", PASSWORD);
    await page.click("[data-recovery-save]");
    await page.click("[data-recovery-next]");
    await page.waitForSelector(".app-frame");
    expect(await page.locator("[name=atName]").count()).toBe(0);
    await page.close();
  }, 120_000);
});

interface View {
  width: number;
  height: number;
  locale?: string;
  theme?: "dark" | "light";
  textSize?: number;
}
/** The screens of the capture page, for what a person sees rather than does. One tab each: a tab that opens a hundred of them fills the memory. */
async function screens(names: readonly string[], view: View, look: (page: Page, name: string) => Promise<void>): Promise<void> {
  if (!browser) throw new Error("no browser");
  const { width, height, locale = "en", theme = "dark", textSize = 100 } = view;
  const context = await browser.newContext({ reducedMotion: "reduce", colorScheme: theme, viewport: { width, height } });
  await context.addInitScript(([l, th, z]) => {
    localStorage.setItem("qxchat2:locale", l);
    localStorage.setItem("qxchat2:appearance", JSON.stringify({ theme: th, textSize: z }));
  }, [locale, theme, textSize] as const);
  for (const name of names) {
    const page = await context.newPage();
    await open(page, name);
    await look(page, name);
    await page.close();
  }
  await context.close();
}
async function open(page: Page, name: string): Promise<void> {
  await page.goto(`${origin}/#/screens/${name}`);
  await page.waitForSelector(".arrival-shots .pile", { timeout: 60_000 });
  await page.waitForFunction(() => document.documentElement.dataset["steps"] === "done", null, { timeout: 60_000 });
  await page.waitForTimeout(200);
}

const PLAIN = ["onboarding", "arrival-invitation", "arrival-name", "arrival-name-ok", "arrival-password", "arrival-password-ok", "arrival-photo", "arrival-photo-chosen", "arrival-words", "arrival-words-saved", "arrival-words-again", "arrival-check", "arrival-at", "arrival-at-free", "arrival-login", "arrival-recover", "arrival-new-password"];
const WRONG = {
  "arrival-invitation-bad": "This link is not a complete invitation", "arrival-invitation-dead": "This invitation no longer works. Ask for another one.", "arrival-invitation-needed": "You need an invitation to create an account",
  "arrival-closed": "Sign-ups are closed", "arrival-name-taken": "Taken", "arrival-password-differ": "The two passwords differ", "arrival-login-refused": "Wrong login or password",
  "arrival-recover-bad": "One of the words is wrong", "arrival-recover-pair": "This login and these words don't go together", "arrival-check-wrong": "One of the words is not the right one",
};

describe("the pile", () => {
  test("an error is the title of a red sheet; no page without one is red; one main button each", async () => {
    const phone = { width: 390, height: 844 };
    await screens(PLAIN, phone, async (page, name) => {
      expect([name, await red(page), await page.locator("h1 [role=alert]").count(), await page.locator(".pile__main").count()]).toEqual([name, 0, 0, name === "onboarding" ? 0 : 1]);
    });
    await screens(Object.keys(WRONG), phone, async (page, name) => {
      expect([name, await red(page), (await page.innerText("h1 [role=alert]")).trim(), await page.locator(".pile__main").count()]).toEqual([name, 1, WRONG[name as keyof typeof WRONG], 1]);
    });
  }, 300_000);

  test("nothing is cut and no control is small: 320 px, 200 % text, Russian and Polish", async () => {
    const found: string[] = [];
    for (const [locale, textSize] of [["ru", 100], ["pl", 100], ["ru", 200], ["pl", 200]] as const) {
      await screens([...PLAIN, ...Object.keys(WRONG)], { width: 320, height: 568, locale, textSize }, async (page, name) => {
        const wrong = await page.evaluate(() => {
          const out: string[] = [];
          const pile = document.querySelector(".pile");
          if (pile && pile.scrollWidth > pile.clientWidth) out.push(`sideways ${pile.scrollWidth}`);
          for (const el of document.querySelectorAll<HTMLElement>(".pile *")) {
            if (el.closest(".m3-visually-hidden, .pile__spine, .pile__picture") || (el.closest(".pile--photo:not(.is-refused)") && el.closest("h1"))) continue;
            const box = el.getBoundingClientRect();
            if (!box.width) continue;
            if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth && getComputedStyle(el).display !== "inline") out.push(`cut ${el.className} ${el.textContent.trim().slice(0, 30)} ${el.scrollWidth}/${el.clientWidth} ${el.getAttribute("style") ?? ""}`);
            if (el.tagName === "BUTTON" && (box.width < 47.5 || box.height < 47.5)) out.push(`small ${el.className}`);
          }
          return out;
        });
        found.push(...wrong.map((w) => `${name} ${locale} ${textSize}: ${w}`));
      });
    }
    expect(found).toEqual([]);
  }, 600_000);

  test("the longest of the 2048 words never touches the next column", async () => {
    const found: string[] = [];
    for (const [width, height] of [[390, 844], [320, 568], [1240, 740], [900, 560]] as const) {
      await screens(["arrival-words-saved"], { width, height }, async (page) => {
        // From the end of the word to the number of the next column.
        const room = await page.evaluate(() => {
          const items = [...document.querySelectorAll<HTMLElement>("[data-recovery-words] li")];
          const box = (el: Element | null) => (el as HTMLElement).getBoundingClientRect();
          return Math.min(...["mushroom", "champion", "mosquito", "shoulder", "swimming", "tomorrow"].flatMap((word) => {
            for (const li of items) (li.querySelector("code") as HTMLElement).textContent = word;
            return items.map((li) => box(li).right + box(li.querySelector("small")).left - box(li).left - box(li.querySelector("code")).right);
          }));
        });
        if (room < 4) found.push(`${width}: ${room}`);
      });
    }
    expect(found).toEqual([]);
  }, 120_000);

  test("the phone page under 900 x 560, the computer page from there; sheets reach both edges, the button stops at 1040", async () => {
    for (const [width, height, wide] of [[899, 740, false], [900, 559, false], [900, 560, true], [1240, 740, true], [2560, 1080, true]] as const) {
      await screens(["arrival-login"], { width, height }, async (page) => {
      const { rail, right, bottom, main, unit } = await page.evaluate(() => {
        const box = (q: string) => (document.querySelector(q) as HTMLElement).getBoundingClientRect();
        return { rail: box(".pile__rail").width, right: box(".pile__way").right, bottom: box(".pile__way").bottom, main: box(".pile__main").width, unit: box(".pile__logo").width / 76 };
      });
      expect([width, rail < width / 2, right, bottom]).toEqual([width, wide, width, height]);
      expect(main).toBeLessThanOrEqual(wide ? 1040 * unit + 1 : 640);
      });
    }
  }, 120_000);

  for (const theme of ["dark", "light"] as const) {
    test(`text has contrast, buttons that are off included; the focus shows on every control (${theme})`, async () => {
      const axe = path.join(ROOT, "node_modules", "axe-core", "axe.min.js");
      const found: string[] = [];
      await screens([...PLAIN, ...Object.keys(WRONG)], { width: 1240, height: 740, theme }, async (page, name) => {
        await page.addScriptTag({ path: axe });
        found.push(
          ...(await page.evaluate(async (screen) => {
            // axe leaves out what is off; the drawing does not.
            for (const off of document.querySelectorAll("[aria-disabled]")) off.removeAttribute("aria-disabled");
            const run = (Reflect.get(window, "axe") as { run: (where: string, options: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> }).run;
            const { violations } = await run(".pile", { resultTypes: ["violations"] });
            return violations.filter((v) => !v.id.startsWith("landmark")).flatMap((v) => v.nodes.map((n) => `${screen} ${v.id} ${n.target.join(" ")}`));
          }, name))
        );
        for (let i = 0; i < 8; i++) {
          await page.keyboard.press("Tab");
          const seen = await page.evaluate(() => {
            const el = document.activeElement;
            if (!(el instanceof HTMLButtonElement) || !el.closest(".pile")) return "";
            return getComputedStyle(el).outlineStyle === "none" ? el.className : "";
          });
          if (seen) found.push(`${name} no focus line ${seen}`);
        }
      });
      expect(found).toEqual([]);
    }, 300_000);
  }

  test("keyboard order: fields, main button, the other way, the arrow; Escape is the arrow", async () => {
    const page = await start({ init: { result: OUT } });
    await page.click("[data-arrival-login]");
    await at(page, "login");
    const order: string[] = [];
    for (let i = 0; i < 6; i++) {
      order.push(await page.evaluate(() => document.activeElement?.getAttribute("name") ?? document.activeElement?.className ?? ""));
      if (i < 5) await page.keyboard.press("Tab");
    }
    expect([order[0], order[1], order[3], order[4], order[5]]).toEqual(["login", "password", "pile__main", "pile__way", "pile__back"]);
    await page.keyboard.press("Escape");
    await at(page, "welcome");
    await page.close();
  }, 120_000);

  test("a page takes what is typed while its sheet still moves; nothing travels under reduced motion", async () => {
    for (const motion of [true, false]) {
      const page = await start({ init: { result: OUT } }, { motion });
      await page.waitForSelector("[data-arrival-login]");
      const moving = page.evaluate(
        () =>
          new Promise<boolean>((done) => {
            document.querySelector<HTMLElement>("[data-arrival-login]")?.click();
            setTimeout(() => {
              const frames = document.getAnimations().flatMap((a) => (a.effect instanceof KeyframeEffect ? a.effect.getKeyframes() : []));
              done(frames.some((f) => "translate" in f || "transform" in f || "scale" in f));
            }, 60);
          })
      );
      await page.waitForSelector("[data-arrival=login] [name=login]", { state: "attached" });
      await page.keyboard.type("lea");
      expect(await moving).toBe(motion);
      expect(await page.locator("[data-arrival=login] [name=login]").inputValue()).toBe("lea");
      await page.close();
    }
  }, 120_000);
});

test("nothing typed or drawn reaches the console", () => {
  const all = said.join("\n");
  for (const secret of [PASSWORD, "lemonc", "the right one", "lea.m", TOKEN]) expect(all).not.toContain(secret);
});
