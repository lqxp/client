#!/usr/bin/env node
/**
 * End-to-end test of linked devices in the web client against the
 * real server (`qxp serve`, real PostgreSQL), two headless browsers, no
 * mock:
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   node scripts/e2e-devices.mjs            (after `bun run build`)
 *
 * Alice creates her account in one browser and logs in from a second one.
 * The first shows a pairing code; the second types it; both show the same
 * short code, the second confirms it and the first picks it. Both then
 * list the two devices, also after a reload. A wrong pick ends a second
 * pairing and adds nobody. The first browser revokes the second, asked
 * first in a bottom sheet.
 *
 * The household's live transport: Alice already talks with Bob (a third
 * user); the linked browser joins that chat by itself, reads Bob and
 * writes to him. A third browser of Alice is linked too: the second lists
 * three devices. Once revoked, the second lists only itself, and what Bob
 * writes next reaches the first browser but not the revoked one, whose copy
 * of the household session the Guichet refuses from then on.
 *
 * QXP_E2E_DIST=<dir> serves another build than dist/.
 * QXP_E2E_SHOTS=<dir> saves <prefix>-<what>-web.png there
 * (QXP_E2E_SHOT_PREFIX, default devbackup).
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
import { saveWords, signIn, signUp } from "./e2e-arrival.mjs";

const BIN = process.env.QXP_BIN;
const PG = process.env.QXP_TEST_POSTGRES_URL;
const DIST = process.env.QXP_E2E_DIST ? `${process.env.QXP_E2E_DIST.replace(/\/+$/, "")}/` : new URL("../dist/", import.meta.url).pathname;
const SHOTS = process.env.QXP_E2E_SHOTS || "";
const SHOT_PREFIX = process.env.QXP_E2E_SHOT_PREFIX || "devbackup";
if (!BIN || !existsSync(BIN)) fail("QXP_BIN must point to the qxp binary");
if (!PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
if (!existsSync(join(DIST, "index.html"))) fail("dist/ missing: run `bun run build` first");


function fail(message) {
  console.error(`e2e-devices: ${message}`);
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
const DB = `e2edevs_${tag}`;
const ROLE_PREFIX = `e2edevs${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-devices-"));
const PORT = 24400 + Math.floor(Math.random() * 300);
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

/**
 * The client configuration with the history transfer, the profiles and
 * the adds of a linked device to each chat within 2 s (production: up to
 * 10 min, 30 min and 6 hours), edited as text: a
 * JSON.parse round trip would round its u64 fields past 2^53.
 */
function shortDelays(json) {
  if (!json.trimStart().startsWith("{") || /"(historyDelayMs|profileDelayMs|householdAddDelayMs)"/.test(json)) throw new Error("unexpected client configuration");
  return json.replace("{", '{"historyDelayMs":[0,2000],"profileDelayMs":[0,2000],"householdAddDelayMs":[0,2000],');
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
  const clientJson = shortDelays(await run(["client-config", "--config", join(work, "planes.toml"), "--ws-base", `ws://127.0.0.1:${PORT}`, "--vitrine-base", `http://127.0.0.1:${VITRINE_PORT}`, "--invite-base", `${APP_URL}#/join?invite=`]));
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


async function loginAs(page, login, password) {
  await signIn(page, login, password);
  await page.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
}

async function openDevices(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-settings-section="devices"]').click();
  await page.locator("[data-devices]").waitFor({ timeout: 30000 });
}

/** Phone and desktop, light and dark. */
async function shots(page, name) {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  const viewport = page.viewportSize();
  for (const [size, w, h] of [["desktop", 1440, 900], ["phone", 390, 844]]) {
    for (const scheme of ["light", "dark"]) {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(250);
      await auditState(page, name, a11y);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `${SHOT_PREFIX}-${name}-${size}-${scheme}-web.png`), animations: "disabled" });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (viewport) await page.setViewportSize(viewport);
}

function conversation(page, name) {
  return page.getByRole("option", { name: new RegExp(name) });
}

/** A new invitation link from the invitation dialog, closed after. */
async function newInvite(page) {
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("menuitem", { name: "Add someone" }).click();
  await page.locator("[data-add-show]").click();
  const input = page.locator("input[data-invite-link]");
  const link = await waitFor(async () => (await input.count()) && input.inputValue(), "invitation link", 60000);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  return link;
}

/** Leaves Settings for the chats. */
async function toChats(page) {
  await page.getByRole("button", { name: /^Chats( \d+ new| New)?$/ }).click();
}

/** Opens a chat, leaving Settings first when the page is there. */
async function openChat(page, name) {
  if (!(await conversation(page, name).count())) await toChats(page);
  await conversation(page, name).first().click();
}

async function write(page, name, text) {
  await openChat(page, name);
  await page.locator('textarea[name="message"]').fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

async function reads(page, name, text, timeout = 120000) {
  await openChat(page, name);
  return page.locator(".feed article.msg", { hasText: text }).first().waitFor({ timeout }).then(() => true, () => false);
}

/** Runs a pairing from `first` to `second`; `wrong` picks a code that is not the second's. */
async function pairing(first, second, wrong = false, shoot = false) {
  await first.locator("[data-devices-link]").click();
  const code = await waitFor(async () => (await first.locator("[data-pairing-code]").count()) && first.locator("[data-pairing-code]").innerText(), "a pairing code", 60000);
  if (shoot) await shots(first, "pairing-offer-waiting");
  await second.locator("[data-devices-join]").click();
  if (shoot) await shots(second, "pairing-join-type");
  await second.locator('input[name="pairing-code"]').fill(code);
  await second.locator("[data-pairing-join]").click();
  const short = await waitFor(async () => (await second.locator("[data-pairing-short]").count()) && second.locator("[data-pairing-short]").innerText(), "a short code on the new device", 120000);
  if (shoot) await shots(second, "pairing-join-compare");
  await first.locator("[data-pairing-pick]").first().waitFor({ timeout: 120000 });
  const picks = await first.locator("[data-pairing-pick]").allInnerTexts();
  if (shoot) await shots(first, "pairing-offer-codes");
  await second.locator("[data-pairing-same]").click();
  const choice = wrong ? picks.find((p) => p.trim() !== short.trim()) : short.trim();
  await first.locator(`[data-pairing-pick="${choice}"]`).click();
  return { code, short, picks };
}

const problems = [];
const foreign = [];
try {
  const clientConfig = await startLocal();
  const allowedHosts = hostsOf([APP_URL, clientConfig.guichetUrl, clientConfig.posteRpcUrl, clientConfig.posteFeedUrl, clientConfig.vitrineUrl]);
  const chrome = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  browsers.push(chrome);
  const suffix = tag.slice(0, 6);
  const login = `alice${suffix}`;
  const password = "alice devices password 1";
  const first = await openProfile(chrome, "first", problems, allowedHosts, foreign);
  const second = await openProfile(chrome, "second", problems, allowedHosts, foreign);
  await register(first, login, password, "Alice");
  // Alice talks with Bob before she links a device.
  const bob = await openProfile(chrome, "bob", problems, allowedHosts, foreign);
  await register(bob, `bob${suffix}`, "bob devices password 1", "Bob");
  const invite = await newInvite(first);
  await bob.goto(invite);
  await bob.getByRole("dialog").getByRole("button", { name: "Accept" }).click({ timeout: 60000 });
  await conversation(first, "Bob").waitFor({ timeout: 120000 });
  await conversation(bob, "Alice|\\(no name\\)").first().waitFor({ timeout: 120000 });
  await write(first, "Bob", "hello Bob");
  check("Alice and Bob talk before any pairing", await reads(bob, "Alice", "hello Bob"));
  await loginAs(second, login, password);
  await openDevices(first);
  await openDevices(second);
  check("before any pairing each browser lists only itself", (await first.locator("[data-device-row]").count()) === 1 && (await first.locator('[data-device-row="this"]').count()) === 1);
  await shots(first, "devices-only-this");

  const { short, picks } = await pairing(first, second, false, true);
  check("the first browser offers three codes, one of them the new device's", picks.length === 3 && picks.filter((p) => p.trim() === short.trim()).length === 1, picks.join(","));
  await first.locator("[data-pairing-linked]").waitFor({ timeout: 120000 });
  await second.locator("[data-pairing-joined]").waitFor({ timeout: 120000 });
  await shots(first, "pairing-offer-linked");
  await shots(second, "pairing-join-joined");
  check("the pairing ends on both sides", true);
  await first.keyboard.press("Escape");
  await second.keyboard.press("Escape");
  await waitFor(async () => (await first.locator("[data-device-row]").count()) === 2, "two devices on the first browser", 30000);
  await waitFor(async () => (await second.locator("[data-device-row]").count()) === 2, "two devices on the second browser", 30000);
  const otherId = await first.locator('[data-device-row]:not([data-device-row="this"])').getAttribute("data-device-row");
  check("both browsers list the two devices", (await first.locator('[data-device-row="this"]').count()) === 1 && (await second.locator('[data-device-row="this"]').count()) === 1);
  await shots(first, "devices-linked");
  check("the devices page no longer says a linked device gets no chats", !/does not get your chats/.test(await first.locator("[data-devices]").innerText()));

  // The linked browser joins Alice's chat with Bob by itself.
  await toChats(second);
  await conversation(second, "Bob|\\(no name\\)").first().waitFor({ timeout: 180000 });
  check("the linked browser joins the chat with Bob", true);
  // The history transfer (or Bob's profile, sent again) names him.
  check("the linked browser names Bob", await conversation(second, "Bob").first().waitFor({ timeout: 120000 }).then(() => true, () => false));
  // What Alice and Bob wrote before the link shows there, marked as copied.
  check("the linked browser shows the messages from before the link", await reads(second, "Bob|\\(no name\\)", "hello Bob"));
  const line = second.locator(".feed .feed__line", { hasText: "copied from" });
  check("one line says they were copied from the first browser", await line.first().waitFor({ timeout: 60000 }).then(async () => (await line.count()) === 1, () => false));
  check("the first browser marks nothing as copied", (await reads(first, "Bob", "hello Bob")) && (await first.locator(".feed .feed__line", { hasText: "copied from" }).count()) === 0);
  await shots(second, "linked-chat-imported");
  await write(bob, "Alice", "hello both devices");
  check("Bob reaches the linked browser", await reads(second, "Bob|\\(no name\\)", "hello both devices"));
  check("Bob reaches the first browser", await reads(first, "Bob", "hello both devices"));
  await shots(second, "linked-chat");
  await write(second, "Bob|\\(no name\\)", "from the linked browser");
  check("Bob reads the linked browser", await reads(bob, "Alice", "from the linked browser"));
  await openDevices(second);

  // A reload keeps the list: the core saved it in the vault.
  await first.reload();
  await first.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
  await openDevices(first);
  await waitFor(async () => (await first.locator("[data-device-row]").count()) === 2, "two devices after a reload", 30000);
  check("after a reload the first browser still lists both devices", true);

  // A wrong pick ends the pairing and adds nobody.
  const third = await openProfile(chrome, "third", problems, allowedHosts, foreign);
  await loginAs(third, login, password);
  await openDevices(third);
  await pairing(first, third, true);
  await first.locator("[data-pairing-error]").waitFor({ timeout: 60000 });
  await shots(first, "pairing-offer-wrong-pick");
  check("a wrong pick is refused and says so", /not the code/.test(await first.locator("[data-pairing-error]").innerText()));
  await first.keyboard.press("Escape");
  await third.keyboard.press("Escape");
  check("after a wrong pick the first browser still lists two devices", (await first.locator("[data-device-row]").count()) === 2);

  // A third device, linked for real: its add reaches the second browser
  // through a devicesChanged event (no poll).
  await pairing(first, third);
  await first.locator("[data-pairing-linked]").waitFor({ timeout: 120000 });
  await third.locator("[data-pairing-joined]").waitFor({ timeout: 120000 });
  await first.keyboard.press("Escape");
  await third.keyboard.press("Escape");
  await waitFor(async () => (await second.locator("[data-device-row]").count()) === 3, "three devices on the second browser", 120000);
  check("the second browser lists the third device", true);
  await shots(second, "devices-three");

  // Revoking is asked first; cancelling keeps the device.
  await first.locator(`[data-device-row="${otherId}"] button`).first().click();
  const ask = first.locator("[data-devices-ask]");
  await ask.getByText("Revoke").first().waitFor({ timeout: 10000 });
  await shots(first, "revoke-ask");
  await ask.getByRole("button", { name: "Cancel" }).click();
  check("cancelling keeps the device", (await first.locator("[data-device-row]").count()) === 3);
  await first.locator(`[data-device-row="${otherId}"] button`).first().click();
  await ask.locator("[data-devices-ask-yes]").click();
  await waitFor(async () => (await first.locator("[data-device-row]").count()) === 2, "the revoked device leaves the list", 30000);
  check("the revoked device leaves the list", (await first.locator(`[data-device-row="${otherId}"]`).count()) === 0);
  await shots(first, "devices-after-revoke");
  await waitFor(async () => (await third.locator("[data-device-row]").count()) === 2, "the third browser drops the revoked device", 120000);
  check("the third browser drops the revoked device", true);
  // It reads its revocation and lists only itself; the device of the
  // account rotated the household session, so the Guichet refuses its copy
  // at its next use and it may already show the sign-in screen
  // (household_transport.rs proves the refusal).
  // Logged out, the settings page (and its devices section) is gone.
  const out = async () => (await second.locator("[data-devices]").count()) === 0;
  await waitFor(async () => (await out()) || (await second.locator("[data-device-row]").count()) === 1, "the revoked browser is out", 120000);
  check("the revoked browser lists only itself or is logged out", (await out()) || (await second.locator('[data-device-row="this"]').count()) === 1);
  await shots(second, "devices-revoked");

  // What Bob writes now reaches the first browser, not the revoked one.
  await write(bob, "Alice", "after the revocation");
  check("Bob still reaches the first browser", await reads(first, "Bob", "after the revocation"));
  check("the revoked browser never reads Bob again", (await out()) || !(await reads(second, "Bob|\\(no name\\)", "after the revocation", 15000)));

  check(`axe finds nothing, any impact, in ${a11y.audits} audited states`, a11y.audits > 0 && a11y.violations.length === 0, summarize(a11y.violations).slice(0, 8).join(" | "));
  check("no control under 24 x 24 px (WCAG 2.5.8)", a11y.smallTargets.length === 0, [...new Set(a11y.smallTargets.map((t) => `${t.screen} ${t.control} "${t.name}" ${t.size}`))].slice(0, 8).join(" | "));
  check("no page asked any host but the server under test", foreign.length === 0, describeForeign(foreign));
  check("no page error or console error", problems.length === 0, problems.slice(0, 5).join(" | "));
} catch (error) {
  check("scenario ran to the end", false, error instanceof Error ? (error.stack ?? error.message) : String(error));
  if (problems.length) console.log(`page problems:\n${problems.slice(0, 20).join("\n")}`);
} finally {
  await cleanup();
}
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
