#!/usr/bin/env node
/**
 * End-to-end test of the chat list's flags in the web client against the
 * real server (`qxp serve`, real PostgreSQL), three headless browsers, no
 * mock:
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   node scripts/e2e-chatlist.mjs            (after `bun run build`)
 *
 * Alice has two contacts, Bob and Carol. She pins Bob (he moves to the top),
 * archives Carol (she leaves the list, "Archived · 1" opens her), marks Bob
 * unread and gives him a nickname. After a reload of the page all of it is
 * still there: the core keeps the flags in its state. A message from Carol
 * brings her chat back from the archive; Alice marks it read from the list,
 * clears its history (Carol keeps hers) and deletes the chat, each erasing
 * step confirmed in a bottom sheet. Then Bob changes his contact key twice,
 * against the real worker and core: once while Alice compares his number
 * ("They match" approves nothing and the new number waits to be asked for),
 * once after she verified him (nothing she writes leaves until she says so,
 * and what was refused is still in the field).
 *
 * QXP_E2E_ONLY=invite runs the sign-up with a personal invitation instead (e2e-invite.mjs).
 * QXP_E2E_DIST=<dir> serves another build than dist/.
 * QXP_E2E_SHOTS=<dir> saves chatlist-<what>-web.png there.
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
import { inviteScenario } from "./e2e-invite.mjs";

const BIN = process.env.QXP_BIN;
const PG = process.env.QXP_TEST_POSTGRES_URL;
const DIST = process.env.QXP_E2E_DIST ? `${process.env.QXP_E2E_DIST.replace(/\/+$/, "")}/` : new URL("../dist/", import.meta.url).pathname;
const SHOTS = process.env.QXP_E2E_SHOTS || "";
if (!BIN || !existsSync(BIN)) fail("QXP_BIN must point to the qxp binary");
if (!PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
if (!existsSync(join(DIST, "index.html"))) fail("dist/ missing: run `bun run build` first");


function fail(message) {
  console.error(`e2e-chatlist: ${message}`);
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
const DB = `e2echats_${tag}`;
const ROLE_PREFIX = `e2echats${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-chatlist-"));
const PORT = 23400 + Math.floor(Math.random() * 300);
const VITRINE_PORT = PORT + 400;
const WEB_PORT = PORT + 800;
const ADMIN_PORT = PORT + 1200;
const ADMIN_URL = `http://127.0.0.1:${ADMIN_PORT}`;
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
    // As qxp-web serves it: the client under /app/, and the invitation page of that client.
    const path = decodeURIComponent((req.url || "/").split("?")[0]).replace(/^\/app(?=\/)/, "").replace(/^\/signup$/, "/");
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
  const adminKey = (await run(["admin", "keygen", "--key-file", join(work, "admin.key")])).trim();
  writeFileSync(
    join(work, "planes.toml"),
    [
      `key_dir = "${keyDir}"`,
      ...PLANES.map((plane) => `${plane}_db = "${roleUrl(plane)}"`),
      `vitrine_url = "http://127.0.0.1:${VITRINE_PORT}"`,
      `issuer = "guichet.e2e.test"`,
      `origin = "poste.e2e.test"`,
      `admin_keys = ["${adminKey}"]`,
      `allowed_origins = ["${WEB_ORIGIN}"]`,
      // QXP_E2E_DEFAULT_TIMING=1: the server's own checkpoint cadence, as a deployment runs it.
      ...(process.env.QXP_E2E_DEFAULT_TIMING === "1" ? [] : [`checkpoint_interval_ms = 200`, `checkpoint_heartbeat_ms = 1000`])
    ].join("\n")
  );
  planes = spawn(BIN, ["serve", "--config", join(work, "planes.toml"), "--listen", `127.0.0.1:${PORT}`, "--vitrine-listen", `127.0.0.1:${VITRINE_PORT}`, "--admin-listen", `127.0.0.1:${ADMIN_PORT}`], {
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

/** One request of the operator; the answer's JSON. */
async function admin(method, path, body) {
  const answer = await run(["admin", "request", "--key-file", join(work, "admin.key"), "--url", ADMIN_URL, "--method", method, "--path", path, "--body", JSON.stringify(body)]);
  return JSON.parse(answer.slice(answer.indexOf("\n") + 1) || "null");
}

async function openProfile(browser, name, problems, allowedHosts, foreign, url = `${APP_URL}#/`) {
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 } });
  await guardForeignRequests(context, allowedHosts, name, foreign);
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) problems.push(`${name} console: ${m.text()}`);
  });
  await page.goto(url);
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
  await auditState(page, name, a11y);
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `chatlist-${name}-web.png`) });
}


/** Changes Bob's contact key, from his settings of the open conversation. */
async function rotateKey(page) {
  const info = page.locator(".chat-info");
  if (!(await info.isVisible())) await page.locator(".conversation-header").getByRole("button", { name: "Chat info" }).click();
  await info.locator("[data-conversation-settings-open]").click();
  const rotation = page.locator("[data-rotate-key]");
  await rotation.getByRole("button", { name: "Change my contact key" }).click();
  await rotation.getByRole("button", { name: "Change key", exact: true }).click();
  await rotation.locator("[data-rotate-sent]").waitFor({ timeout: 30000 });
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
}

const row = (page, name) => page.getByRole("option", { name: new RegExp(name) });
const rowNames = (page) => page.locator(".chat-row__name").allInnerTexts();

/** Opens a row's menu (right click) and picks an entry. */
async function pick(page, name, entry) {
  await row(page, name).click({ button: "right" });
  await page.getByRole("menuitem", { name: entry, exact: true }).click();
}

const problems = [];
const foreign = [];

async function chatFlags(chrome, allowedHosts) {
  const suffix = tag.slice(0, 6);
  const alice = await openProfile(chrome, "alice", problems, allowedHosts, foreign);
  const bob = await openProfile(chrome, "bob", problems, allowedHosts, foreign);
  const carol = await openProfile(chrome, "carol", problems, allowedHosts, foreign);
  await register(alice, `alice${suffix}`, "alice chats password 1", "Alice");
  await register(bob, `bob${suffix}`, "bob chats password 1", "Bob");
  await register(carol, `carol${suffix}`, "carol chats password 1", "Carol");
  await connectContacts(alice, bob, "Bob");
  await connectContacts(alice, carol, "Carol");
  check("Alice has Bob and Carol, the newest chat first", (await rowNames(alice)).join() === "Carol,Bob", (await rowNames(alice)).join());

  await pick(alice, "Bob", "Pin");
  await waitFor(async () => (await rowNames(alice))[0] === "Bob", "Bob pinned to the top");
  check("a pinned chat moves to the top and says so", (await row(alice, "Bob").getByText("Pinned").count()) === 1);

  await pick(alice, "Carol", "Archive");
  await row(alice, "Carol").waitFor({ state: "detached", timeout: 10000 });
  const archived = alice.getByRole("button", { name: "Archived · 1" });
  check("an archived chat leaves the list and is counted", (await archived.count()) === 1 && (await rowNames(alice)).join() === "Bob");

  // Carol's chat is the one on screen: Bob's can be marked unread.
  await pick(alice, "Bob", "Mark as unread");
  await alice.locator(".chat-row.is-unread", { hasText: "Bob" }).waitFor({ timeout: 10000 });
  check("a chat marked unread shows as unread", (await row(alice, "Bob").locator(".chat-row__count").innerText()).trim().startsWith("1"));

  await pick(alice, "Bob", "Nickname");
  const sheet = alice.locator('[data-chat-ask="rename"]');
  await sheet.locator('input[name="nickname"]').fill("Bobby");
  await shot(alice, "nickname");
  await sheet.locator("[data-chat-ask-yes]").click();
  await row(alice, "Bobby").waitFor({ timeout: 10000 });
  check("a nickname replaces the contact's name in the list", (await rowNames(alice)).join() === "Bobby");
  await shot(alice, "flags");

  // The flags live in the core's state: a reload of the page shows them again.
  await alice.reload();
  await row(alice, "Bobby").waitFor({ timeout: 120000 });
  check("after a reload: pinned, unread, nickname", (await row(alice, "Bobby").getByText("Pinned").count()) === 1 && (await alice.locator(".chat-row.is-unread", { hasText: "Bobby" }).count()) === 1);
  check("after a reload: Carol is still archived", (await row(alice, "Carol").count()) === 0 && (await alice.getByRole("button", { name: "Archived · 1" }).count()) === 1);
  await alice.getByRole("button", { name: "Archived · 1" }).click();
  await row(alice, "Carol").waitFor({ timeout: 10000 });
  check("the archive lists Carol alone", (await rowNames(alice)).join() === "Carol");
  await shot(alice, "archived");
  await alice.getByRole("button", { name: "Back to chats" }).click();

  // Opening the chat reads it: the unread mark goes.
  await row(alice, "Bobby").click();
  await alice.locator(".conversation-header", { hasText: "Bobby" }).waitFor({ timeout: 30000 });
  await waitFor(async () => (await alice.locator(".chat-row.is-unread", { hasText: "Bobby" }).count()) === 0, "the unread mark goes when the chat opens");
  check("opening a chat marked unread clears the mark and the header shows the nickname", true);

  // A new message brings an archived chat back (it is not muted).
  await say(carol, "are you there?");
  await row(alice, "Carol").waitFor({ timeout: 120000 });
  check("a message brings the archived chat back", (await alice.getByRole("button", { name: /^Archived/ }).count()) === 0);
  await alice.locator(".chat-row.is-unread", { hasText: "Carol" }).waitFor({ timeout: 30000 });
  await pick(alice, "Carol", "Mark as read");
  await waitFor(async () => (await alice.locator(".chat-row.is-unread", { hasText: "Carol" }).count()) === 0, "Carol read from the list");
  check("a chat is marked read from the list without opening it", (await alice.locator(".conversation-header", { hasText: "Bobby" }).count()) === 1);

  await pick(alice, "Carol", "Clear history");
  const clear = alice.locator('[data-chat-ask="clear"]');
  await clear.locator("[data-chat-ask-body]").waitFor();
  await shot(alice, "confirm-clear");
  await clear.getByRole("button", { name: "Cancel" }).click();
  await row(alice, "Carol").click();
  await alice.locator(".bubble__text", { hasText: "are you there?" }).waitFor({ timeout: 30000 });
  check("cancelling keeps the history", true);
  await pick(alice, "Carol", "Clear history");
  await clear.locator("[data-chat-ask-yes]").click();
  await alice.locator(".bubble__text").first().waitFor({ state: "detached", timeout: 30000 });
  check("clearing the history empties the chat and keeps it in the list", (await row(alice, "Carol").count()) === 1 && (await alice.locator(".bubble__text").count()) === 0);
  check("Carol keeps her copy", (await carol.locator(".bubble__text", { hasText: "are you there?" }).count()) === 1);
  await alice.reload();
  await row(alice, "Carol").waitFor({ timeout: 120000 });
  await row(alice, "Carol").click();
  await alice.locator(".conversation-header", { hasText: "Carol" }).waitFor({ timeout: 30000 });
  await alice.waitForTimeout(1500);
  check("after a reload the history is still gone", (await alice.locator(".bubble__text").count()) === 0);

  await pick(alice, "Carol", "Delete chat");
  const del = alice.locator('[data-chat-ask="delete"]');
  await del.locator("[data-chat-ask-body]").waitFor();
  await shot(alice, "confirm-delete");
  await del.locator("[data-chat-ask-yes]").click();
  await row(alice, "Carol").waitFor({ state: "detached", timeout: 30000 });
  check("deleting the chat removes it from the list", (await rowNames(alice)).join() === "Bobby");

  // A key that changes during the comparison: the number compared approves nothing.
  await row(alice, "Bobby").click();
  await alice.locator(".conversation-header", { hasText: "Bobby" }).waitFor({ timeout: 30000 });
  const infoPane = alice.locator(".chat-info");
  if (!(await infoPane.isVisible())) await alice.locator(".conversation-header").getByRole("button", { name: "Chat info" }).click();
  await infoPane.locator("[data-safety-open]").click();
  const numbers = async () => (await alice.locator("[data-verify] [data-safety-words]").innerText()).replace(/\s+/g, " ");
  const compared = await numbers();
  await shot(alice, "verify");
  await rotateKey(bob);
  await alice.locator('[data-key-changed="peer"]').waitFor({ state: "attached", timeout: 120000 });
  await alice.locator("[data-safety-confirm]").click();
  await alice.locator("[data-key-changed-again]").waitFor({ timeout: 30000 });
  const isVerified = () => alice.locator(".conversation-header").getByText("verified", { exact: true }).count();
  check("a number compared before the key changed verifies nothing and leaves the screen", (await isVerified()) === 0 && (await alice.locator("[data-safety-confirm]").count()) === 0);
  await shot(alice, "key-changed-again");
  await alice.locator("[data-safety-show-new]").click();
  await alice.locator("[data-safety-confirm]").waitFor({ timeout: 30000 });
  check("the number shown then is another one", (await numbers()) !== compared);
  await alice.locator("[data-safety-confirm]").click();
  await waitFor(isVerified, "Bobby verified");
  await alice.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // Verified, then the key changes: the core refuses, the page asks, and no is no.
  await rotateKey(bob);
  await alice.locator('[data-key-changed="peer"]').waitFor({ timeout: 120000 });
  await alice.reload();
  await row(alice, "Bobby").click({ timeout: 120000 });
  await say(alice, "for the old key only");
  const question = alice.getByRole("alertdialog");
  await question.locator("[data-key-continue]").waitFor({ timeout: 30000 });
  // The sent text fades out of the field meanwhile: judge what stays.
  await alice.locator(".composer__leaving").waitFor({ state: "detached", timeout: 5000 });
  await shot(alice, "key-question");
  await alice.keyboard.press("Escape");
  const field = alice.locator('textarea[name="message"]');
  await waitFor(async () => (await field.inputValue()) === "for the old key only", "the refused text back in the field");
  await say(bob, "sent after the refusal");
  await alice.locator(".bubble__text", { hasText: "sent after the refusal" }).waitFor({ timeout: 120000 });
  check("a text refused for a changed key stays with Alice", (await bob.locator(".bubble__text", { hasText: "for the old key only" }).count()) === 0 && (await alice.locator(".bubble__text", { hasText: "for the old key only" }).count()) === 0);
  await field.press("Enter");
  await question.locator("[data-key-continue]").click();
  await bob.locator(".bubble__text", { hasText: "for the old key only" }).waitFor({ timeout: 120000 });
  check("once she accepts the new key it leaves, and Bob is still not verified", (await isVerified()) === 0);
}

try {
  const clientConfig = await startLocal();
  const allowedHosts = hostsOf([APP_URL, clientConfig.guichetUrl, clientConfig.posteRpcUrl, clientConfig.posteFeedUrl, clientConfig.vitrineUrl]);
  const chrome = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  browsers.push(chrome);
  if (process.env.QXP_E2E_ONLY === "invite") {
    const open = (name, url) => openProfile(chrome, name, problems, allowedHosts, foreign, url);
    await inviteScenario({ admin, open, origin: WEB_ORIGIN, tag, check, audit: shot });
  } else await chatFlags(chrome, allowedHosts);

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
