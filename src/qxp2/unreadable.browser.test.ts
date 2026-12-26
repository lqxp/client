// An account whose stored data cannot be read, in a real browser with the
// real worker and core: a message a contact deleted then reacted to, a page
// or a state that no longer opens, data of a newer version. The key, the
// data and the account stay on the device whatever happens; only the person
// erases them. No server: the feed finds nobody at the configured address.
// Run: bun test src/qxp2/unreadable.browser.test.ts
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { ANY_ACCOUNT } from "./protocol";
import { EXAMPLES } from "./testing/requests";
import type { Damage, Outcome, Setup, Step } from "./testing/unreadableAccount";
import type {} from "./testing/unreadable.entry";

const CHROMIUM = process.env.CHROMIUM || undefined;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, "..", "..");
const FIXTURES = path.join(HERE, "testing", "fixtures");
const PASS = "correct horse battery staple";

const fixture = (name: string) => readFileSync(path.join(FIXTURES, name));
/** The fixture's page: `"QXPM" ‖ u16 version ‖ one page ‖ its conversation (length 22, base64url) …`. */
const PAGE = fixture("reacted-tombstone.messages");
const CONVERSATION = PAGE.subarray(8, 30).toString("latin1");

/** `alice.state` is older than the sides of a 1:1, without which the core names no message: the side of this chat, as the core's own test adds it. */
const WITH_SIDE = (() => {
  const side = { contact_id: CONVERSATION, key: Buffer.alloc(32, 1).toString("base64url"), role: "Inviter", logged: 0, state: "pending", check_at: Number.MAX_SAFE_INTEGER };
  const parts = fixture("alice.state").toString("latin1").split('"kt":[]');
  if (parts.length !== 2) throw new Error("alice.state has sides already");
  return Buffer.from(parts.join(`"kt":[${JSON.stringify(side)}]`), "latin1");
})();

/** The fixture's configuration with a witness, as every client has (the core's own tests add it alike). */
const CONFIG = (() => {
  const config: unknown = JSON.parse(fixture("client-config.json").toString());
  if (typeof config !== "object" || config === null) throw new Error("client-config.json");
  return JSON.stringify({ ...config, witnesses: [Reflect.get(config, "checkpointKey")], witnessThreshold: 1 });
})();

let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let page: Page;
let blank = "";

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
  // A page of the same origin without the app: the test owns the worker.
  blank = `${new URL(url).origin}/unreadable-test`;
}, 120_000);

/**
 * A browser context of its own for each test: Chromium holds back the
 * WebSockets of a page whose connections keep failing, by up to our own limit
 * of 10 s, and nobody answers here.
 */
beforeEach(async () => {
  if (!browser) throw new Error("no browser");
  page = await browser.newPage();
  await page.route(blank, (route) => route.fulfill({ contentType: "text/html", body: '<!doctype html><title>t</title><script type="module" src="/src/qxp2/testing/unreadable.entry.ts"></script>' }));
  await page.goto(blank);
  await page.waitForFunction(() => window.__unreadable !== undefined, undefined, { timeout: 60_000 });
}, 120_000);

afterEach(async () => {
  await page.close();
});

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

async function open(damage: { state?: Damage; page?: Damage }, steps: Step[] = [], more: { runs?: number; passphrase?: string; config?: string; account?: Buffer } & Pick<Setup, "wrap" | "slot" | "fault" | "other" | "more"> = {}): Promise<Outcome> {
  const setup: Setup = {
    config: more.config ?? CONFIG,
    state: [...(more.account ?? fixture("alice.state"))],
    page: [...PAGE],
    conversation: CONVERSATION,
    damage: { state: damage.state ?? "none", page: damage.page ?? "none" },
    passphrase: more.passphrase ?? null,
    ...(more.wrap ? { wrap: more.wrap } : {}),
    ...(more.slot ? { slot: more.slot } : {}),
    ...(more.fault ? { fault: more.fault } : {}),
    ...(more.other ? { other: more.other } : {}),
    ...(more.more ? { more: more.more } : {})
  };
  return page.evaluate(
    async ([s, list, runs]) => {
      if (!window.__unreadable) throw new Error("harness missing");
      return window.__unreadable.openDamaged(s, list, runs);
    },
    [setup, steps, more.runs ?? 1] as const
  );
}

const field = (value: unknown, ...keys: string[]): unknown =>
  keys.reduce<unknown>((v, key) => (typeof v === "object" && v !== null ? Reflect.get(v, key) : undefined), value);
/** `vault` of the snapshot an answer carries. */
const vaultOf = (answer: unknown, key: string) => field(answer, "result", "vault", key);
const messages: Step = { op: "conversations.page", account: "$account", contact: CONVERSATION, before: null, limit: 200 };

/** The key, the account in the registry, and every sealed record are still what they were. */
function kept(outcome: Outcome): void {
  expect(outcome.after["keys"]).toEqual([outcome.account]);
  expect(outcome.after["state"]).toEqual(outcome.before["state"] ?? []);
  expect(outcome.after["pages"]).toEqual(outcome.before["pages"] ?? []);
}

describe("an account that cannot be read", () => {
  test("a reaction on a deleted message: the key is still there after the reload, and every message", async () => {
    const outcome = await open({}, [messages], { runs: 2 });
    expect(outcome.after["keys"]).toEqual([outcome.account]);
    expect(field(outcome.answers[0], "result", "loggedIn")).toBe(true);
    const list = field(outcome.answers[1], "result");
    expect(Array.isArray(list) && list.length > 20).toBe(true);
    // Repaired and saved at the first start: nothing left to repair at the second.
    expect(vaultOf(outcome.answers[0], "repairs")).toEqual({ repaired: 0, lostMessages: 0, unreadablePages: 0 });
  }, 120_000);

  test("the repair is counted", async () => {
    const outcome = await open({});
    expect(vaultOf(outcome.answers[0], "repairs")).toEqual({ repaired: 1, lostMessages: 0, unreadablePages: 0 });
  }, 60_000);

  for (const how of ["flip", "newer"] as const) {
    test(`a page that does not open (${how}) costs its messages only`, async () => {
      const outcome = await open({ page: how }, [messages], { runs: 2 });
      expect(outcome.after["keys"]).toEqual([outcome.account]);
      expect(outcome.after["pages"]).toEqual(outcome.before["pages"] ?? []);
      expect(field(outcome.answers[0], "result", "loggedIn")).toBe(true);
      expect(field(outcome.answers[1], "result")).toEqual([]);
      expect(vaultOf(outcome.answers[0], "repairs")).toEqual({ repaired: 0, lostMessages: 0, unreadablePages: 1 });
    }, 120_000);

    test(`a state that does not open (${how}): the account stays listed with its key and its data`, async () => {
      const outcome = await open({ state: how }, [{ op: "vault.readable", account: "$account" }], { runs: 2 });
      kept(outcome);
      const [init, readable] = outcome.answers;
      expect(vaultOf(init, "unreadable")).toBe(how === "newer" ? "newer" : "damaged");
      expect(vaultOf(init, "account")).toBe(outcome.account);
      expect(vaultOf(init, "locked")).toBe(false);
      const list = field(readable, "result");
      expect(Array.isArray(list) && list.length > 20).toBe(true);
      expect(field(Array.isArray(list) ? list[0] : null, "text")).toBe("alice 01");
    }, 120_000);
  }

  test("behind a passphrase, a state that does not open keeps its key too", async () => {
    const outcome = await open({ state: "flip" }, [{ op: "vault.unlockPassphrase", account: "$account", passphrase: PASS }], { passphrase: PASS });
    kept(outcome);
    expect(field(outcome.answers[1], "result", "outcome")).toBe("unlocked");
    expect(field(outcome.answers[1], "result", "snapshot", "vault", "unreadable")).toBe("damaged");
  }, 60_000);

  for (const fault of ["read", "full"] as const) {
    test(`a browser that refuses its storage (${fault}) is not damage, and never leads to an erasure`, async () => {
      const outcome = await open({}, [{ op: "account.logout", account: "$account" }], { fault });
      kept(outcome);
      expect(outcome.answers[0]?.ok).toBe(true);
      expect(vaultOf(outcome.answers[0], "unreadable")).toBe("storage");
      expect(vaultOf(outcome.answers[0], "account")).toBe(outcome.account);
      expect(outcome.answers[1]?.ok).toBe(false);
    }, 60_000);
  }

  test("a bad configuration is told as such, not as damage of the account", async () => {
    const outcome = await open({}, [], { config: JSON.stringify({ ...JSON.parse(CONFIG), checkpointKey: "AAAA" }) });
    kept(outcome);
    expect([vaultOf(outcome.answers[0], "refused"), vaultOf(outcome.answers[0], "unreadable"), vaultOf(outcome.answers[0], "account")]).toEqual(["configInvalid", null, outcome.account]);
  }, 60_000);

  test("behind a passphrase whose wrap is damaged, the right passphrase is never counted as wrong", async () => {
    const tries = Array.from({ length: 6 }, () => ({ op: "vault.unlockPassphrase", account: "$account", passphrase: PASS }));
    const outcome = await open({}, tries, { passphrase: PASS, wrap: "flip" });
    kept(outcome);
    expect(field(outcome.answers[1], "result", "snapshot", "vault", "unreadable")).toBe("damaged");
  }, 60_000);

  for (const passphrase of [undefined, PASS]) {
    test(`a key slot of a later version (${passphrase ? "passphrase" : "device key"}) is newer, not damaged`, async () => {
      const outcome = await open({}, [], { slot: "newer", ...(passphrase ? { passphrase } : {}) });
      kept(outcome);
      expect(vaultOf(outcome.answers[0], "unreadable")).toBe("newer");
      expect(vaultOf(outcome.answers[0], "account")).toBe(outcome.account);
    }, 60_000);
  }

  test("another account can be opened beside it, and it can be opened again", async () => {
    const outcome = await open({ state: "flip" }, [{ op: "accounts.add", account: "$account" }, { op: "accounts.switch", account: "$account" }]);
    kept(outcome);
    expect(vaultOf(outcome.answers[1], "account")).toBeNull();
    expect(vaultOf(outcome.answers[1], "unreadable")).toBeNull();
    expect(field(outcome.answers[1], "result", "vault", "accounts", "length")).toBe(1);
    expect(vaultOf(outcome.answers[2], "unreadable")).toBe("damaged");
  }, 60_000);

  test("a request made on the screen of another account touches nothing here", async () => {
    const other = "0123456789abcdef0123456789abcdef";
    const left = await open({ state: "flip" }, [{ op: "account.logout", account: other }]);
    kept(left);
    expect(left.answers[1]?.ok).toBe(false);
    // Counted as wrong here, it would lead to the erasure after too many.
    const locked = await open({}, [{ op: "vault.unlockPassphrase", account: other, passphrase: "the passphrase of the other" }], { passphrase: PASS });
    kept(locked);
    expect(locked.answers[1]?.ok).toBe(false);
  }, 60_000);

  test("a protection change, a deletion or a restore asked for another account is refused, and changes nothing here", async () => {
    const other = "0123456789abcdef0123456789abcdef";
    const bytes = new Uint8Array(32).fill(7);
    const asked: Step[] = [
      { op: "vault.setPassphrase", passphrase: "the passphrase of the other", current: { kind: "passphrase", passphrase: PASS } },
      { op: "vault.setWebAuthn", credentialId: bytes, prfSalt: bytes, secret: bytes, current: { kind: "passphrase", passphrase: PASS } },
      { op: "vault.setMaxFailures", max: 5 },
      { op: "vault.setAutoLock", minutes: 5 },
      { op: "vault.removeProtection", kind: "passphrase", current: { kind: "passphrase", passphrase: PASS } },
      { op: "account.changePassword", current: "a", next: "b" },
      { op: "account.delete", password: "a" },
      { op: "backup.restore", words: "w" }
    ];
    for (const passphrase of [null, PASS]) {
      const unlock: Step[] = passphrase ? [{ op: "vault.unlockPassphrase", account: "$account", passphrase }] : [];
      const outcome = await open({}, [...unlock, ...asked.map((step) => ({ ...step, account: other })), { op: "snapshot" }], passphrase ? { passphrase } : {});
      const last = outcome.answers.at(-1);
      expect([vaultOf(last, "passphrase"), vaultOf(last, "webauthn"), vaultOf(last, "maxFailures"), vaultOf(last, "autoLockMinutes")]).toEqual([passphrase !== null, null, null, null]);
      expect(outcome.after["keys"]).toEqual([outcome.account]);
      // Refused before anything is tried: nothing reached the network.
      expect(outcome.answers.slice(1 + unlock.length, -1).map((a) => field(a, "error", "code"))).toEqual(asked.map(() => "invalid"));
    }
  }, 120_000);

  test("the person erases it when they ask to", async () => {
    const outcome = await open({ state: "flip" }, [{ op: "account.logout", account: "$account" }]);
    // Still there until then.
    expect([vaultOf(outcome.answers[0], "account"), vaultOf(outcome.answers[0], "unreadable")]).toEqual([outcome.account, "damaged"]);
    expect([outcome.after["keys"], outcome.after["state"], outcome.after["pages"]]).toEqual([[], [], []]);
    expect(vaultOf(outcome.answers[1], "accounts")).toEqual([]);
  }, 60_000);
});

const CREDENTIALS = [
  { op: "account.login", login: "carol", password: "p" },
  { op: "account.register", login: "carol", password: "p", displayName: "Carol", invite: null },
  { op: "recovery.login", login: "carol", words: "w", newPassword: "p" }
];
const code = (answer: unknown) => field(answer, "error", "code");
/** What the page shows once it has this answer: its snapshot, else the last one pushed before it. */
const shown = (answer: Outcome["answers"][number] | undefined): unknown => (answer?.ok ? answer.result : answer?.pushed.at(-1));

describe("a log-in names the account shown", () => {
  test("typed on the screen of a new account, then a switch: it never runs on the account switched to", async () => {
    const asked = CREDENTIALS.map((step) => ({ ...step, account: null }));
    const outcome = await open({}, [{ op: "accounts.add", account: "$account" }, { op: "accounts.switch", account: "$account" }, ...asked]);
    // Refused before the network, which nobody answers here.
    expect(outcome.answers.slice(3).map(code)).toEqual(asked.map(() => "invalid"));
    for (const answer of outcome.answers.slice(3)) expect([field(shown(answer), "login"), field(shown(answer), "vault", "account")]).toEqual(["alice", outcome.account]);
  }, 60_000);

  for (const step of CREDENTIALS) {
    test(`${step.op}: the vault switched to never holds the session of another`, async () => {
      const outcome = await open({}, [{ op: "accounts.add", account: "$account" }, { op: "accounts.switch", account: "$other" }, { ...step, account: null }, { op: "snapshot" }], { other: "empty", fault: "none" });
      expect(vaultOf(outcome.answers[4], "account")).toBe(outcome.other);
      expect(field(outcome.answers[4], "result", "loggedIn")).toBe(false);
      const sealed = (stored: Outcome["before"]) => stored["state"]?.filter((record) => record.startsWith(`${outcome.other}=`));
      expect(sealed(outcome.before)).toHaveLength(1);
      expect(sealed(outcome.after)).toEqual(sealed(outcome.before));
      // Named, it is this account's own.
      const named = await open({}, [{ op: "accounts.switch", account: "$other" }, { ...step, account: "$other" }], { other: "empty", fault: "none" });
      expect([field(named.answers[2], "result", "loggedIn"), vaultOf(named.answers[2], "account")]).toEqual([true, named.other]);
    }, 60_000);

    test(`${step.op}: a retry after a first save that failed opens the new account, saved`, async () => {
      const again = { ...step, account: null };
      const outcome = await open({}, [{ op: "accounts.add", account: "$account" }, { op: "fault", fault: "state" }, again, { op: "fault", fault: "none" }, again, { op: "saved" }], { fault: "none" });
      const [, , first, second] = outcome.answers;
      expect(code(first)).toBe("storage");
      const created = outcome.after["keys"]?.find((id) => id !== outcome.account);
      expect([field(shown(second), "loggedIn"), field(shown(second), "vault", "account")]).toEqual([true, created]);
      expect(outcome.after["state"]?.length).toBe(2);
    }, 60_000);
  }
});

describe("a log-in never runs on a client somebody logged in on", () => {
  /** The harness tells of a client that already ran a log-in (`acceptedLogin.ts`). */
  const reused = (outcome: Outcome) => outcome.answers.flatMap((a) => a.pushed).filter((p) => field(p, "reused") === true);
  const ADD: Step = { op: "accounts.add", account: "$account" };
  const as = (login: string, account: string | null = null): Step => ({ op: "account.login", account, login, password: "p" });

  for (const step of CREDENTIALS) {
    test(`${step.op}: when no entry could be made for it, the next log-in has a client of its own`, async () => {
      const outcome = await open({}, [ADD, { op: "fault", fault: "registry" }, { ...step, account: null }, { op: "fault", fault: "none" }, as("dave"), { op: "snapshot" }], { fault: "none" });
      const [, , first, second, now] = outcome.answers;
      // The server has the account it registered: the person is told so, not only that storage failed.
      expect(code(first)).toBe(step.op === "account.register" ? "notKept" : "storage");
      expect(second?.ok).toBe(true);
      expect(reused(outcome)).toEqual([]);
      expect(field(now, "result", "loggedIn")).toBe(true);
    }, 60_000);
  }

  test("when its entry was made and not its state, a log-in under another name is refused, and the account is shown", async () => {
    const outcome = await open({}, [ADD, { op: "fault", fault: "state" }, as("carol"), { op: "fault", fault: "none" }, as("dave")], { fault: "none" });
    const [, , first, second] = outcome.answers;
    expect([code(first), code(second)]).toEqual(["storage", "invalid"]);
    expect(reused(outcome)).toEqual([]);
    expect(field(shown(second), "loggedIn")).toBe(true);
  }, 60_000);

  test("with no room for one more account, the server is not asked and the others still open", async () => {
    const outcome = await open({}, [ADD, as("carol"), { op: "accounts.switch", account: "$account" }], { fault: "none", other: "empty", more: 14 });
    const [, , login, back] = outcome.answers;
    expect(vaultOf(back, "accounts")).toHaveLength(16);
    expect([code(login), vaultOf(back, "account")]).toEqual(["tooManyAccounts", outcome.account]);
  }, 60_000);

  test("after its session ended, an account takes its own person back and nobody else", async () => {
    const outcome = await open({}, [{ op: "fault", fault: "session" }, as("dave", "$account"), { op: "account.register", account: "$account", login: "dave", password: "p", displayName: "Dave", invite: null }, as(" Alice ", "$account")], { fault: "none" });
    expect(outcome.answers.slice(1).map((a) => (a.ok ? "ok" : code(a)))).toEqual(["otherLogin", "otherLogin", "ok"]);
  }, 60_000);
});

test("a log-out once the configuration is refused: the account is gone and so is its screen; the next log-in says why it cannot", async () => {
  const outcome = await open({}, [{ op: "fault", fault: "config" }, { op: "account.logout", account: "$account" }, { op: "account.login", account: null, login: "carol", password: "p" }], { fault: "none" });
  const [, out, next] = outcome.answers;
  expect([out?.ok, field(out, "result", "loggedIn"), vaultOf(out, "account")]).toEqual([true, false, null]);
  expect(outcome.after["keys"]).toEqual([]);
  expect(code(next)).toMatch(/^config/);
}, 60_000);

test("the operator key given on one account is gone after a switch, and stays when the switch fails", async () => {
  const signed: string[] = [];
  await page.context().route("http://127.0.0.1:8092/**", (route) => {
    signed.push(new URL(route.request().url()).pathname);
    const open = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    return route.fulfill({ status: 200, contentType: "application/json", headers: open, body: '{"badges":[]}' });
  });
  const badges = (account: string): Step => ({ op: "admin.accountBadges", account, login: "someone" });
  const outcome = await open({}, [
    { op: "admin.connect", account: "$account", url: "http://127.0.0.1:8092", key: Buffer.alloc(32, 7).toString("base64") },
    { op: "fault", fault: "registry" },
    { op: "accounts.switch", account: "$other" },
    { op: "fault", fault: "none" },
    badges("$account"),
    { op: "accounts.switch", account: "$other" },
    badges("$other")
  ], { other: "empty", fault: "none" });
  // Connected, refused switch, still connected, switched, no key.
  expect(outcome.answers.slice(1).map((a) => (a.ok ? "ok" : code(a)))).toEqual(["ok", "storage", "ok", "ok", "unauthorized"]);
  expect(signed).not.toEqual([]);
}, 60_000);

describe("a switch that fails halfway", () => {
  const feedRuns: Step = { op: "feed.reconnect", reason: "online" };
  const failing: { name: string; other: "empty" | "refused"; before: Step[]; ask: Step }[] = [
    { name: "the configuration refused for the other account", other: "refused", before: [], ask: { op: "accounts.switch", account: "$other" } },
    { name: "the list of accounts not written", other: "empty", before: [{ op: "fault", fault: "registry" }], ask: { op: "accounts.switch", account: "$other" } },
    { name: "the list of accounts not written, for a new account", other: "empty", before: [{ op: "fault", fault: "registry" }], ask: { op: "accounts.add", account: "$account" } },
    { name: "the account shown not saved", other: "empty", before: [{ op: "fault", fault: "full" }, { op: "emoji.prefs", account: "$account", use: null, tone: 2, clear: false }], ask: { op: "accounts.switch", account: "$other" } }
  ];
  for (const { name, other, before, ask } of failing) {
    for (const passphrase of [null, PASS]) {
      test(`${name} (${passphrase ? "passphrase" : "device key"}): the account shown stays open, and can be logged out`, async () => {
        const steps: Step[] = [
          ...(passphrase ? [{ op: "vault.unlockPassphrase", account: "$account", passphrase }] : []),
          ...before, ask, { op: "snapshot" }, feedRuns, { op: "fault", fault: "none" }
        ];
        const more = { other, fault: "none", ...(passphrase ? { passphrase } : {}) } as const;
        const outcome = await open({}, steps, more);
        const [failed, now, feed] = outcome.answers.slice(-3);
        expect(failed?.ok).toBe(false);
        expect([field(now, "result", "login"), vaultOf(now, "account"), vaultOf(now, "locked"), vaultOf(now, "unreadable")]).toEqual(["alice", outcome.account, false, null]);
        expect(vaultOf(now, "accounts")).toHaveLength(2);
        expect(field(feed, "result")).toBe(true);
        expect(outcome.after["keys"]).toEqual([outcome.account, outcome.other].sort());

        const left = await open({}, [...steps, { op: "account.logout", account: "$account" }], more);
        expect(left.answers.at(-1)?.ok).toBe(true);
        expect(left.after["keys"]).toEqual([left.other]);
      }, 60_000);
    }
  }

  test("a reload opens the account shown, not the one that was refused", async () => {
    const outcome = await open({}, [{ op: "accounts.switch", account: "$other" }], { other: "refused", runs: 2 });
    expect([field(outcome.answers[0], "result", "login"), vaultOf(outcome.answers[0], "account")]).toEqual(["alice", outcome.account]);
  }, 60_000);

  test("from an account that cannot be read: it is still shown as such, and nothing of it is gone", async () => {
    const outcome = await open({ state: "flip" }, [{ op: "accounts.switch", account: "$other" }, { op: "snapshot" }], { other: "refused" });
    expect(outcome.answers[1]?.ok).toBe(false);
    expect([vaultOf(outcome.answers[2], "account"), vaultOf(outcome.answers[2], "unreadable")]).toEqual([outcome.account, "damaged"]);
    expect(outcome.after).toEqual(outcome.before);
  }, 60_000);
});

const OTHER = "0123456789abcdef0123456789abcdef";

describe("a request names the account shown when the person pressed", () => {
  /** What the account holds of the four. */
  const held: Step[] = [{ op: "profile.get", account: "$account" }, { op: "profile.avatar", account: "$account" }, { op: "settings.get", account: "$account" }, { op: "snapshot" }];
  const named: Step[] = [
    { op: "profile.set", profile: { ...EXAMPLES["profile.set"].profile, bio: "of the other account" } },
    { op: "profile.setAvatar", image: new Uint8Array(Buffer.from("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=", "base64")) },
    { op: "settings.set", settings: { ...EXAMPLES["settings.set"].settings, typing: false } },
    { op: "groups.create", name: "of the other account", kind: "classic" }
  ];
  for (const step of named) {
    test(`${step.op}, asked on another account, changes nothing of this one`, async () => {
      const outcome = await open({}, [...held, { ...step, account: OTHER }, ...held]);
      expect(outcome.answers.slice(1, 5).map((a) => a.ok)).toEqual([true, true, true, true]);
      const refused = outcome.answers[5];
      expect([code(refused), field(shown(refused), "vault", "account")]).toEqual(["invalid", outcome.account]);
      expect(outcome.answers.slice(6).map((a) => a.result)).toEqual(outcome.answers.slice(1, 5).map((a) => a.result));
    }, 60_000);
  }

  test("every request there is, but the few that say why not, is refused for another account, with the present state", async () => {
    const asked: Step[] = Object.entries(EXAMPLES).flatMap(([op, args]) => (Object.hasOwn(ANY_ACCOUNT, op) ? [] : [{ op, ...args, onScreen: null, account: OTHER }]));
    expect(asked.length).toBe(Object.keys(EXAMPLES).length - Object.keys(ANY_ACCOUNT).length);
    const outcome = await open({}, [...held, ...asked, ...held]);
    const answers = outcome.answers.slice(5, -4);
    expect(answers).toHaveLength(asked.length);
    // The snapshot pushed before the refusal tells it from one of the core.
    const wrong = answers.flatMap((answer, i) => (code(answer) === "invalid" && field(answer.pushed.at(-1), "vault", "account") === outcome.account ? [] : [asked[i]?.op]));
    expect(wrong).toEqual([]);
    expect(outcome.answers.slice(-4).map((a) => a.result)).toEqual(outcome.answers.slice(1, 5).map((a) => a.result));
  }, 120_000);

  test("everything that puts something in a chat is refused when another chat was on screen, or none, and nothing of it is kept", async () => {
    // The account's real chat: named rightly, a text gets as far as the network, which nobody answers, and a file is kept.
    const chat = { account: "$account", contact: CONVERSATION };
    const text: Step = { ...chat, op: "conversations.send", content: { type: "text", body: "meant for another" }, silent: false };
    const sends: Step[] = [text, { ...text, silent: true }, { ...EXAMPLES["attachments.send"], ...chat, op: "attachments.send" }];
    const wrong = [...sends, { ...EXAMPLES["polls.create"], op: "polls.create", account: "$account" }].flatMap((send) => ["another_chat", null].map((onScreen) => ({ ...send, onScreen })));
    const outcome = await open({}, [messages, ...wrong, messages, ...sends.map((send) => ({ ...send, onScreen: CONVERSATION })), messages], { account: WITH_SIDE });
    const [before, ...rest] = outcome.answers.slice(1);
    expect(rest.slice(0, wrong.length).map(code)).toEqual(wrong.map(() => "invalid"));
    const [between, ...named] = rest.slice(wrong.length);
    const after = named.pop();
    expect(between?.result).toEqual(before?.result);
    expect(named.map((a) => (a.ok ? "ok" : code(a)))).toEqual(["ok", "ok", "ok"]);
    const count = (answer: Outcome["answers"][number] | undefined) => (Array.isArray(answer?.result) ? answer.result.length : null);
    expect([count(before), count(after)]).toEqual([22, 25]);
  }, 60_000);

  test("the account a retried first save makes is told to the page at once", async () => {
    const login: Step = { op: "account.login", account: null, login: "carol", password: "p" };
    const outcome = await open({}, [{ op: "accounts.add", account: "$account" }, { op: "fault", fault: "state" }, login, { op: "fault", fault: "none" }, { op: "diagnostics" }, { op: "saved" }, { op: "wait", ms: 1000 }, { op: "diagnostics" }], { fault: "none" });
    const created = outcome.after["keys"]?.find((id) => id !== outcome.account);
    expect(created).toBeDefined();
    const seen = outcome.answers.slice(3).flatMap((a) => a.pushed);
    expect(field(seen.at(-1), "vault", "account")).toBe(created);
  }, 60_000);
});

describe("the configuration refused for the current account", () => {
  // The other account was made on this configuration, the current one on another.
  const more = { config: JSON.stringify({ ...JSON.parse(CONFIG), feedId: 77 }), other: "refused" } as const;
  const ofAccount = (stored: Outcome["before"], id: string | null) => [...(stored["state"] ?? []), ...(stored["pages"] ?? [])].filter((record) => record.includes(id ?? "?"));

  test("it stays closed and told; nothing opens, erases or goes round it; another account opens", async () => {
    const outcome = await open({}, [
      { op: "account.logout", account: "$account" },
      { op: "accounts.add", account: "$account" },
      { op: "vault.unlockPassphrase", account: "$account", passphrase: PASS },
      { op: "account.login", account: "$account", login: "alice", password: "p" },
      messages,
      { op: "snapshot" },
      { op: "accounts.switch", account: "$other" },
      { op: "accounts.switch", account: "$account" },
      { op: "snapshot" }
    ], more);
    const [init, ...rest] = outcome.answers;
    expect(init?.ok).toBe(true);
    const told = vaultOf(init, "refused");
    expect(typeof told === "string" && told.startsWith("config")).toBe(true);
    expect([vaultOf(init, "account"), vaultOf(init, "locked"), vaultOf(init, "unreadable"), field(init, "result", "loggedIn"), field(init, "result", "vault", "accounts", "length")]).toEqual([outcome.account, false, null, false, 2]);
    expect(rest.slice(0, 5).map((a) => a.ok)).toEqual([false, false, false, false, false]);
    expect([vaultOf(rest[5], "refused"), vaultOf(rest[5], "account")]).toEqual([told, outcome.account]);
    expect([rest[6]?.ok, vaultOf(rest[6], "account"), vaultOf(rest[6], "refused")]).toEqual([true, outcome.other, null]);
    // Back to it from the other: refused still, and the other stays open.
    expect(code(rest[7])).toBe(told);
    expect([vaultOf(rest[8], "account"), vaultOf(rest[8], "refused"), vaultOf(rest[8], "locked")]).toEqual([outcome.other, null, false]);
    expect(outcome.after["keys"]).toEqual(outcome.before["keys"] ?? []);
    expect(ofAccount(outcome.after, outcome.account)).toEqual(ofAccount(outcome.before, outcome.account));
  }, 60_000);

  test("behind a passphrase, it is told once unlocked, and stays closed", async () => {
    const unlock: Step = { op: "vault.unlockPassphrase", account: "$account", passphrase: PASS };
    const outcome = await open({}, [unlock, unlock, { op: "accounts.switch", account: "$other" }], { ...more, passphrase: PASS });
    const [init, first, second, other] = outcome.answers;
    expect([vaultOf(init, "locked"), vaultOf(init, "refused")]).toEqual([true, null]);
    expect(field(first, "result", "snapshot", "vault", "locked")).toBe(false);
    expect(String(field(first, "result", "snapshot", "vault", "refused"))).toMatch(/^config/);
    expect(second?.ok).toBe(false);
    expect([other?.ok, vaultOf(other, "account")]).toEqual([true, outcome.other]);
    expect(ofAccount(outcome.after, outcome.account)).toEqual(ofAccount(outcome.before, outcome.account));
  }, 60_000);
});

describe("what runs on the account shown", () => {
  const tries = (answer: unknown) => Number(field(answer, "result", "loop", "channelConnectErrors"));

  for (const [name, ask, before] of [
    ["the other account refused", { op: "accounts.switch", account: "$other" }, []],
    ["this one not saved", { op: "accounts.add", account: "$account" }, [{ op: "fault", fault: "full" }, { op: "emoji.prefs", account: "$account", use: null, tone: 2, clear: false }]]
  ] as [string, Step, Step[]][]) {
    test(`an open channel is read again after a switch that failed (${name})`, async () => {
      // Nobody answers here: that the channel is still asked for shows in the failed tries.
      const outcome = await open({}, [{ op: "channel.open", account: "$account", channel: null }, { op: "wait", ms: 300 }, ...before, ask, { op: "diagnostics" }, { op: "wait", ms: 5000 }, { op: "diagnostics" }], { other: "refused", fault: "none" });
      const [failed, at, later] = outcome.answers.slice(-3);
      expect(failed?.ok).toBe(false);
      expect(tries(later)).toBeGreaterThan(tries(at));
    }, 60_000);
  }

  test("a channel that was closed stays closed after a switch that failed", async () => {
    const outcome = await open({}, [{ op: "channel.open", account: "$account", channel: null }, { op: "channel.close", account: "$account" }, { op: "wait", ms: 300 }, { op: "accounts.switch", account: "$other" }, { op: "diagnostics" }, { op: "wait", ms: 3000 }, { op: "diagnostics" }], { other: "refused", fault: "none" });
    const [at, later] = outcome.answers.slice(-2);
    expect(tries(later)).toBe(tries(at));
  }, 60_000);

  for (const [ask, passphrase] of [[{ op: "accounts.switch", account: "$other" }, null], [{ op: "accounts.add", account: "$account" }, null], [{ op: "account.logout", account: "$account" }, null], [{ op: "vault.lock", account: "$account" }, PASS]] as [Step, string | null][]) {
    test(`${ask.op}: a call this device is in ends before its keys go, one that rings is left alone`, async () => {
      const unlock: Step[] = passphrase ? [{ op: "vault.unlockPassphrase", account: "$account", passphrase }] : [];
      const outcome = await open({}, [...unlock, { op: "call" }, ask], { other: "empty", fault: "none", ...(passphrase ? { passphrase } : {}) });
      const closed = outcome.answers.at(-1);
      expect(closed?.ok).toBe(true);
      expect(closed?.pushed.flatMap((p) => field(p, "hungUp") ?? [])).toEqual(["joined"]);
    }, 60_000);
  }
});

describe("what the core moved on to before a call failed is saved", () => {
  const calls: readonly [string, Step[]][] = [
    ["createInvite", [{ op: "invites.create", account: "$account" }]],
    ["connectFeed", []],
    ["waitFeed", []],
    ["syncCall", [{ op: "calls.start", account: "$account", contact: CONVERSATION, media: { audio: true, video: false } }]],
  ];
  for (const [call, steps] of calls) {
    test(call, async () => {
      const outcome = await open({}, [{ op: "fail", call }, ...steps, { op: "wait", ms: 8000 }], { fault: "none" });
      expect(outcome.seen.map((s) => field(s, "savedAfter")).filter(Boolean)).toContain(call);
    }, 60_000);
  }
});
