#!/usr/bin/env node
/**
 * End-to-end test of the OPSEC rows in the web client against the
 * real server (`qxp serve`, real PostgreSQL), two headless browsers, no mock:
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   node scripts/e2e-opsec.mjs            (after `bun run build`)
 *
 * Bob chooses what notifications of his chat with Alice show. While
 * his page is hidden, "Name and message" shows her name and her text,
 * "Name only" her name, and under the Maximum profile the same chat shows
 * "New message" only (the core decides, not the page). The privacy
 * page says a browser cannot block screenshots.
 *
 * QXP_E2E_DIST=<dir> serves another build than dist/.
 * QXP_E2E_SHOTS=<dir> saves opsec-<what>-<desktop|phone>-<light|dark>-web.png there.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize, extname } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { auditState, summarize } from "./a11y.mjs";
import { describeForeign, guardForeignRequests, hostsOf } from "./foreign-requests.mjs";
import { saveWords, signUp } from "./e2e-arrival.mjs";

const BIN = process.env.QXP_BIN;
const PG = process.env.QXP_TEST_POSTGRES_URL;
const DIST = process.env.QXP_E2E_DIST ? `${process.env.QXP_E2E_DIST.replace(/\/+$/, "")}/` : new URL("../dist/", import.meta.url).pathname;
const SHOTS = process.env.QXP_E2E_SHOTS || "";
if (!BIN || !existsSync(BIN)) fail("QXP_BIN must point to the qxp binary");
if (!PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
if (!existsSync(join(DIST, "index.html"))) fail("dist/ missing: run `bun run build` first");


function fail(message) {
  console.error(`e2e-opsec: ${message}`);
  process.exit(1);
}

/** Accessibility of every state shot (scripts/a11y.mjs). */
const a11y = { violations: [], smallTargets: [], audits: 0, requests: [] };
const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const tag = randomBytes(4).toString("hex");
const DB = `e2eopsec_${tag}`;
const ROLE_PREFIX = `e2eopsec${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-opsec-"));
const PORT = 24600 + Math.floor(Math.random() * 300);
const VITRINE_PORT = PORT + 400;
const WEB_PORT = PORT + 800;
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const APP_URL = `${WEB_ORIGIN}/`;

let planes = null;
let planesLog = "";
let web = null;
const browsers = [];

async function cleanup() {
  for (const b of browsers) await b.close().catch(() => {});
  web?.close();
  planes?.kill("SIGTERM");
  if (process.env.QXP_E2E_KEEP === "1") {
    writeFileSync(join(work, "planes.log"), planesLog);
    console.log(`kept database ${DB}; planes log in ${join(work, "planes.log")}`);
    return;
  }
  await psql(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`).catch(() => {});
  for (const plane of PLANES) await psql(`DROP ROLE IF EXISTS ${ROLE_PREFIX}_${plane}`).catch(() => {});
  rmSync(work, { recursive: true, force: true });
}

function psql(sql) {
  return new Promise((resolve, reject) => {
    const p = spawn("psql", [PG, "-qc", sql], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(err))));
  });
}

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(BIN, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("exit", (code) => (code === 0 ? resolve(out) : reject(new Error(err || out))));
  });
}

async function waitFor(fn, what, timeout = 60000) {
  const end = Date.now() + timeout;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    if (Date.now() > end) throw new Error(`timeout: ${what}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".bin": "application/octet-stream" };


function csp() {
  return [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
    "require-trusted-types-for 'script'",
    "trusted-types vue qxp2-worker qxchat-html",
    `connect-src 'self' ws://127.0.0.1:${PORT} http://127.0.0.1:${VITRINE_PORT}`
  ].join("; ");
}

let runtimeDocument = "";

function serveDist() {
  return createServer((req, res) => {
    const path = decodeURIComponent((req.url || "/").split("?")[0]);
    if (path === "/runtime-config.json") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(runtimeDocument);
      return;
    }
    if (path === "/.well-known/qxchat-web.json") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ version: "development", manifestSha256: null, archiveSha256: null, source: "development" }));
      return;
    }
    const file = normalize(join(DIST, path === "/" ? "index.html" : path));
    if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream", "content-security-policy": csp(), "x-content-type-options": "nosniff", "cross-origin-opener-policy": "same-origin" });
    res.end(readFileSync(file));
  }).listen(WEB_PORT, "127.0.0.1");
}

async function startLocal() {
  const passwordDir = join(work, "pg");
  await run(["db-init", "--admin-url", PG, "--database", DB, "--password-dir", passwordDir, "--role-prefix", ROLE_PREFIX]);
  const roleUrl = (plane) => {
    const url = new URL(PG);
    url.username = `${ROLE_PREFIX}_${plane}`;
    url.password = readFileSync(join(passwordDir, `pg_${plane}`), "utf8").trim();
    url.pathname = `/${DB}`;
    return url.toString();
  };
  const keyDir = join(work, "keys");
  await run(["keygen", "--key-dir", keyDir]);
  writeFileSync(
    join(work, "planes.toml"),
    [
      `key_dir = "${keyDir}"`,
      ...PLANES.map((plane) => `${plane}_db = "${roleUrl(plane)}"`),
      `vitrine_url = "http://127.0.0.1:${VITRINE_PORT}"`,
      `issuer = "guichet.e2e.test"`,
      `origin = "poste.e2e.test"`,
      `allowed_origins = ["${WEB_ORIGIN}"]`,
      // QXP_E2E_DEFAULT_TIMING=1: the server's own checkpoint cadence, as a deployment runs it.
      ...(process.env.QXP_E2E_DEFAULT_TIMING === "1" ? [] : [`checkpoint_interval_ms = 200`, `checkpoint_heartbeat_ms = 1000`])
    ].join("\n")
  );
  planes = spawn(BIN, ["serve", "--config", join(work, "planes.toml"), "--listen", `127.0.0.1:${PORT}`, "--vitrine-listen", `127.0.0.1:${VITRINE_PORT}`], {
    stdio: ["ignore", "pipe", "pipe"],
    cwd: work,
    env: { ...process.env, RUST_LOG: "info" }
  });
  const append = (d) => (planesLog += d);
  planes.stdout.on("data", append);
  planes.stderr.on("data", append);
  await waitFor(() => planesLog.includes("planes listening"), "planes start", 300000);
  const clientJson = await run(["client-config", "--config", join(work, "planes.toml"), "--ws-base", `ws://127.0.0.1:${PORT}`, "--vitrine-base", `http://127.0.0.1:${VITRINE_PORT}`, "--invite-base", `${APP_URL}#/join?invite=`]);
  const clientConfig = JSON.parse(clientJson);
  writeFileSync(join(work, "client-config.json"), clientJson);
  const signedPath = join(work, "signed-1.bin");
  const signed = await run(["sign-config", "--config", join(work, "planes.toml"), "--client-config", join(work, "client-config.json"), "--seq", "1", "--out", signedPath]);
  if (!/signed configuration 1 logged/.test(signed)) throw new Error(signed);
  const base = clientConfig.vitrineUrl.replace(/\/+$/, "");
  const logged = (await (await fetch(`${base}/head`)).json()).tree_size;
  await waitFor(async () => (await (await fetch(`${base}/head?cosigned=${clientConfig.witnessThreshold}`)).json()).tree_size >= logged, "a cosigned log head", 30000);
  const { inviteBase: _unused, ...qxp2 } = clientConfig;
  runtimeDocument = JSON.stringify({ schema: 1, qxp2: { enabled: true, ...qxp2, signedConfig: readFileSync(signedPath).toString("base64") } });
  web = serveDist();
  return clientConfig;
}

async function openProfile(browser, name, problems, allowedHosts, foreign) {
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 } });
  await guardForeignRequests(context, allowedHosts, name, foreign);
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) problems.push(`${name} console: ${m.text()}`);
  });
  await page.goto(`${APP_URL}#/`);
  return page;
}

async function register(page, login, password, name) {
  await signUp(page, login, password, name);
  await saveWords(page);
  await page.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
}

/**
 * A one-time contact link: "New chat", then "Add someone" and "Show my
 * code"; the build before that redesign opened the invitation
 * sheet straight from "New chat" (kept to measure main).
 */
async function contactLink(page) {
  await page.getByRole("button", { name: "New chat" }).first().click();
  const add = page.getByRole("menuitem", { name: "Add someone" });
  if (await add.isVisible({ timeout: 2000 }).catch(() => false)) {
    await add.click();
    await page.locator("[data-add-show]").click();
  } else {
    await page.getByRole("button", { name: "New invitation link" }).click();
  }
  const input = page.locator("input[data-invite-link]");
  const link = await waitFor(async () => (await input.count()) && input.inputValue(), "invitation link");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  return link;
}

/** Connects Alice with `other` (shown to her as `name`) and exchanges one message each way. */
async function connectContacts(alice, other, name) {
  const link = await contactLink(alice);
  await other.goto(link);
  await other.getByRole("dialog").getByRole("button", { name: "Accept" }).click();
  await alice.getByRole("option", { name: new RegExp(name) }).click({ timeout: 120000 });
  await other.getByRole("option", { name: /Alice|\(no name\)/ }).first().click({ timeout: 120000 });
  await alice.locator(".conversation-header", { hasText: name }).waitFor({ timeout: 30000 });
  await other.locator(".conversation-header:not([data-group-header])").waitFor({ timeout: 30000 });
  await say(other, `hello from ${name}`);
  await say(alice, `hello ${name}`);
  await alice.locator(".bubble__text", { hasText: `hello from ${name}` }).waitFor({ timeout: 120000 });
  await other.locator(".bubble__text", { hasText: `hello ${name}` }).waitFor({ timeout: 120000 });
}

async function say(page, text) {
  const box = page.locator('textarea[name="message"]');
  await box.fill(text);
  await box.press("Enter");
}

/** A noisy JPEG of `width` x `height`, drawn in the page: noise keeps the re-encoded WebP near 90 kB. */

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `opsec-${name}-web.png`) });
}

/** Every state of a screen: desktop and phone, light and dark. */
async function shots(page, name) {
  const viewport = page.viewportSize();
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [size, dimensions] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      await page.setViewportSize(dimensions);
      await page.waitForTimeout(600);
      await auditState(page, name, a11y);
      await shot(page, `${name}-${size}-${scheme}`);
    }
  }
  await page.emulateMedia({ colorScheme: null });
  if (viewport) await page.setViewportSize(viewport);
}

/** Records the page's notifications and lets the test hide the page, before any script of the app runs. */
function watchNotifications() {
  const Real = window.Notification;
  window.__notifications = [];
  window.Notification = new Proxy(Real, {
    construct(target, args) {
      window.__notifications.push({ title: String(args[0]), body: String(args[1]?.body ?? "") });
      return Reflect.construct(target, args);
    },
    get(target, key) {
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
  window.__events = [];
  window.Worker = new Proxy(window.Worker, {
    construct(target, args) {
      const worker = Reflect.construct(target, args);
      worker.addEventListener("message", (e) => {
        if (e.data?.push === "events") window.__events.push(...e.data.events.map((x) => x.type));
      });
      return worker;
    }
  });
  let hidden = false;
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  window.__setHidden = (value) => {
    hidden = value;
    document.dispatchEvent(new Event("visibilitychange"));
  };
}

/** `subject`: the bubble of the page to open (S/settings). */
async function openSettings(page, section, subject) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator(`[data-settings-section="${section}"]`).click();
  await page.locator(`[data-settings-page="${section}"]`).waitFor({ timeout: 30000 });
  if (subject) await openSubject(page, subject);
}

async function openSubject(page, subject) {
  const waiting = page.locator(`[data-subject="${subject}"]`);
  if (await waiting.count()) await waiting.click();
}

async function leaveSettings(page) {
  await page.getByRole("button", { name: /^Chats( \d+ new| New)?$/ }).click();
  await page.locator("[data-settings-home]").waitFor({ state: "detached", timeout: 30000 });
}

async function conversationSettings(page) {
  const info = page.locator(".chat-info");
  if (!(await info.isVisible())) await page.locator(".conversation-header").getByRole("button", { name: "Chat info" }).click();
  await info.locator("[data-conversation-settings-open]").click();
  await page.locator("[data-conversation-settings]").waitFor({ timeout: 30000 });
}

/** The choice the closed menu button shows. */
const shownDetail = (page, label) => page.locator("[data-notify-detail] .m3-button__label", { hasText: label });

async function setDetail(page, label) {
  await page.locator("[data-notify-detail]").getByRole("button", { name: "Notification content" }).click();
  await page.getByRole("menuitemradio", { name: label }).click();
  await page.getByRole("menuitemradio", { name: label }).waitFor({ state: "detached", timeout: 30000 });
  await shownDetail(page, label).waitFor({ timeout: 30000 });
}

/** Alice writes while Bob's page is hidden; what his page showed. */
async function notifiedFor(alice, bob, text) {
  // A chat on screen is never notified: Bob is back on the list, as after a reload.
  await bob.reload();
  await bob.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
  await bob.evaluate(() => {
    window.__notifications = [];
    window.__setHidden(true);
  });
  await say(alice, text);
  await bob.waitForFunction(() => window.__notifications.length > 0, null, { timeout: 60000 }).catch(() => undefined);
  await bob.waitForTimeout(2000);
  const list = await bob.evaluate(() => window.__notifications);
  if (!list.length) console.log(`events: ${await bob.evaluate(() => window.__events.join(","))}; perm=${await bob.evaluate(() => Notification.permission)}; device=${await bob.evaluate(() => document.querySelector('input[name="deviceNotifications"]')?.checked)}`);
  await bob.evaluate(() => window.__setHidden(false));
  await bob.getByRole("option", { name: /Alice/ }).first().click({ timeout: 120000 });
  return list;
}

const problems = [];
const foreign = [];
try {
  const clientConfig = await startLocal();
  const allowedHosts = hostsOf([APP_URL, clientConfig.guichetUrl, clientConfig.posteRpcUrl, clientConfig.posteFeedUrl, clientConfig.vitrineUrl]);
  // The full browser in its new headless mode: the headless shell answers
  // "denied" to Notification.permission whatever was granted.
  const chrome = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: "chromium" });
  browsers.push(chrome);
  const suffix = tag.slice(0, 6);
  const alice = await openProfile(chrome, "alice", problems, allowedHosts, foreign);
  const bob = await openProfile(chrome, "bob", problems, allowedHosts, foreign);
  await register(alice, `alice${suffix}`, "alice opsec password 1", "Alice");
  await register(bob, `bob${suffix}`, "bob opsec password 1", "Bob");
  await connectContacts(alice, bob, "Bob");

  await bob.context().grantPermissions(["notifications"], { origin: new URL(APP_URL).origin });
  await bob.addInitScript(watchNotifications);
  await bob.reload();
  await bob.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
  await openSettings(bob, "notifications");
  await bob.locator('[data-device-notifications] [data-value="new"]').click();
  await bob.locator('[data-device-notifications] [data-value="new"][aria-checked="true"]').waitFor({ timeout: 30000 });
  await leaveSettings(bob);
  await bob.getByRole("option", { name: /Alice/ }).first().click({ timeout: 120000 });

  await conversationSettings(bob);
  check("a new chat's notifications are hidden by default", (await shownDetail(bob, "Hidden").count()) === 1);
  await shots(bob, "notify-detail");
  await setDetail(bob, "Name and message");
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  {
    const list = await notifiedFor(alice, bob, "the train leaves at nine");
    check("Name and message: the notification shows Alice's name and her text", list.length === 1 && list[0].title === "Alice" && list[0].body === "the train leaves at nine", JSON.stringify(list));
  }
  await conversationSettings(bob);
  check("the choice is kept by the core", (await shownDetail(bob, "Name and message").count()) === 1);
  await setDetail(bob, "Name only");
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  {
    const list = await notifiedFor(alice, bob, "platform four");
    check("Name only: the notification names Alice and never shows the text", list.length === 1 && list[0].body === "Message from Alice" && !JSON.stringify(list).includes("platform four"), JSON.stringify(list));
  }
  await conversationSettings(bob);
  await setDetail(bob, "Name and message");
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // NOT: under Maximum the core shows "New message" only, whatever the chat asks.
  await openSettings(bob, "privacy");
  await bob.locator('[data-profile] [data-value="maximum"]').click();
  await bob.locator("[data-privacy-maximum]").click();
  await bob.locator("[data-privacy-confirm]").waitFor({ state: "hidden", timeout: 30000 });
  await openSettings(bob, "notifications");
  await bob.locator('[data-device-notifications] [data-value="new"]').click();
  await bob.waitForTimeout(1000);
  await openSettings(bob, "privacy", "verify");
  const verifying = await bob.locator("[data-safety-numbers]").count();
  await openSubject(bob, "lock");
  check("the lock and key-verification settings remain", verifying === 1 && (await bob.locator('[data-vault-edit="passphrase"]').count()) === 1);
  // The automatic lock is offered only once something can open the lock again.
  const autoLock = bob.locator("[data-auto-lock]");
  check("no automatic lock without a passphrase", (await autoLock.count()) === 0);
  await bob.locator('[data-vault-edit="passphrase"]').click();
  for (const field of ["vaultPassphrase", "vaultPassphraseConfirm"]) await bob.locator(`input[name="${field}"]`).fill("a long quiet river 4821");
  await bob.locator('[data-vault-sheet] button[type="submit"]').click();
  check("a passphrase brings the automatic lock", await autoLock.waitFor({ timeout: 60000 }).then(() => true, () => false));
  await bob.locator("[data-vault-sheet]").waitFor({ state: "hidden", timeout: 30000 });
  await bob.locator("[data-vault-more]").click();
  const se40 = bob.locator('[data-row="SE40"]');
  check("the privacy page says a browser cannot block screenshots", (await se40.count()) === 1 && (await se40.innerText()).includes("cannot block screenshots"));
  check("v1 has no badges or server admin page", (await bob.locator('[data-settings-section="badges"], [data-settings-section="admin"]').count()) === 0);
  await se40.scrollIntoViewIfNeeded();
  await shots(bob, "screenshots-note");
  // Bob's page reloads below: without this it would stop at the lock.
  await bob.locator('[data-vault-edit="passphrase"]').click();
  await bob.locator('[data-vault-edit="remove"]').click();
  // Removing the only way to unlock asks for it first.
  await bob.locator('input[name="vaultCurrentPassphrase"]').fill("a long quiet river 4821");
  await bob.locator('[data-vault-sheet] button[type="submit"]').click();
  await autoLock.waitFor({ state: "detached", timeout: 60000 });
  await leaveSettings(bob);
  await bob.getByRole("option", { name: /Alice/ }).first().click({ timeout: 30000 });
  await conversationSettings(bob);
  const locked = bob.locator("[data-notify-detail]");
  check("under Maximum the chat's choice is shown locked to hidden", (await locked.getByText("Maximum profile:").count()) === 1 && (await locked.getByRole("button", { name: "Notification content" }).isDisabled()));
  await shots(bob, "notify-detail-maximum");
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  {
    const list = await notifiedFor(alice, bob, "meet under the clock");
    check("Maximum: the notification says \"New message\" only, with no name and no text", list.length === 1 && list[0].title === "QxChat" && list[0].body === "New message", JSON.stringify(list));
  }

  check(`axe finds nothing, any impact, in ${a11y.audits} audited states`, a11y.audits > 0 && a11y.violations.length === 0, summarize(a11y.violations).slice(0, 8).join(" | "));
  check("no control under 24 x 24 px (WCAG 2.5.8)", a11y.smallTargets.length === 0, [...new Set(a11y.smallTargets.map((t) => `${t.screen} ${t.control} "${t.name}" ${t.size}`))].slice(0, 8).join(" | "));
  check("no page asked any host but the server under test", foreign.length === 0, describeForeign(foreign));
  check("no page error or console error", problems.length === 0, problems.slice(0, 5).join(" | "));
} catch (error) {
  check("scenario ran to the end", false, error instanceof Error ? (error.stack ?? error.message) : String(error));
  if (problems.length) console.log(`page problems:\n${problems.slice(0, 20).join("\n")}`);
  for (const context of browsers.flatMap((b) => b.contexts())) {
    for (const page of context.pages()) await shot(page, `fail-${Date.now()}`).catch(() => undefined);
  }
} finally {
  await cleanup();
}
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
