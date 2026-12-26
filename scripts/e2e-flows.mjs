#!/usr/bin/env node
/**
 * End-to-end flows the owner found broken or slow, against the real server
 * (`qxp serve`, real PostgreSQL), two headless browsers, no mock:
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   node scripts/e2e-flows.mjs            (after `bun run build`)
 *
 * Photos: Alice sends a photo of about 90 kB; Bob, with the chat open, sees
 * the full image within PHOTO_BOUND_MS (the core delays an automatic
 * download by at most 60 s on purpose). A second
 * photo arrives while Bob is in the settings: back in the chat it shows
 * whole within the same bound.
 *
 * Timings (QXP_E2E_PERF=1, instead of the photos; median of QXP_E2E_RUNS runs, default 10): Send
 * to our own bubble, Send to the bubble at the receiver, group creation,
 * join through a group link, opening a conversation, and the main-thread
 * long tasks during each. QXP_E2E_PERF_OUT=<file> writes them as JSON.
 * Timings are reported, never a gate: the bounds that are gates are the
 * pending states (our bubble at once, a new group at once).
 *
 * Shared media: a photo, a file and a link show in their tabs of the
 * chat info on both sides; the photo leaves once deleted for everyone.
 *
 * QXP_E2E_DIST=<dir> serves another build than dist/ (to measure main).
 * QXP_E2E_SHOTS=<dir> saves screenshots of the photo states.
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
const PERF = process.env.QXP_E2E_PERF === "1";
const RUNS = Number(process.env.QXP_E2E_RUNS || 10);
const SHOTS = process.env.QXP_E2E_SHOTS || "";
if (!BIN || !existsSync(BIN)) fail("QXP_BIN must point to the qxp binary");
if (!PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
if (!existsSync(join(DIST, "index.html"))) fail("dist/ missing: run `bun run build` first");

/** Automatic download delay cap (60 s) plus the transfer and the check. */
const PHOTO_BOUND_MS = 120_000;
/** Our own bubble is a local echo: it shows before any network round trip. */
const OWN_BUBBLE_BOUND_MS = 500;
/** A new group shows at once, pending while the core makes it. */
const NEW_GROUP_BOUND_MS = 300;

function fail(message) {
  console.error(`e2e-flows: ${message}`);
  process.exit(1);
}

/** Accessibility of the shared media states shot (scripts/a11y.mjs; only with QXP_E2E_SHOTS). */
const a11y = { violations: [], smallTargets: [], audits: 0, requests: [] };
const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const tag = randomBytes(4).toString("hex");
const DB = `e2eflows_${tag}`;
const ROLE_PREFIX = `e2eflows${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-flows-"));
const PORT = 22600 + Math.floor(Math.random() * 300);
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

/**
 * Core events as they reach the page, with their epoch time: they split a
 * timing between the core (send to event) and the page (event to screen).
 */
function watchCoreEvents() {
  window.__coreEvents = [];
  const Native = window.Worker;
  window.Worker = class extends Native {
    constructor(...args) {
      super(...args);
      this.addEventListener("message", (e) => {
        if (e.data?.push !== "events") return;
        for (const ev of e.data.events ?? []) window.__coreEvents.push({ t: Date.now(), type: ev.type, conversation: ev.conversation ?? null });
      });
    }
  };
}

/**
 * Lets the test hold back the page's "attachments.state" requests, as a
 * page that missed the events of finished downloads (closed, reloading):
 * the core must still check and show them, and later files must not wait.
 */
function holdStateRequests() {
  window.__holdState = false;
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (message, ...rest) {
    if (window.__holdState && message?.op === "attachments.state") return;
    if (window.__holdShared && message?.op === "media.shared") return;
    return send.call(this, message, ...rest);
  };
}

/** Long tasks of the page, from its start (read per phase by time range). */
function watchLongTasks() {
  window.__longTasks = [];
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__longTasks.push({ start: e.startTime, duration: e.duration });
  }).observe({ type: "longtask", buffered: true });
}

async function openProfile(browser, name, problems, allowedHosts, foreign) {
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 } });
  await guardForeignRequests(context, allowedHosts, name, foreign);
  await context.addInitScript(watchLongTasks);
  await context.addInitScript(holdStateRequests);
  if (PERF) await context.addInitScript(watchCoreEvents);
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

async function connectContacts(alice, bob) {
  const link = await contactLink(alice);
  await bob.goto(link);
  await bob.getByRole("dialog").getByRole("button", { name: "Accept" }).click();
  await alice.getByRole("option", { name: /Bob/ }).click({ timeout: 120000 });
  await bob.getByRole("option", { name: /Alice|\(no name\)/ }).first().click({ timeout: 120000 });
  await alice.locator(".conversation-header", { hasText: "Bob" }).waitFor({ timeout: 30000 });
  await bob.locator(".conversation-header:not([data-group-header])").waitFor({ timeout: 30000 });
  for (const [page, text] of [[bob, "hello from bob"], [alice, "hello from alice"]]) await say(page, text);
  await alice.locator(".bubble__text", { hasText: "hello from bob" }).waitFor({ timeout: 120000 });
  await bob.locator(".bubble__text", { hasText: "hello from alice" }).waitFor({ timeout: 120000 });
}

async function say(page, text) {
  const box = page.locator('textarea[name="message"]');
  await box.fill(text);
  await box.press("Enter");
}

/**
 * Picks `files` as a person does: the attach button opens the picker, which
 * sends to the chat on screen at that press. Files put straight into the input
 * name the chat shown when the field was built, and the worker refuses them.
 */
async function pick(page, files) {
  await page.locator("[data-tray-open]").click();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator('[data-tray="file"]').click()]);
  await chooser.setFiles(files);
}

/** A noisy JPEG of `width` x `height`, drawn in the page: noise keeps the re-encoded WebP near 90 kB. */
async function noisyJpeg(page, width, height) {
  const data = await page.evaluate(
    async ([w, h]) => {
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d");
      const img = ctx.createImageData(w, h);
      let seed = 12345;
      for (let i = 0; i < img.data.length; i += 4) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const v = seed & 0xff;
        img.data[i] = v;
        img.data[i + 1] = (v * 7 + (i >> 10)) & 0xff;
        img.data[i + 2] = (i >> 6) & 0xff;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return [...new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 })).arrayBuffer())];
    },
    [width, height]
  );
  return Buffer.from(data);
}

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/**
 * One state of a page in every size and theme the owner reviews: phone and
 * desktop, light and dark, named media-<state>-<size>-<theme>[-fr]-web.
 */
async function grab(page, state, suffix = "") {
  if (!SHOTS) return;
  for (const [size, width, height, scheme] of [["phone", 390, 844, "light"], ["phone", 390, 844, "dark"], ["desktop", 1440, 900, "dark"], ["desktop", 1440, 900, "light"]]) {
    const tab = await page.locator('[data-shared-media] [role="tab"][aria-selected="true"]').getAttribute("data-tab");
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    // The chat info is a panel on desktop and a sheet on a phone: open the sheet again in the new layout.
    await page.locator("[role=dialog]:has([data-shared-media])").getByRole("button", { name: /^(Close|Fermer)$/ }).first().click();
    await page.locator("[data-shared-media]").waitFor({ state: "hidden" });
    await openSharedMedia(page);
    await page.locator(`[data-shared-media] [data-tab="${tab}"]`).click();
    await page.waitForTimeout(500);
    await auditState(page, `media-${state}`, a11y);
    await shot(page, `media-${state}-${size}-${scheme}${suffix}-web`);
  }
}

/** The state of the last received photo: `full`, `preview` or what its card says. */
async function lastPhoto(page) {
  const card = page.locator('.feed [data-attachment="image"]').last();
  if (!(await card.count())) return "none";
  if (await card.locator("[data-attachment-image]").count()) return "full";
  return (await card.innerText().catch(() => "")).replace(/\s+/g, " ").trim() || "preview";
}

async function photos(alice, bob) {
  // Bob has the chat open.
  const sentAt = Date.now();
  await pick(alice, { name: "IMG_0002.jpg", mimeType: "image/jpeg", buffer: await noisyJpeg(alice, 1280, 960) });
  await bob.locator('.feed [data-attachment="image"]').first().waitFor({ timeout: 120000 });
  await shot(bob, "photo-arrived");
  let full = await bob.locator(".feed [data-attachment-image]").first().waitFor({ timeout: PHOTO_BOUND_MS }).then(() => true, () => false);
  await shot(bob, "photo-after");
  check(`a 90 kB photo shows whole at the receiver within ${PHOTO_BOUND_MS / 1000} s, chat open`, full, full ? `${Date.now() - sentAt} ms` : await lastPhoto(bob));

  // Bob is in the settings when the next one arrives.
  await bob.getByRole("button", { name: "Settings" }).first().click();
  const before = await alice.locator('.feed [data-attachment="image"]').count();
  const second = Date.now();
  await pick(alice, { name: "IMG_0003.jpg", mimeType: "image/jpeg", buffer: await noisyJpeg(alice, 1200, 900) });
  await waitFor(async () => (await alice.locator('.feed [data-attachment="image"]').count()) > before, "Alice's second photo", 60000);
  await bob.waitForTimeout(5000);
  await bob.getByRole("button", { name: /^Chats/ }).first().click();
  await bob.getByRole("option", { name: /Alice|\(no name\)/ }).first().click();
  const cards = bob.locator('.feed [data-attachment="image"]');
  await waitFor(async () => (await cards.count()) >= 2, "Bob's second photo card", 120000);
  full = await waitFor(async () => (await cards.nth(1).locator("[data-attachment-image]").count()) > 0, "second photo whole", Math.max(1000, PHOTO_BOUND_MS - (Date.now() - second))).then(
    () => true,
    () => false
  );
  check("a photo received while in the settings shows whole on return, within the same bound", full, full ? `${Date.now() - second} ms` : await lastPhoto(bob));

  // Four photos while the page asks nothing about them (it missed their
  // events): then a fifth. The core checks a whole image only when asked,
  // and runs no new download while four wait for their check.
  await bob.evaluate(() => (window.__holdState = true));
  for (let i = 0; i < 4; i++) {
    const count = await alice.locator('.feed [data-attachment="image"]').count();
    await pick(alice, { name: `IMG_02${i}.jpg`, mimeType: "image/jpeg", buffer: await noisyJpeg(alice, 1000 + i * 20, 800) });
    await waitFor(async () => (await alice.locator('.feed [data-attachment="image"]').count()) > count, `Alice's held photo ${i}`, 60000);
  }
  await bob.waitForTimeout(PHOTO_BOUND_MS - 30000);
  await bob.evaluate(() => (window.__holdState = false));
  const held = Date.now();
  {
    const count = await alice.locator('.feed [data-attachment="image"]').count();
    await pick(alice, { name: "IMG_0300.jpg", mimeType: "image/jpeg", buffer: await noisyJpeg(alice, 1240, 930) });
    await waitFor(async () => (await alice.locator('.feed [data-attachment="image"]').count()) > count, "Alice's photo after the held ones", 60000);
  }
  const total = await alice.locator('.feed [data-attachment="image"]').count();
  const caught = await waitFor(async () => (await bob.locator(".feed [data-attachment-image]").count()) >= total, "every photo whole at Bob", PHOTO_BOUND_MS).then(
    () => true,
    () => false
  );
  await shot(bob, "photo-after-held");
  const heldStates = await bob.locator('.feed [data-attachment="image"]').evaluateAll((els) => els.map((el) => (el.querySelector("[data-attachment-image]") ? "full" : (el.textContent ?? "").replace(/\s+/g, " ").trim())));
  check("photos the page never asked about show whole, and the next one does not wait behind them", caught, caught ? `${Date.now() - held} ms` : heldStates.slice(-6).join(" | "));

  // A burst of five: more than the four downloads the core runs at once.
  const burst = Date.now();
  for (let i = 0; i < 5; i++) {
    const count = await alice.locator('.feed [data-attachment="image"]').count();
    await pick(alice, { name: `IMG_01${i}.jpg`, mimeType: "image/jpeg", buffer: await noisyJpeg(alice, 1100 + i * 20, 850) });
    await waitFor(async () => (await alice.locator('.feed [data-attachment="image"]').count()) > count, `Alice's burst photo ${i}`, 60000);
  }
  const sentAll = await alice.locator('.feed [data-attachment="image"]').count();
  const all = await waitFor(async () => (await bob.locator(".feed [data-attachment-image]").count()) >= sentAll, "the burst whole at Bob", PHOTO_BOUND_MS + 60000).then(
    () => true,
    () => false
  );
  await shot(bob, "photo-burst");
  const states = await bob.locator('.feed [data-attachment="image"]').evaluateAll((els) => els.map((el) => (el.querySelector("[data-attachment-image]") ? "full" : (el.textContent ?? "").replace(/\s+/g, " ").trim())));
  check("a burst of five photos all show whole at the receiver", all, all ? `${Date.now() - burst} ms` : states.join(" | "));
}

/** The ids listed in the open shared media tab. */
function sharedIds(page) {
  return page.locator("[data-shared-media] [data-shared-media-item]").evaluateAll((els) => [...new Set(els.map((el) => el.getAttribute("data-shared-media-item")))]);
}

async function openSharedMedia(page) {
  if (!(await page.locator("[data-shared-media-open]").isVisible().catch(() => false))) await page.getByRole("button", { name: /^(Chat info|Infos de la discussion)$/ }).click();
  await page.locator("[data-shared-media-open]").click();
  await page.locator("[data-shared-media]").waitFor();
}

/**
 * Shared media: a photo, a file and a link sent by Alice show in the
 * tabs of the chat info on both sides, each in its own; a link opens no
 * connection; the photo leaves the tab once Alice deletes it for everyone.
 */
async function sharedMedia(alice, bob) {
  await openSharedMedia(bob);
  for (const tab of ["media", "files", "links", "voice"]) {
    await bob.locator(`[data-shared-media] [data-tab="${tab}"]`).click();
    await bob.locator("[data-shared-media-empty]").waitFor();
  }
  check("shared media: every tab of a chat without files says it is empty", true);
  await grab(bob, "empty-voice");
  await bob.locator('[data-shared-media] [data-tab="media"]').click();
  await bob.locator("[data-shared-media-empty]").waitFor();
  await grab(bob, "empty");
  // Loading: the core's answer held back, the panel has nothing to show yet.
  await bob.evaluate(() => (window.__holdShared = true));
  await bob.locator('[data-shared-media] [data-tab="files"]').click();
  await bob.waitForTimeout(400);
  check("shared media: nothing says empty before the core answered", (await bob.locator("[data-shared-media-empty]").count()) === 0);
  await grab(bob, "loading");
  await bob.evaluate(() => (window.__holdShared = false));
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await pick(alice, { name: "IMG_0900.jpg", mimeType: "image/jpeg", buffer: await noisyJpeg(alice, 640, 480) });
  const ownPhoto = alice.locator('.feed [data-attachment="image"]').last();
  await ownPhoto.waitFor({ timeout: 60000 });
  const photoId = await ownPhoto.locator("xpath=ancestor-or-self::*[@data-message-id][1]").getAttribute("data-message-id");
  const pdf = Buffer.concat([Buffer.from("%PDF-1.4\n% QxChat shared media\n"), randomBytes(1024), Buffer.from("\n%%EOF\n")]);
  await pick(alice, { name: "plan.pdf", mimeType: "application/pdf", buffer: pdf });
  await alice.locator("[data-unclean-send]").click();
  // The file leaves first; a line typed while it is still being sent must not be lost.
  await alice.locator('.feed [data-attachment="file"]').last().waitFor({ timeout: 60000 });
  await say(alice, "the plan: https://example.org/plan?v=2.");
  await alice.locator(".bubble__text", { hasText: "the plan:" }).waitFor({ timeout: 60000 });
  // Reads as the bank, goes elsewhere; plain http; a script: none is a link.
  await say(alice, "not links: https://bank.example@evil.example/login http://example.org javascript:alert(1)");
  await bob.locator(".bubble__text", { hasText: "not links" }).waitFor({ timeout: 120000 });
  await bob.locator('.feed [data-attachment="file"]').first().waitFor({ timeout: 120000 });
  await bob.locator('.feed [data-attachment="image"]').first().waitFor({ timeout: 120000 });

  for (const [who, page] of [["Alice", alice], ["Bob", bob]]) {
    await openSharedMedia(page);
    const sheet = page.locator("[data-shared-media]");
    await sheet.locator('[data-tab="media"]').click();
    await sheet.locator('[data-shared-media-item] [data-attachment="image"]').waitFor({ timeout: 60000 });
    const media = await sharedIds(page);
    check(`shared media, ${who}: the photo is in Photos and videos, alone`, media.length === 1 && media[0] === photoId, media.join(","));
    if (who === "Bob") {
      // The thumbnail comes through the chat's own download path.
      await sheet.locator("[data-attachment-preview], [data-attachment-image]").first().waitFor({ timeout: PHOTO_BOUND_MS });
      await grab(page, "photos");
    }
    await sheet.locator('[data-tab="files"]').click();
    await sheet.locator('[data-shared-media-item] [data-attachment="file"]').waitFor({ timeout: 60000 });
    const names = await sheet.locator("[data-attachment-name]").allInnerTexts();
    check(`shared media, ${who}: the file is in Files, alone`, names.length === 1 && names[0] === "plan.pdf" && (await sheet.locator('[data-attachment="image"]').count()) === 0, names.join(","));
    if (who === "Bob") await grab(page, "files");
    await sheet.locator('[data-tab="links"]').click();
    await sheet.locator("[data-shared-media-link]").first().waitFor({ timeout: 60000 });
    const links = await sheet.locator("[data-shared-media-link]").first().innerText();
    const count = await sheet.locator("[data-shared-media-link]").count();
    check(`shared media, ${who}: Links lists the one https link, without its full stop`, count === 1 && links.includes("https://example.org/plan?v=2") && !links.includes("?v=2."), `${count}: ${links}`);
    check(`shared media, ${who}: a link is text, never an anchor, image or frame`, (await sheet.locator("a[href], iframe, [data-shared-media-link] img").count()) === 0);
    if (who === "Bob") await grab(page, "links");
    await sheet.locator('[data-tab="voice"]').click();
    await sheet.locator("[data-shared-media-empty]").waitFor();
    if (who === "Bob") {
      // A link leads back to its message in the chat.
      await sheet.locator('[data-tab="links"]').click();
      await sheet.locator("[data-shared-media-link]").first().click();
      await sheet.waitFor({ state: "hidden" });
      const focused = await page.evaluate(() => document.activeElement?.closest("[data-message-id]")?.textContent ?? "");
      check("shared media: choosing a link shows its message in the chat", focused.includes("https://example.org/plan"), focused.slice(0, 80));
    } else {
      await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    }
  }

  // Alice deletes the photo for everyone while Bob looks at the tab.
  await openSharedMedia(bob);
  await bob.locator('[data-shared-media] [data-tab="media"]').click();
  await bob.locator('[data-shared-media] [data-shared-media-item]').waitFor();
  await alice.locator(`[data-message-id="${photoId}"]`).click({ button: "right" });
  await alice.getByRole("menuitem", { name: "Delete for everyone" }).click();
  await alice.locator("[data-delete-confirm-yes]").click();
  await bob.locator("[data-shared-media] [data-shared-media-empty]").waitFor({ timeout: 120000 });
  check("shared media: a photo deleted for everyone leaves the open tab at the receiver", (await sharedIds(bob)).length === 0);
  await bob.locator('[data-shared-media] [data-tab="files"]').click();
  await bob.locator('[data-shared-media] [data-attachment="file"]').waitFor();
  check("shared media: the file stays", true);
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await openSharedMedia(alice);
  await alice.locator("[data-shared-media] [data-shared-media-empty]").waitFor({ timeout: 60000 });
  check("shared media: and it left the sender's tab", true);
  await alice.getByRole("dialog").getByRole("button", { name: "Close" }).click();
}


/** A file of Alice's chat input; the send goes through the "send anyway" step when the page asks. */
async function sendFile(page, name, mimeType, buffer) {
  await pick(page, { name, mimeType, buffer });
  const anyway = page.locator("[data-unclean-send]");
  if (await anyway.waitFor({ timeout: 1500 }).then(() => true, () => false)) await anyway.click();
  await page.locator('.feed [data-attachment="file"]', { hasText: name.slice(0, 12) }).last().waitFor({ timeout: 120000 });
}

/**
 * Every state of the shared media sheet at Bob, in each size and theme
 * (QXP_E2E_SHOTS only): the photos before their files are here and after,
 * long names and links, many items, a download in progress, offline and
 * failed, the saved file, and a French variant.
 */
async function sharedMediaStates(alice, bob) {
  const longName = "Quarterly-report-final-FINAL-v7-reviewed-by-legal-and-finance-2026-Q3-appendix-B.pdf";
  const longLink = `https://example.org/${"a-very-long-path-segment-".repeat(8)}end?utm=${"x".repeat(60)}`;
  // Bob keeps the file states back: the tiles show their placeholders.
  await bob.evaluate(() => (window.__holdState = true));
  for (let i = 0; i < 6; i += 1) {
    await pick(alice, { name: `IMG_10${i}.jpg`, mimeType: "image/jpeg", buffer: await noisyJpeg(alice, 320 + i * 8, 240) });
    await alice.waitForTimeout(400);
  }
  await sendFile(alice, longName, "application/pdf", Buffer.concat([Buffer.from("%PDF-1.4\n"), randomBytes(2048), Buffer.from("\n%%EOF\n")]));
  for (let i = 1; i <= 7; i += 1) await sendFile(alice, `report-${i}.pdf`, "application/pdf", Buffer.concat([Buffer.from("%PDF-1.4\n"), randomBytes(512 * i), Buffer.from("\n%%EOF\n")]));
  for (let i = 0; i < 12; i += 1) await say(alice, `link ${i}: https://example.org/page/${i}`);
  await say(alice, `the long one: ${longLink}`);
  await bob.locator(".bubble__text", { hasText: "the long one" }).waitFor({ timeout: 120000 });
  await bob.locator('.feed [data-attachment="image"]').nth(5).waitFor({ timeout: 120000 }).catch(() => undefined);

  await openSharedMedia(bob);
  const sheet = bob.locator("[data-shared-media]");
  await sheet.locator('[data-tab="media"]').click();
  await sheet.locator("[data-shared-media-item]").first().waitFor({ timeout: 60000 });
  await bob.waitForTimeout(1500);
  const fits = await sheet.locator("[data-shared-media-item]").evaluateAll((cells) =>
    cells.every((cell) => {
      const box = cell.getBoundingClientRect();
      return [...cell.querySelectorAll("button, progress")].every((el) => {
        const r = el.getBoundingClientRect();
        return r.left >= box.left - 1 && r.right <= box.right + 1;
      });
    })
  );
  check("shared media: every photo tile holds its action and progress inside the tile", fits && (await sheet.locator("[data-shared-media-item] [data-attachment-name]").count()) === 0);
  await grab(bob, "photos-placeholder");
  await sheet.locator('[data-tab="files"]').click();
  await sheet.locator("[data-shared-media-item]").first().waitFor();
  await grab(bob, "files-overflow");
  await sheet.locator('[data-tab="links"]').click();
  await sheet.locator("[data-shared-media-link]").nth(12).waitFor({ timeout: 60000 });
  await grab(bob, "links-overflow");

  // The files arrive: the grid shows whole photos; a refused fetch shows its state.
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await bob.evaluate(() => (window.__holdState = false));
  await bob.locator('.feed [data-attachment="image"]').last().waitFor({ timeout: 120000 });
  await openSharedMedia(bob);
  await sheet.locator('[data-tab="media"]').click();
  await bob.locator("[data-shared-media] [data-attachment-image]").nth(5).waitFor({ timeout: PHOTO_BOUND_MS }).catch(() => undefined);
  await grab(bob, "photos-overflow");

  // A big file: offered, offline and refused, then in progress, then saved.
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await sendFile(alice, "backup-archive.bin", "application/octet-stream", randomBytes(45e6));
  await bob.locator('.feed [data-attachment="file"]', { hasText: "backup-archive" }).first().waitFor({ timeout: 180000 });
  await openSharedMedia(bob);
  await sheet.locator('[data-tab="files"]').click();
  const card = sheet.locator('[data-attachment="file"]', { hasText: "backup-archive" });
  await card.waitFor();
  await grab(bob, "files-download");
  const get = card.locator("[data-attachment-action]");
  // Offline in the middle of the transfer; the user cancels it: it stops with its reason and offers a retry.
  await bob.context().setOffline(true);
  await bob.waitForTimeout(1500);
  await grab(bob, "offline");
  await get.click().catch(() => undefined);
  await card.locator('[data-attachment-action="retry"]').waitFor({ timeout: 30000 }).catch(() => undefined);
  await grab(bob, "error");
  await bob.context().setOffline(false);
  await bob.waitForTimeout(1500);
  const client = await bob.context().newCDPSession(bob);
  await client.send("Network.enable");
  await client.send("Network.emulateNetworkConditions", { offline: false, latency: 50, downloadThroughput: 1.5e6, uploadThroughput: 1.5e6 });
  await get.click().catch(() => undefined);
  await card.locator("progress").waitFor({ timeout: 30000 }).catch(() => undefined);
  await bob.waitForFunction(() => /Downloading, ([1-9]\d?)%/.test(document.querySelector("[data-shared-media]")?.textContent ?? ""), null, { timeout: 30000 }).catch(() => undefined);
  await grab(bob, "progress");
  await client.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await card.locator('[data-attachment-action="save"]').waitFor({ timeout: 180000 }).catch(() => undefined);
  await grab(bob, "success");
  await bob.getByRole("dialog").getByRole("button", { name: "Close" }).click();
}

/** The same sheet in French (last: it changes the language of the page). */
async function sharedMediaFrench(bob) {
  const sheet = bob.locator("[data-shared-media]");
  await bob.setViewportSize({ width: 1440, height: 900 });
  await bob.getByRole("button", { name: "Settings" }).first().click();
  await bob.getByRole("button", { name: /Appearance/ }).or(bob.getByRole("option", { name: /Appearance/ })).first().click();
  await bob.locator('[data-subject="text"]').click();
  await bob.locator('[data-row="AP30"]').click();
  await bob.getByRole("radio", { name: "Français" }).click();
  await bob.getByRole("button", { name: /^Discussions|^Chats/ }).first().click();
  await bob.getByRole("option", { name: /Alice/ }).first().click();
  await bob.getByRole("button", { name: /Infos|info/i }).first().click().catch(() => undefined);
  await bob.locator("[data-shared-media-open]").click();
  for (const tab of ["media", "files", "links"]) {
    await sheet.locator(`[data-tab="${tab}"]`).click();
    await bob.waitForTimeout(800);
    await grab(bob, tab === "media" ? "photos" : tab, "-fr");
  }
  await bob.getByRole("dialog").getByRole("button", { name: /Fermer|Close/ }).click();
}

/** Screens the owner reported, for before/after pictures (QXP_E2E_SHOTS only). */
async function screens(page) {
  // The IP notice before a first call, with its "do not show again" box.
  await page.locator('[data-call-start="voice"]').click();
  const notice = page.getByRole("dialog", { name: /IP address|address/i }).first();
  await page.locator("[data-call-confirm]").waitFor({ timeout: 10000 });
  await page.waitForTimeout(700);
  await shot(page, "call-ip-notice");
  await notice.getByRole("button", { name: "Cancel" }).click();
  await page.waitForTimeout(700);
  await shot(page, "rail");
  // Settings, Devices and backups.
  await page.getByRole("button", { name: "Settings" }).first().click();
  await page.locator('[data-settings-section="devices"]').click();
  await page.waitForTimeout(700);
  await shot(page, "settings-devices");
  // The invitation sheet.
  await page.getByRole("button", { name: /^Chats/ }).first().click();
  await page.getByRole("button", { name: "New chat" }).first().click();
  await page.waitForTimeout(700);
  await shot(page, "new-chat");
  const add = page.getByRole("menuitem", { name: "Add someone" });
  if (await add.isVisible().catch(() => false)) {
    await add.click();
    await page.waitForTimeout(700);
    await shot(page, "add-someone");
    await page.locator("[data-add-show]").click();
    await page.locator("input[data-invite-link]").waitFor({ timeout: 30000 });
    await page.waitForTimeout(700);
    await shot(page, "add-someone-show");
  }
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click().catch(() => undefined);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.getByRole("option", { name: /Bob/ }).first().click();
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};

/** Long tasks of `page` since `since` (performance.now() of that page). */
function longTasks(page, since) {
  return page.evaluate((t) => (window.__longTasks ?? []).filter((e) => e.start >= t), since);
}

/**
 * Time in `page` from the trusted event `start` (a click or Enter on what
 * `trigger` matches) to the first frame where `done` (a selector, with
 * optional text) is in the DOM. `act` runs the trigger; `other` also waits
 * on another page and returns its epoch time.
 */
async function timed(page, { event, trigger, done, text = "" }, act) {
  const handle = await page.evaluateHandle(
    ([ev, sel, doneSel, txt]) => {
      const out = { t0: null, epoch0: null, t1: null };
      const has = () => [...document.querySelectorAll(doneSel)].some((el) => !txt || el.textContent?.includes(txt));
      document.addEventListener(
        ev,
        (e) => {
          if (out.t0 !== null) return;
          if (ev === "keydown" && e.key !== "Enter") return;
          if (!(e.target instanceof Element) || !e.target.closest(sel)) return;
          out.t0 = performance.now();
          out.epoch0 = Date.now();
        },
        { capture: true }
      );
      out.done = new Promise((resolve) => {
        const look = () => {
          if (out.t0 !== null && has()) {
            out.t1 = performance.now();
            resolve();
            return;
          }
          requestAnimationFrame(look);
        };
        look();
      });
      return out;
    },
    [event, trigger, done, text]
  );
  const since = await page.evaluate(() => performance.now());
  await act();
  await page.evaluate((h) => Promise.race([h.done, new Promise((r) => setTimeout(r, 120000))]), handle);
  const r = await page.evaluate((h) => ({ t0: h.t0, t1: h.t1, epoch0: h.epoch0 }), handle);
  await handle.dispose();
  if (r.t1 === null) throw new Error(`never shown: ${done} ${text}`);
  return { ms: r.t1 - r.t0, epoch0: r.epoch0, tasks: await longTasks(page, since) };
}

/** Epoch time at which `selector` with `text` first shows in `page` (polled each frame). */
function shownAt(page, selector, text) {
  return page.evaluate(
    ([sel, txt]) =>
      new Promise((resolve) => {
        const look = () => {
          if ([...document.querySelectorAll(sel)].some((el) => el.textContent?.includes(txt))) resolve(Date.now());
          else requestAnimationFrame(look);
        };
        look();
      }),
    [selector, text]
  );
}

/** Epoch time of the first core event that reached `page` at or after `since`. */
function page1stEvent(page, since) {
  return page.evaluate((t) => (window.__coreEvents ?? []).find((e) => e.t >= t)?.t ?? NaN, since);
}

/** Epoch time of the first core event of `type` that reached `page` at or after `since`. */
async function eventAt(page, type, since, timeout = 120000) {
  return waitFor(() => page.evaluate(([ty, t]) => (window.__coreEvents ?? []).find((e) => e.type === ty && e.t >= t)?.t ?? 0, [type, since]), `core event ${type}`, timeout).catch(() => NaN);
}

function summary(samples, tasks) {
  const t = tasks.flat();
  return { median: Math.round(median(samples)), min: Math.round(Math.min(...samples)), max: Math.round(Math.max(...samples)), runs: samples.length, longTasks: t.length, longTaskMs: Math.round(t.reduce((n, e) => n + e.duration, 0)), longestTaskMs: Math.round(Math.max(0, ...t.map((e) => e.duration))) };
}

async function timings(alice, bob) {
  const out = {};
  // Send to own bubble, and to the bubble at the receiver (both chats open).
  const own = [];
  const ownTasks = [];
  const delivered = [];
  const deliveredCore = [];
  const deliveredPage = [];
  for (let i = 0; i < RUNS; i++) {
    const text = `perf ${tag} ${i}`;
    await alice.locator('textarea[name="message"]').fill(text);
    const arrival = shownAt(bob, ".bubble__text", text);
    const r = await timed(alice, { event: "keydown", trigger: 'textarea[name="message"]', done: ".bubble__text", text }, () => alice.locator('textarea[name="message"]').press("Enter"));
    own.push(r.ms);
    ownTasks.push(r.tasks);
    const shown = await arrival;
    delivered.push(shown - r.epoch0);
    const event = await eventAt(bob, "message", r.epoch0);
    deliveredCore.push(event - r.epoch0);
    deliveredPage.push(shown - event);
    await alice.waitForTimeout(300);
  }
  out.sendToOwnBubble = summary(own, ownTasks);
  out.sendToReceiver = summary(delivered, []);
  // Of which: Send to the core's message event in the receiver's page (core, network, server), then to the bubble (page).
  out.sendToReceiverCore = summary(deliveredCore, []);
  out.sendToReceiverPage = summary(deliveredPage, []);
  check(`our own bubble shows within ${OWN_BUBBLE_BOUND_MS} ms of Send (median)`, out.sendToOwnBubble.median <= OWN_BUBBLE_BOUND_MS, `${out.sendToOwnBubble.median} ms`);

  // Opening a conversation: Bob's chat and a group, in turn.
  await alice.getByRole("button", { name: "New chat" }).first().click();
  const newGroup = alice.getByRole("menuitem", { name: "New group" });
  if (await newGroup.isVisible({ timeout: 2000 }).catch(() => false)) await newGroup.click();
  else await alice.locator("[data-new-group]").click();
  await alice.getByLabel("Group name").fill("Perf open");
  await alice.locator("[data-group-create-submit]").click();
  await alice.locator("[data-group-header]", { hasText: "Perf open" }).waitFor({ timeout: 120000 });
  await say(alice, "group anchor");
  await alice.locator(".bubble__text", { hasText: "group anchor" }).waitFor({ timeout: 120000 });
  const open = [];
  const openTasks = [];
  for (let i = 0; i < RUNS; i++) {
    const toBob = i % 2 === 0;
    const row = alice.getByRole("option", { name: toBob ? /Bob/ : /Perf open/ }).first();
    const r = await timed(alice, { event: "click", trigger: '[role="option"]', done: ".bubble__text", text: toBob ? `perf ${tag} ${RUNS - 1}` : "group anchor" }, () => row.click());
    open.push(r.ms);
    openTasks.push(r.tasks);
    await alice.waitForTimeout(300);
  }
  out.openConversation = summary(open, openTasks);

  // Group creation: from the submit button to the group on screen.
  const create = [];
  const createTasks = [];
  const createCore = [];
  const createReady = [];
  const groupNames = [];
  for (let i = 0; i < RUNS; i++) {
    const name = `Perf ${i} ${tag.slice(0, 4)}`;
    groupNames.push(name);
    await alice.getByRole("button", { name: "New chat" }).first().click();
    const item = alice.getByRole("menuitem", { name: "New group" });
    if (await item.isVisible({ timeout: 2000 }).catch(() => false)) await item.click();
    else await alice.locator("[data-new-group]").click();
    await alice.getByLabel("Group name").fill(name);
    // On screen: pending at once (data-group-pending), then the group itself; the build before that showed only the latter.
    const ready = shownAt(alice, "[data-group-header]", name);
    const r = await timed(alice, { event: "click", trigger: "[data-group-create-submit]", done: "[data-group-pending], [data-group-header]", text: name }, () => alice.locator("[data-group-create-submit]").click());
    create.push(r.ms);
    createReady.push((await ready) - r.epoch0);
    createTasks.push(r.tasks);
    // Split: the worker's first event about the group reaching the page, then the page drawing it.
    const first = await page1stEvent(alice, r.epoch0);
    createCore.push(first - r.epoch0);
    if (i === 0) out.createTimeline = await alice.evaluate((t) => (window.__coreEvents ?? []).filter((e) => e.t >= t).map((e) => `${e.t - t}:${e.type}`).slice(0, 20), r.epoch0);
    await alice.waitForTimeout(300);
  }
  out.createGroup = summary(create, createTasks);
  out.createGroupFirstEvent = summary(createCore.filter(Number.isFinite), []);
  out.createGroupReady = summary(createReady, []);
  check(`a new group shows within ${NEW_GROUP_BOUND_MS} ms, pending if need be (median)`, out.createGroup.median <= NEW_GROUP_BOUND_MS, `${out.createGroup.median} ms`);

  // Join through a link without approval: from Bob's submit to the group open on his side.
  const joins = [];
  const joinSplit = [];
  const joinSent = [];
  const joinPending = [];
  const joinTasks = [];
  for (let i = 0; i < RUNS; i++) {
    const name = groupNames[i];
    await alice.getByRole("option", { name: new RegExp(name) }).first().click();
    await alice.locator("[data-group-header]", { hasText: name }).waitFor({ timeout: 60000 });
    if (!(await alice.locator("[data-group-info]").count())) await alice.locator("[data-group-header]").getByRole("button", { name: "Info" }).click();
    await alice.locator("[data-open-invite]").click();
    const sheet = alice.locator("[data-group-invite]");
    await sheet.waitFor();
    const approval = sheet.locator('input[name="inviteApproval"]');
    if (await approval.isChecked()) await approval.evaluate((el) => el.click());
    // Eleven groups in a minute can spend the tokens: "unavailable" until they refill, as a user would retry.
    await waitFor(async () => {
      if (!(await alice.locator("[data-group-invite-link]").count())) await alice.locator("[data-group-invite-create]").click();
      return alice.locator("[data-group-invite-link]").waitFor({ timeout: 5000 }).then(() => true, () => false);
    }, "a group invite link", 180000);
    const link = (await alice.locator("[data-group-invite-link]").inputValue()).trim();
    if (await alice.locator("[data-group-info]").isVisible().catch(() => false)) await alice.keyboard.press("Escape");
    await bob.goto(link);
    const join = bob.getByRole("dialog", { name: "Join a group" });
    await join.waitFor({ timeout: 60000 });
    await bob.getByLabel("Your name in this group").fill("Bob");
    const pending = shownAt(bob, "[data-group-join-pending], [data-group-join-sent]", "");
    const sent = shownAt(bob, "[data-group-join-sent]", "");
    const r = await timed(bob, { event: "click", trigger: "[data-group-join-submit]", done: '[role="option"]', text: name }, () => bob.locator("[data-group-join-submit]").click());
    joins.push(r.ms);
    joinSent.push((await sent) - r.epoch0);
    joinPending.push((await pending) - r.epoch0);
    // Split: the request reaching Alice's page, then Bob's core telling his page he is in.
    const asked = await eventAt(alice, "groupChanged", r.epoch0, 1000);
    const joinedAt = await eventAt(bob, "conversationAdded", r.epoch0, 1000);
    joinSplit.push({ toAdmin: asked - r.epoch0, toMember: joinedAt - r.epoch0 });
    if (i === 0) {
      const after = (page) => page.evaluate((t) => (window.__coreEvents ?? []).filter((e) => e.t >= t).map((e) => `${e.t - t}:${e.type}`).slice(0, 40), r.epoch0);
      out.joinTimeline = { alice: await after(alice), bob: await after(bob) };
    }
    joinTasks.push(r.tasks);
    if (await join.isVisible().catch(() => false)) await join.getByRole("button", { name: /Close|Cancel/ }).first().click();
    await bob.waitForTimeout(300);
  }
  out.joinByLink = summary(joins, joinTasks);
  // Submit to the sheet saying the request left (Bob's pending state).
  out.joinRequestSent = summary(joinSent, []);
  out.joinPendingShown = summary(joinPending, []);
  // First groupChanged event at the admin's page, and conversationAdded at the member's, after Bob's submit.
  out.joinSplit = { toAdminMedian: Math.round(median(joinSplit.map((j) => j.toAdmin).filter(Number.isFinite))), toMemberMedian: Math.round(median(joinSplit.map((j) => j.toMember).filter(Number.isFinite))), runs: joinSplit };
  return out;
}

const problems = [];
const foreign = [];
try {
  const clientConfig = await startLocal();
  const allowedHosts = hostsOf([APP_URL, clientConfig.guichetUrl, clientConfig.posteRpcUrl, clientConfig.posteFeedUrl, clientConfig.vitrineUrl]);
  const chrome = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  browsers.push(chrome);
  const suffix = tag.slice(0, 6);
  const alice = await openProfile(chrome, "alice", problems, allowedHosts, foreign);
  const bob = await openProfile(chrome, "bob", problems, allowedHosts, foreign);
  await register(alice, `alice${suffix}`, "alice flows password 1", "Alice");
  await register(bob, `bob${suffix}`, "bob flows password 1", "Bob");
  await connectContacts(alice, bob);
  check("Alice and Bob are connected", true);

  if (process.env.QXP_E2E_SKIP_MEDIA !== "1" && !PERF) await sharedMedia(alice, bob);
  if (SHOTS) await screens(alice);
  // The timings run on accounts that downloaded nothing: after the photos,
  // Bob's join requests are refused "unavailable" for minutes (tokens).
  if (process.env.QXP_E2E_SKIP_PHOTOS !== "1" && !PERF) await photos(alice, bob);
  if (SHOTS && process.env.QXP_E2E_SKIP_MEDIA !== "1") await sharedMediaStates(alice, bob);
  if (SHOTS && process.env.QXP_E2E_SKIP_MEDIA !== "1") await sharedMediaFrench(bob);
  if (PERF) {
    await bob.getByRole("button", { name: /^Chats/ }).first().click();
    await bob.getByRole("option", { name: /Alice|\(no name\)/ }).first().click();
    await alice.getByRole("option", { name: /Bob/ }).first().click();
    const numbers = await timings(alice, bob);
    console.log(JSON.stringify(numbers, null, 2));
    if (process.env.QXP_E2E_PERF_OUT) writeFileSync(process.env.QXP_E2E_PERF_OUT, JSON.stringify(numbers, null, 2));
  }
  if (a11y.audits) {
    check(`shared media: axe finds nothing, any impact, in ${a11y.audits} audited states`, a11y.violations.length === 0, summarize(a11y.violations).slice(0, 8).join(" | "));
    check("shared media: no control under 24 x 24 px (WCAG 2.5.8)", a11y.smallTargets.length === 0, [...new Set(a11y.smallTargets.map((t) => `${t.screen} ${t.control} "${t.name}" ${t.size}`))].slice(0, 8).join(" | "));
  }
  check("no page asked any host but the server under test", foreign.length === 0, describeForeign(foreign));
  check("no page error or console error", problems.length === 0, problems.slice(0, 5).join(" | "));
} catch (error) {
  check("scenario ran to the end", false, error instanceof Error ? (error.stack ?? error.message) : String(error));
  if (problems.length) console.log(`page problems:\n${problems.slice(0, 20).join("\n")}`);
  for (const context of browsers.flatMap((b) => b.contexts())) {
    for (const page of context.pages()) {
      const d = await page.evaluate(() => window.__qxp2Diagnostics?.()).catch(() => null);
      if (d?.core) console.log(`diagnostics: feed ${JSON.stringify(d.core.feedCounts)} lastError ${d.core.lastError ?? "-"} drops ${JSON.stringify(Object.fromEntries(Object.entries(d.core.drops).filter(([, n]) => n > 0)))} loop ${JSON.stringify(d.loop)}`);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `fail-${Date.now()}.png`) }).catch(() => undefined);
    }
  }
} finally {
  await cleanup();
}
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
