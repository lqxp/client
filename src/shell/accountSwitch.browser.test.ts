// The real app in a real browser, with a stand-in for the worker that knows
// two accounts: what was opened or typed on the screen of one (a confirmation,
// a passphrase, a password) is gone once the other is shown, and a call or a
// refused configuration never lets one pass for the other.
// Run: bun test src/shell/accountSwitch.browser.test.ts
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const b64 = (bytes: number) => Buffer.alloc(bytes, 7).toString("base64");
const A = "a".repeat(32);
const B = "b".repeat(32);

const CONFIG = {
  schema: 1,
  qxp2: {
    enabled: true, guichetUrl: "wss://chat.example/g", posteRpcUrl: "wss://chat.example/p", posteFeedUrl: "wss://chat.example/f", vitrineUrl: "https://chat.example/v",
    guichetStatic: b64(1216), posteStatic: b64(1216), checkpointKey: b64(1952), logKey: b64(32), issuer: "g.example", origin: "p.example", feedId: 1, witnesses: [b64(1952)], witnessThreshold: 1
  }
};

/** What the worker answers while `account` is the current one. */
const snapshot = (account: string, loggedIn: boolean, vault: object) => ({
  loggedIn, login: loggedIn ? (account === A ? "alice" : "bob") : null, fingerprint: null, contacts: [], pending: 0,
  feed: { initialized: false, epoch: 0, firstSeq: 0, treeSize: 0 }, badges: [], recoveryRequired: false, backupEnabled: false,
  configSeq: null, configOutdated: false, feedSplitView: false, channel: null, unread: [], chatFlags: [], groups: [],
  vault: {
    account, locked: false, unreadable: null, refused: null, repairs: { repaired: 0, lostMessages: 0, unreadablePages: 0 }, passphrase: false, webauthn: null, autoLockMinutes: null, maxFailures: null, failures: 0,
    accounts: [A, B].map((id) => ({ id, label: id === A ? "alice" : "bob", protected: false, createdMs: 1 })), ...vault
  }
});

/** Account B logged in, whatever A is. */
const LOGGED_IN = {};

let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let origin = "";

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  origin = new URL(url).origin;
  browser = await chromium.launch({ ...(CHROMIUM ? { executablePath: CHROMIUM } : {}), args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

/** Messages of the worker for one request, in order; the last one answers it. */
type Script = Record<string, object[][]>;

/**
 * The app on account A; the switch to B is answered when `release` is called.
 * `script`: what each request of an op gets, one entry per request; requests
 * then wait for the switch before them, as in the worker.
 */
async function start(loggedIn: boolean, a: object, b: object, script: Script | null = null): Promise<{ page: Page; release: () => Promise<void> }> {
  if (!browser) throw new Error("no browser");
  const page = await browser.newPage({ locale: "en-US", reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  await page.route("**/runtime-config.json", (route) => route.fulfill({ json: CONFIG }));
  await page.addInitScript(
    ([first, second, scripted]) => {
      const asked: object[] = [];
      Reflect.set(window, "__asked", asked);
      let waiting: (() => void)[] | null = null;
      class TwoAccounts {
        onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
        onerror: (() => void) | null = null;
        postMessage(request: { id: number; op: string }): void {
          const { id, op } = request;
          asked.push(request);
          Reflect.set(window, "__push", (data: unknown) => this.onmessage?.(new MessageEvent("message", { data })));
          const next = scripted?.[op]?.shift();
          if (next) {
            const send = () => next.forEach((body, i) => setTimeout(() => this.onmessage?.(new MessageEvent("message", { data: i === next.length - 1 ? { id, op, ...body } : body })), 0));
            if (waiting) waiting.push(send);
            else send();
            return;
          }
          const answer = (body: object) => setTimeout(() => this.onmessage?.(new MessageEvent("message", { data: { id, op, ...body } })), 0);
          if (op === "init") answer({ ok: true, result: first });
          else if (op === "accounts.switch") {
            waiting = [];
            Reflect.set(window, "__release", () => {
              answer({ ok: true, result: second });
              const after = waiting ?? [];
              waiting = null;
              for (const send of after) send();
            });
          }
          else answer({ ok: false, error: { code: "internal" } });
        }
        terminate(): void {}
      }
      Reflect.set(window, "Worker", TwoAccounts);
    },
    [snapshot(A, loggedIn, a), snapshot(B, b === LOGGED_IN || loggedIn, b), script] as const
  );
  await page.goto(`${origin}/`);
  return {
    page,
    release: async () => {
      await page.waitForFunction(() => Reflect.has(window, "__release"), undefined, { timeout: 10_000 });
      await page.evaluate(() => void Reflect.apply(Reflect.get(window, "__release") as () => void, undefined, []));
    }
  };
}
/** Everywhere the other accounts are behind a button; in the settings it is on our own page. */
const toBob = async (page: Page) => {
  if (await page.locator("[data-other-accounts]").count()) await page.click("[data-other-accounts]");
  await page.click('[data-account="bob"]', { timeout: 10_000 });
};

test("the erasure asked on one unreadable account is not asked on the next", async () => {
  const { page, release } = await start(false, { unreadable: "damaged" }, { unreadable: "newer" });
  const title = await page.textContent("#unreadable-title", { timeout: 60_000 });
  await page.click("[data-erase]");
  expect(await page.locator("[data-erase-yes]").count()).toBe(1);
  await toBob(page);
  await release();
  await page.waitForFunction((was) => document.querySelector("#unreadable-title")?.textContent !== was, title, { timeout: 10_000 });
  expect(await page.locator("[data-erase-yes]").count()).toBe(0);
  await page.close();
}, 120_000);

test("a passphrase typed for one locked account does not stay for the next", async () => {
  const { page, release } = await start(false, { locked: true, passphrase: true }, { locked: true, passphrase: true, maxFailures: 5 });
  await page.fill("input[name=unlockPassphrase]", "meant for alice", { timeout: 60_000 });
  await toBob(page);
  await release();
  await page.waitForSelector("[data-lock-attempts]", { timeout: 10_000 });
  expect(await page.inputValue("input[name=unlockPassphrase]")).toBe("");
  await page.close();
}, 120_000);

test("a log-out and a deletion begun while the switch is under way do not reach the next account", async () => {
  const { page, release } = await start(true, {}, {});
  await page.getByRole("button", { name: "Settings", exact: true }).click({ timeout: 60_000 });
  await page.click('[data-settings-section="profile"]');
  await toBob(page);
  // Under the open sheets: pressed without the pointer.
  await page.locator("[data-settings-delete]").dispatchEvent("click");
  await page.fill("input[name=deletePassword]", "meant for alice");
  await page.locator("[data-settings-logout]").dispatchEvent("click");
  expect(await page.locator("[data-settings-logout-yes]").count()).toBe(1);
  await release();
  // The first chats of Bob, or Alice's settings with Bob's name on them.
  await page.waitForFunction(() => !document.querySelector("[data-settings-home]") || document.querySelector(".settings-home__name")?.textContent === "bob", undefined, { timeout: 10_000 });
  await page.waitForTimeout(500);
  expect([await page.locator("[data-settings-logout-yes]").count(), await page.locator("input[name=deletePassword]").count()]).toEqual([0, 0]);
  await page.close();
}, 120_000);

const WORDS = Array.from({ length: 24 }, () => "abandon").join(" ");
const REFUSED = { ok: false, error: { code: "invalid" } };

async function recover(page: Page, login: string): Promise<void> {
  await page.click("[data-arrival-login]", { timeout: 60_000 });
  await page.click("[data-arrival-forgot]");
  await page.fill("[data-arrival=words] input[name=login]", login);
  await page.fill("[name=recoveryWords]", WORDS);
  await page.click("[data-arrival=words] [type=submit]");
  await page.fill("[data-arrival=newPassword] input[name=password]", "a long enough password");
  await page.fill("input[name=confirm]", "a long enough password");
  await page.click("[data-arrival=newPassword] [type=submit]");
}

test("a recovery begun while the switch is under way names the screen it was typed on, not the next account", async () => {
  const { page, release } = await start(false, { account: null }, LOGGED_IN, { "recovery.check": [[{ ok: true, result: true }]], "recovery.login": [[REFUSED]] });
  await page.waitForSelector("[data-arrival-login]", { timeout: 60_000 });
  await toBob(page);
  // The list of accounts stays open while the switch is under way; the person puts it away.
  await page.locator(".m3-sheet-scrim").click({ position: { x: 5, y: 5 } });
  await recover(page, "carol");
  await release();
  const asked = await page.waitForFunction(() => (Reflect.get(window, "__asked") as { op: string; account?: unknown }[]).find((r) => r.op === "recovery.login"), undefined, { timeout: 10_000 });
  expect(Reflect.get((await asked.jsonValue()) ?? {}, "account")).toBeNull();
  await page.close();
}, 120_000);

test("a recovery tried again after its first save failed opens the account, and says the backup is still to restore", async () => {
  const { page } = await start(false, { account: null }, {}, {
    "recovery.check": [[{ ok: true, result: true }], [{ ok: true, result: true }]],
    "recovery.login": [[{ ok: false, error: { code: "storage" } }], [{ push: "events", events: [], snapshot: snapshot(B, true, {}) }, REFUSED]]
  });
  await recover(page, " Bob ");
  await page.waitForSelector("[data-arrival] h1 [role=alert]", { timeout: 10_000 });
  await page.click("[data-arrival=newPassword] [type=submit]");
  await page.waitForSelector("[data-restore-notice]", { timeout: 10_000 });
  expect(await page.locator("[data-arrival]").count()).toBe(0);
  await page.close();
}, 120_000);

test("a switch that fails leaves the alarms of the account shown", async () => {
  const alarm = { push: "events", events: [{ type: "alarm", alarm: "backup-rollback" }], snapshot: snapshot(A, true, {}) };
  const { page } = await start(true, {}, {}, {
    init: [[alarm, { ok: true, result: snapshot(A, true, {}) }]],
    "accounts.switch": [[{ ok: false, error: { code: "configInvalid" } }]]
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click({ timeout: 60_000 });
  await page.click('[data-settings-section="profile"]');
  await toBob(page);
  await page.waitForSelector(".account-switcher [role=alert]", { timeout: 10_000 });
  expect(await page.locator('[data-alarm="backup-rollback"]').count()).toBe(1);
  await page.close();
}, 120_000);

type Asked = { op: string; account?: unknown; contact?: unknown; call?: unknown };
const asked = (page: Page): Promise<Asked[]> => page.evaluate(() => Reflect.get(window, "__asked") as Asked[]);

test("a configuration refused for the account shown: its warning stays, nothing goes round it, the other account opens", async () => {
  const { page, release } = await start(false, { refused: "configExpired" }, LOGGED_IN);
  await page.waitForSelector("[data-start-error]", { timeout: 60_000 });
  const warning = await page.textContent("#shell-start-error");
  expect(warning).toMatch(/configuration/i);
  // Another try and the other accounts, nothing else to press or fill in.
  const [reload, other, ...more] = await page.locator("[data-start-error] button, [data-start-error] input, [data-start-error] a").allTextContents();
  expect(reload).toMatch(/reload/i);
  expect(other).toContain("bob");
  expect(more).toEqual([]);
  await toBob(page);
  expect(await page.textContent("#shell-start-error")).toBe(warning);
  await release();
  await page.waitForSelector("[data-start-error]", { state: "detached", timeout: 10_000 });
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor({ timeout: 10_000 });
  expect((await asked(page)).find((r) => r.op === "accounts.switch")?.account).toBe(B);
  await page.close();
}, 120_000);

test("a switch refused too leaves the warning of the first account in view", async () => {
  const { page } = await start(false, { refused: "configExpired" }, {}, { "accounts.switch": [[{ ok: false, error: { code: "configExpired" } }]] });
  await page.waitForSelector("[data-start-error]", { timeout: 60_000 });
  await toBob(page);
  await page.waitForSelector(".account-switcher [role=alert]", { timeout: 10_000 });
  expect(await page.locator("#shell-start-error").count()).toBe(1);
  await page.close();
}, 120_000);

const CALL = "c".repeat(43);
const ringing = { push: "events", events: [{ type: "callIncoming", call: CALL, conversation: "ana", media: { audio: true, video: false, screen: false } }], snapshot: snapshot(A, true, {}) };
const DONE = { ok: true, result: null };

test("a switch during a call asks first; on yes the call is hung up, from its account, before the switch", async () => {
  const { page, release } = await start(true, {}, {}, { init: [[ringing, { ok: true, result: snapshot(A, true, {}) }]], "calls.accept": [[DONE]], "calls.openMedia": [[DONE]], "calls.setMedia": [[DONE], [DONE]] });
  await page.waitForSelector("[data-call-accept=voice]", { timeout: 60_000 });
  await page.click("[data-call-accept=voice]");
  await page.waitForFunction(() => (Reflect.get(window, "__asked") as { op: string }[]).some((r) => r.op === "calls.openMedia"), undefined, { timeout: 10_000 });
  // The call is shown over the page: pressed without the pointer.
  await page.getByRole("button", { name: "Settings", exact: true, includeHidden: true }).first().dispatchEvent("click");
  await page.locator('[data-settings-section="profile"] button').dispatchEvent("click");
  await page.locator("[data-other-accounts]").dispatchEvent("click");
  const bob = page.locator('[data-account="bob"] button');
  await bob.dispatchEvent("click");
  await page.waitForSelector("[data-switch-in-call]", { state: "attached", timeout: 10_000 });
  await page.locator("[data-switch-stay]").dispatchEvent("click");
  await page.waitForSelector("[data-switch-in-call]", { state: "detached", timeout: 10_000 });
  await page.waitForTimeout(300);
  expect((await asked(page)).filter((r) => r.op === "calls.hangUp" || r.op === "accounts.switch")).toEqual([]);
  await bob.dispatchEvent("click");
  await page.locator("[data-switch-yes]").dispatchEvent("click");
  await release();
  await page.waitForFunction(() => document.querySelector("[data-call-phase]") === null, undefined, { timeout: 10_000 });
  const order = (await asked(page)).filter((r) => r.op === "calls.hangUp" || r.op === "accounts.switch");
  expect(order.map((r) => [r.op, r.account])).toEqual([["calls.hangUp", A], ["accounts.switch", B]]);
  await page.close();
}, 120_000);

test("a call answered while its camera or microphone still opens ends with a switch, and never comes back on the other account", async () => {
  const { page, release } = await start(true, {}, {}, { init: [[ringing, { ok: true, result: snapshot(A, true, {}) }]] });
  await page.waitForSelector("[data-call-accept=voice]", { timeout: 60_000 });
  await page.evaluate(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (wanted) => new Promise((resolve) => Reflect.set(window, "__opened", () => resolve(open(wanted))));
  });
  await page.click("[data-call-accept=voice]");
  await page.waitForFunction(() => Reflect.has(window, "__opened"), undefined, { timeout: 10_000 });
  await page.getByRole("button", { name: "Settings", exact: true, includeHidden: true }).first().dispatchEvent("click");
  await page.locator('[data-settings-section="profile"] button').dispatchEvent("click");
  await page.locator("[data-other-accounts]").dispatchEvent("click");
  await page.locator('[data-account="bob"] button').dispatchEvent("click");
  await page.locator("[data-switch-yes]").dispatchEvent("click");
  await release();
  await page.evaluate(() => (Reflect.get(window, "__opened") as () => void)());
  await page.waitForTimeout(1000);
  expect(await page.locator("[data-call-phase]").count()).toBe(0);
  const calls = (await asked(page)).filter((r) => ["calls.hangUp", "accounts.switch", "calls.accept", "calls.decline", "calls.openMedia"].includes(r.op));
  expect(calls.map((r) => [r.op, r.account])).toEqual([["calls.hangUp", A], ["accounts.switch", B]]);
  await page.close();
}, 120_000);

test("the chats of the account switched to are read in its name, and nothing of the first is asked for again", async () => {
  const contact = (conversation: string) => ({ conversation, displayName: conversation, verified: false, blocked: false, keyChanged: false, checkFailed: false, state: "active", createdMs: 1 });
  const { page } = await start(true, {}, {}, {
    init: [[{ ok: true, result: { ...snapshot(A, true, {}), contacts: [contact("ana")] } }]],
    "accounts.switch": [[{ ok: true, result: { ...snapshot(B, true, {}), contacts: [contact("leo")] } }]]
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click({ timeout: 60_000 });
  await page.click('[data-settings-section="profile"]');
  await toBob(page);
  await page.waitForFunction((b) => (Reflect.get(window, "__asked") as { op: string; account?: unknown }[]).some((r) => r.op === "conversations.page" && r.account === b), B, { timeout: 10_000 });
  const pages = (await asked(page)).filter((r) => r.op === "conversations.page").map((r) => [r.account, r.contact]);
  expect(new Set(pages.map(String))).toEqual(new Set([`${A},ana`, `${B},leo`]));
  await page.close();
}, 120_000);

const withAna = (account: string) => ({ ...snapshot(account, true, {}), contacts: [{ conversation: "ana", displayName: "ana", verified: false, blocked: false, keyChanged: false, checkFailed: false, state: "active", createdMs: 1 }] });

test("a text that does not go out: the switch asks before it leaves it behind, and goes only on yes", async () => {
  const { page, release } = await start(true, {}, {}, { init: [[{ ok: true, result: withAna(A) }]], "conversations.page": [[{ ok: true, result: [] }], [{ ok: true, result: [] }]], "conversations.send": [[]] });
  await page.locator("#conversation-ana").click({ timeout: 60_000 });
  const field = page.locator('textarea[name="message"]');
  await field.fill("still on its way");
  await field.press("Enter");
  await page.waitForFunction(() => (Reflect.get(window, "__asked") as { op: string }[]).some((r) => r.op === "conversations.send"), undefined, { timeout: 10_000 });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.click('[data-settings-section="profile"]');
  await toBob(page);
  const question = page.getByRole("alertdialog");
  await question.waitFor({ timeout: 10_000 });
  expect(await question.textContent()).toContain("may not be sent");
  await page.click("[data-leaving-stay]");
  await question.waitFor({ state: "detached", timeout: 10_000 });
  expect((await asked(page)).filter((r) => r.op === "accounts.switch")).toEqual([]);
  if (!(await page.locator('[data-account="bob"], [data-other-accounts]').count())) {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.click('[data-settings-section="profile"]');
  }
  await toBob(page);
  await page.click("[data-leaving-go]", { timeout: 10_000 });
  await release();
  expect((await asked(page)).filter((r) => r.op === "accounts.switch").map((r) => r.account)).toEqual([B]);
  await page.close();
}, 120_000);

test("a notification of the account left is closed; clicked all the same, it offers to go back there", async () => {
  const { page, release } = await start(true, {}, {}, { init: [[{ ok: true, result: withAna(A) }]] });
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor({ timeout: 60_000 });
  await page.evaluate((state) => {
    class Shown {
      static permission = "granted";
      onclick: (() => void) | null = null;
      closed = false;
      constructor() {
        Reflect.set(window, "__shown", this);
      }
      close(): void {
        this.closed = true;
      }
    }
    Reflect.set(window, "Notification", Shown);
    const event = { type: "notification", conversation: "ana", content: { type: "senderAndText", name: "Ana", text: "for alice" }, message: "m1", unread: 1, silent: false };
    (Reflect.get(window, "__push") as (data: unknown) => void)({ push: "events", events: [event], snapshot: state });
  }, withAna(A));
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.click('[data-settings-section="profile"]');
  await toBob(page);
  await release();
  await page.waitForFunction((b) => (Reflect.get(window, "__asked") as { op: string; account?: unknown }[]).some((r) => r.op !== "accounts.switch" && r.account === b), B, { timeout: 10_000 });
  expect(await page.evaluate(() => Reflect.get(Reflect.get(window, "__shown") as object, "closed") as boolean)).toBe(true);
  await page.evaluate(() => (Reflect.get(Reflect.get(window, "__shown") as object, "onclick") as () => void)());
  await page.locator("[data-notified-elsewhere]").waitFor({ timeout: 10_000 });
  expect((await asked(page)).filter((r) => r.op === "conversations.page" && r.account === B)).toEqual([]);
  await page.click("[data-notified-switch]");
  await page.waitForFunction((a) => (Reflect.get(window, "__asked") as { op: string; account?: unknown }[]).some((r) => r.op === "accounts.switch" && r.account === a), A, { timeout: 10_000 });
  await page.close();
}, 120_000);

for (const { way, op, section, press } of [
  { way: "a log-out", op: "account.logout", section: "profile", press: async (page: Page) => (await page.click("[data-settings-logout]"), await page.click("[data-settings-logout-yes]")) },
  { way: "a lock", op: "vault.lock", section: "privacy", press: async (page: Page) => (await page.click("[data-subject=lock]"), await page.getByRole("button", { name: "Lock now" }).click()) }
]) {
  test(`${way} covers the page from the press, whatever the vault waits for; refused, the page is back`, async () => {
    const { page } = await start(true, {}, {}, { init: [[{ ok: true, result: { ...withAna(A), vault: { ...withAna(A).vault, passphrase: true } } }]], "conversations.page": [[{ ok: true, result: [] }], [{ ok: true, result: [] }]], "conversations.send": [[]], [op]: [[]] });
    await page.locator("#conversation-ana").click({ timeout: 60_000 });
    const field = page.locator('textarea[name="message"]');
    await field.fill("still on its way");
    await field.press("Enter");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.click(`[data-settings-section="${section}"]`);
    await press(page);
    await page.waitForTimeout(300);
    // Not asked yet: a text is still waited for.
    expect((await asked(page)).filter((r) => r.op === op)).toEqual([]);
    const shown = () => page.evaluate(() => document.body.innerText.trim());
    expect(await shown()).toBe("Loading");
    if (op === "account.logout") {
      // The question is asked over the cover.
      await page.click("[data-leaving-go]", { timeout: 10_000 });
      await page.waitForSelector("[data-leaving]", { state: "hidden", timeout: 10_000 });
    }
    await page.waitForFunction((op) => (Reflect.get(window, "__asked") as { op: string }[]).some((r) => r.op === op), op, { timeout: 10_000 });
    expect(await shown()).toBe("Loading");
    // A call that rings meanwhile does not show either.
    await page.evaluate((state) => (Reflect.get(window, "__push") as (data: unknown) => void)({ push: "events", events: [{ type: "callIncoming", call: "c".repeat(43), conversation: "ana", media: { audio: true, video: false, screen: false } }], snapshot: state }), withAna(A));
    await page.waitForTimeout(300);
    expect(await shown()).toBe("Loading");
    await page.evaluate((op) => {
      const { id } = (Reflect.get(window, "__asked") as { id: number; op: string }[]).find((r) => r.op === op) ?? { id: 0 };
      (Reflect.get(window, "__push") as (data: unknown) => void)({ id, op, ok: false, error: { code: "storage" } });
    }, op);
    await page.waitForSelector("[data-cover]", { state: "detached", timeout: 10_000 });
    expect(await shown()).toMatch(/alice/);
    await page.close();
  }, 120_000);
}
