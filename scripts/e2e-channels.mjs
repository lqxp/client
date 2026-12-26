#!/usr/bin/env node
/**
 * End-to-end test of user-created public channels in the web client
 * against the real server (`qxp serve`, real PostgreSQL) with two headless
 * browsers, no mock:
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   CHROMIUM=…/chrome node scripts/e2e-channels.mjs     (after `bun run build`)
 *
 * Alice creates a channel and copies its link; Bob follows it by the link and
 * reads her post; he has no composer. Bob makes a moderator key, Alice adds
 * it, Bob posts and Alice sees it. Alice removes Bob's post and Bob sees it
 * removed. Alice revokes Bob: his composer goes away. Alice saves the root key
 * file. Bob unfollows. A third creation in one day is refused. axe runs on
 * every channel screen; no page may ask any host but the server under test.
 *
 * QXP_E2E_DIST=<dir> serves another build than dist/.
 *
 * QXP_E2E_CHANNEL_SCREENS=<dir> saves the channel screens there as
 * channels-<state>-<phone|desktop>-<light|dark>.png (390x844 and 1440x900).
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize, extname } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { describeForeign, guardForeignRequests, hostsOf } from "./foreign-requests.mjs";
import { saveWords, signUp } from "./e2e-arrival.mjs";

const BIN = process.env.QXP_BIN;
const PG = process.env.QXP_TEST_POSTGRES_URL;
const SCREENS = process.env.QXP_E2E_CHANNEL_SCREENS || "";
const DIST = process.env.QXP_E2E_DIST ? `${process.env.QXP_E2E_DIST.replace(/\/+$/, "")}/` : new URL("../dist/", import.meta.url).pathname;
if (!BIN || !existsSync(BIN)) fail("QXP_BIN must point to the qxp binary");
if (!PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
if (!existsSync(join(DIST, "index.html"))) fail("dist/ missing: run `bun run build` first");
const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");


function fail(message) {
  console.error(`e2e-channels: ${message}`);
  process.exit(1);
}

const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const tag = randomBytes(4).toString("hex");
const DB = `e2echan_${tag}`;
const ROLE_PREFIX = `e2echan${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-channels-"));
const ADMIN_KEY = join(work, "admin.key");
const PORT = 21200 + Math.floor(Math.random() * 300);
const VITRINE_PORT = PORT + 400;
const WEB_PORT = PORT + 800;
const ADMIN_PORT = PORT + 1200;
const ADMIN_ORIGIN = `http://127.0.0.1:${ADMIN_PORT}`;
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

function psql(sql, database = null) {
  const url = new URL(PG);
  if (database) url.pathname = `/${database}`;
  return new Promise((resolve, reject) => {
    const p = spawn("psql", [url.toString(), "-qc", sql], { stdio: ["ignore", "ignore", "pipe"] });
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
    `connect-src 'self' ws://127.0.0.1:${PORT} http://127.0.0.1:${PORT} http://127.0.0.1:${VITRINE_PORT} ${ADMIN_ORIGIN}`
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

/** `qxp serve` on the work directory; resolves once it listens. */
async function startPlanes() {
  const start = planesLog.length;
  planes = spawn(BIN, ["serve", "--config", join(work, "planes.toml"), "--listen", `127.0.0.1:${PORT}`, "--vitrine-listen", `127.0.0.1:${VITRINE_PORT}`, "--admin-listen", `127.0.0.1:${ADMIN_PORT}`], {
    stdio: ["ignore", "pipe", "pipe"],
    cwd: work,
    env: { ...process.env, RUST_LOG: "info" }
  });
  const append = (d) => (planesLog += d);
  planes.stdout.on("data", append);
  planes.stderr.on("data", append);
  await waitFor(() => planesLog.slice(start).includes("planes listening"), "planes start", 300000);
}

/** Stops the planes we started (by their own process) and starts them again, as an operator restart. */
async function restartPlanes() {
  const old = planes;
  const exited = new Promise((resolve) => old.once("exit", resolve));
  old.kill("SIGTERM");
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 30000))]);
  await startPlanes();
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
  // The admin listener needs an operator key to start.
  const adminKey = (await run(["admin", "keygen", "--key-file", ADMIN_KEY])).trim();
  writeFileSync(
    join(work, "planes.toml"),
    [
      `key_dir = "${keyDir}"`,
      ...PLANES.map((plane) => `${plane}_db = "${roleUrl(plane)}"`),
      `vitrine_url = "http://127.0.0.1:${VITRINE_PORT}"`,
      `issuer = "guichet.e2e.test"`,
      `origin = "poste.e2e.test"`,
      `allowed_origins = ["${WEB_ORIGIN}"]`,
      `checkpoint_interval_ms = 200`,
      `checkpoint_heartbeat_ms = 1000`,
      `admin_keys = ["${adminKey}"]`
    ].join("\n")
  );
  await startPlanes();
  const clientJson = await run([
    "client-config", "--config", join(work, "planes.toml"), "--ws-base", `ws://127.0.0.1:${PORT}`, "--vitrine-base", `http://127.0.0.1:${VITRINE_PORT}`, "--invite-base", `${APP_URL}#/join?invite=`
  ]);
  const clientConfig = JSON.parse(clientJson);
  writeFileSync(join(work, "client-config.json"), clientJson);
  const signedPath = join(work, "signed-1.bin");
  const signed = await run(["sign-config", "--config", join(work, "planes.toml"), "--client-config", join(work, "client-config.json"), "--seq", "1", "--out", signedPath]);
  if (!/signed configuration 1 logged/.test(signed)) throw new Error(signed);
  await waitCosigned(clientConfig);
  const { inviteBase: _unused, ...qxp2 } = clientConfig;
  runtimeDocument = JSON.stringify({ schema: 1, qxp2: { enabled: true, ...qxp2, signedConfig: readFileSync(signedPath).toString("base64") } });
  web = serveDist();
  return clientConfig;
}

async function waitCosigned(config) {
  const base = config.vitrineUrl.replace(/\/+$/, "");
  const logged = (await (await fetch(`${base}/head`)).json()).tree_size;
  await waitFor(async () => (await (await fetch(`${base}/head?cosigned=${config.witnessThreshold}`)).json()).tree_size >= logged, "a cosigned log head", 30000);
}

async function register(page, login, password, name) {
  await signUp(page, login, password, name);
  const words = await saveWords(page);
  await page.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
  return words;
}

async function axeOn(page, selector, screen, violations) {
  // A sheet that just closed still fades its scrim over the screen; colours
  // are read once the finite transitions are over (5 s at most).
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
      new Promise((resolve) => setTimeout(resolve, 5000))
    ])
  );
  if (!(await page.evaluate(() => "axe" in window))) await page.evaluate(AXE_SOURCE);
  const found = await page.evaluate(
    async (sel) => {
      const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];
      const results = await window.axe.run({ include: [sel] }, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"], preload: false });
      // What covers an obscured target: the topmost element at points across it.
      const covers = (target) => {
        const el = document.querySelector(target);
        if (!el) return "";
        const r = el.getBoundingClientRect();
        const seen = new Set();
        for (let x = r.left + 1; x < r.right; x += 4) for (let y = r.top + 1; y < r.bottom; y += 4) {
          const top = document.elementFromPoint(x, y);
          if (top && top !== el && !el.contains(top)) seen.add(`${top.tagName.toLowerCase()}.${String(top.className).trim().split(/\s+/).join(".")}`);
        }
        return [...seen].join(", ");
      };
      return results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => `${n.target.join(" ")} (${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 200)})${v.id === "target-size" ? ` under: ${covers(n.target.join(" "))}` : ""}`) }));
    },
    selector
  );
  for (const v of found) violations.push({ screen, ...v });
}

async function openProfile(browser, name, problems, allowedHosts, foreign, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ locale: "en-US", viewport });
  await guardForeignRequests(context, allowedHosts, name, foreign);
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) problems.push(`${name} console: ${m.text()}`);
  });
  await page.goto(`${APP_URL}#/`);
  return page;
}

/** The sheet whose title is `title` (a dialog on wide windows, a bottom sheet on phones). */
function sheet(page, title) {
  return page.getByRole("dialog", { name: title }).or(page.getByRole("alertdialog", { name: title }));
}

async function closeSheet(page, title) {
  await sheet(page, title).getByRole("button", { name: "Close" }).click();
  await sheet(page, title).waitFor({ state: "detached", timeout: 30000 });
}

async function say(page, text) {
  const box = page.locator('textarea[name="message"]');
  await box.fill(text);
  await box.press("Enter");
}

async function bubble(page, text, timeout = 120000) {
  const found = page.locator(".bubble", { hasText: text }).first();
  await found.waitFor({ timeout });
  return found;
}
async function shoot(page, name) {
  if (!SCREENS) return;
  mkdirSync(SCREENS, { recursive: true });
  const size = page.viewportSize() ?? { width: 1440, height: 900 };
  for (const [device, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.screenshot({ path: join(SCREENS, `${name}-${device}-${scheme}.png`) });
    }
  }
  await page.setViewportSize(size);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
}

/** Screens of one state, `prepare` run again at each size and theme (a snackbar or a pending call must be on screen at the shot). */
async function shootEach(page, name, prepare) {
  if (!SCREENS) return;
  mkdirSync(SCREENS, { recursive: true });
  const size = page.viewportSize() ?? { width: 1440, height: 900 };
  for (const [device, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await prepare();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.screenshot({ path: join(SCREENS, `${name}-${device}-${scheme}.png`) });
    }
  }
  await page.setViewportSize(size);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
}

/** The channels, under Kêr: the rail's button on wide windows, the bar's on phones. */
async function openChannels(page) {
  await page.getByRole("button", { name: "Kêr", exact: true }).click();
  await page.locator("[data-channel-new]").waitFor({ timeout: 30000 });
}

async function openNewChannel(page) {
  await page.locator("[data-channel-new]").click();
  await sheet(page, "New channel").waitFor({ timeout: 30000 });
}

/** An action of a menu (wide windows) or of an action sheet (phones). */
function pickAction(page, name) {
  return page.locator("[role=menuitem], .m3-list-item__main", { hasText: name }).filter({ visible: true }).first().click();
}

/** The channel screen's header menu, then the entry named `item`. */
async function channelMenu(page, item) {
  await page.locator("[data-channel] [data-channel-menu]").click();
  await pickAction(page, item);
}

/** The header's Back button shows only where the list and the channel share one pane. */
async function backToList(page) {
  const back = page.locator("[data-channel] .conversation-header__back");
  if (await back.isVisible()) await back.click();
}

const composer = (page) => page.locator('[data-channel] textarea[name="message"]');

async function post(page, text) {
  const box = composer(page);
  await box.fill(text);
  await box.press("Enter");
}

async function channelPost(page, text, timeout = 120000) {
  const found = page.locator("[data-channel-post]", { hasText: text }).first();
  await found.waitFor({ timeout });
  return found;
}

const problems = [];
const foreign = [];
const violations = [];
try {
  const clientConfig = await startLocal();
  check("the client configuration offers user channels", Boolean(clientConfig.userChannels), JSON.stringify(clientConfig.userChannels ?? null));
  const allowedHosts = hostsOf([APP_URL, ADMIN_ORIGIN, clientConfig.guichetUrl, clientConfig.posteRpcUrl, clientConfig.posteFeedUrl, clientConfig.vitrineUrl]);
  const chrome = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  browsers.push(chrome);
  const suffix = tag.slice(0, 6);
  const alice = await openProfile(chrome, "alice", problems, allowedHosts, foreign);
  const bob = await openProfile(chrome, "bob", problems, allowedHosts, foreign);
  for (const page of [alice, bob]) await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: WEB_ORIGIN });
  await register(alice, `alice${suffix}`, "alice channel password 1", "Alice");
  await register(bob, `bob${suffix}`, "bob channel password 1", "Bob login name");

  // Nothing followed yet.
  await openChannels(alice);
  await alice.locator("[data-channel-list-empty]").waitFor({ timeout: 30000 });
  check("with no channel the list says so and offers New channel", true);
  await axeOn(alice, ".app-frame__list", "channels empty", violations);
  await shoot(alice, "channels-empty");

  // Alice creates a channel.
  await openNewChannel(alice);
  await axeOn(alice, "[role=dialog]", "new channel", violations);
  await shoot(alice, "channels-new");
  await alice.locator("[data-channel-follow-open]").click();
  await sheet(alice, "Follow a channel").waitFor();
  await axeOn(alice, "[role=dialog]", "follow a channel", violations);
  await shoot(alice, "channels-follow");
  await alice.locator("[data-channel-link]").fill("https://qx.example/#/join");
  await alice.locator("[data-channel-follow-submit]").click();
  await alice.getByRole("alert").filter({ hasText: "That is not a channel link." }).waitFor();
  await shoot(alice, "channels-follow-error");
  await alice.getByRole("button", { name: "Back" }).click();
  await alice.locator("[data-channel-create-open]").click();
  await sheet(alice, "Create a channel").waitFor();
  await alice.locator("[data-channel-name]").fill("Birdwatchers");
  await alice.locator("[data-channel-description]").fill("Sightings from the north marsh, posted by the club.");
  await axeOn(alice, "[role=dialog]", "create a channel", violations);
  await shoot(alice, "channels-create");
  await alice.locator("[data-channel-create-submit]").click();
  await alice.locator("[data-channel] .conversation-header", { hasText: "Birdwatchers" }).waitFor({ timeout: 180000 });
  check("Alice created the channel and it opened", true);
  check("the owner sees the Owner chip", (await alice.locator("[data-channel] [data-channel-role]").innerText()) === "Owner");
  await composer(alice).waitFor({ timeout: 60000 });
  check("the owner has a composer, not the read-only bar", (await alice.locator("[data-channel-readonly]").count()) === 0);
  check("the public notice stays: anyone can read it, including the server", (await alice.locator("[data-channel-public-notice]").innerText()).includes("Anyone can read it, including the server operator"));
  await alice.locator("[data-channel-note]").getByText("Birdwatchers is ready").waitFor({ timeout: 10000 }).catch(() => check("the success snackbar names the channel", false));
  await shootEach(alice, "channels-created-snackbar", async () => {
    await alice.locator("[data-channel] [data-channel-menu]").click();
    await pickAction(alice, "Copy link");
    await alice.locator("[data-channel-note]").getByText("Link copied.").waitFor({ timeout: 10000 });
  });

  // The link: copied from the menu, in the shape the core writes.
  await channelMenu(alice, "Copy link");
  await alice.locator("[data-channel-note]").getByText("Link copied.").waitFor({ timeout: 10000 });
  const link = (await alice.evaluate(() => navigator.clipboard.readText())).trim();
  check("the copied link names the channel in its fragment", /\/ch\/#channel=[A-Za-z0-9_-]{43}$/.test(link), link);

  await post(alice, "The marsh is open again.");
  await channelPost(alice, "The marsh is open again.");
  check("the owner's post shows once the head is witnessed", true);
  await axeOn(alice, "[data-channel]", "channel as owner", violations);
  await shoot(alice, "channels-owner");
  // A long post: the limit is the one of every message, 1024 bytes.
  const long = `${"Long migration notes, one line after another. ".repeat(22)}End.`.slice(0, 1000);
  await post(alice, long);
  await channelPost(alice, "Long migration notes");
  await shoot(alice, "channels-long-post");

  // Bob follows it by the link.
  await openChannels(bob);
  await openNewChannel(bob);
  await bob.locator("[data-channel-follow-open]").click();
  await bob.locator("[data-channel-link]").fill(link);
  await bob.locator("[data-channel-follow-submit]").click();
  await bob.locator("[data-channel] .conversation-header", { hasText: "Birdwatchers" }).waitFor({ timeout: 120000 });
  await channelPost(bob, "The marsh is open again.");
  check("Bob follows the channel by its link and reads Alice's post", true);
  check("a follower has the read-only bar and no composer", (await bob.locator("[data-channel-readonly]").count()) === 1 && (await composer(bob).count()) === 0);
  check("a follower has no moderator chip and no post menu", (await bob.locator("[data-channel] [data-channel-role]").count()) === 0 && (await bob.locator("[data-post-menu]").count()) === 0);
  await axeOn(bob, "[data-channel]", "channel as follower", violations);
  await shoot(bob, "channels-follower");

  // Bob's moderator key, to Alice.
  await channelMenu(bob, "My moderator key");
  await sheet(bob, "My moderator key").waitFor();
  const modKey = await waitFor(async () => (await bob.locator("input[data-channel-key-value]").inputValue()) || null, "Bob's moderator key");
  check("a follower's moderator key is made on request", modKey.length > 100, `${modKey.length} characters`);
  await axeOn(bob, "[role=dialog]", "my moderator key", violations);
  await shoot(bob, "channels-key");
  await closeSheet(bob, "My moderator key");

  await channelMenu(alice, "Moderators");
  await sheet(alice, "Moderators").waitFor();
  await alice.locator("[data-moderator-key]").fill(modKey);
  await alice.locator("[data-moderator-name]").fill("Bob the scout");
  await axeOn(alice, "[role=dialog]", "moderators", violations);
  await shoot(alice, "channels-moderators");
  await alice.locator("[data-moderator-add]").click();
  await alice.locator("[data-moderator]", { hasText: "Bob the scout" }).waitFor({ timeout: 120000 });
  check("the owner adds the moderator by key and name", true);
  await closeSheet(alice, "Moderators");

  // Bob can post now.
  await composer(bob).waitFor({ timeout: 180000 });
  check("once certified, Bob has a composer", true);
  await post(bob, "Heron at the north hide.");
  await channelPost(alice, "Heron at the north hide.");
  const bobPost = await channelPost(bob, "Heron at the north hide.");
  check("Bob's post reaches Alice, under the name Alice gave him", (await (await channelPost(alice, "Heron at the north hide.")).innerText()).includes("Bob the scout"));
  check("Bob can remove his own post, not Alice's", (await bobPost.locator("[data-post-menu]").count()) === 1 && (await bob.locator("[data-channel-post]", { hasText: "The marsh is open again." }).locator("[data-post-menu]").count()) === 0);

  // Alice removes Bob's post.
  const bobsForAlice = await channelPost(alice, "Heron at the north hide.");
  await bobsForAlice.locator("[data-post-menu]").click();
  await pickAction(alice, "Remove post");
  await sheet(alice, "Remove post").waitFor();
  await axeOn(alice, "[role=alertdialog]", "remove a post", violations);
  await shoot(alice, "channels-retract");
  await alice.locator("[data-channel-confirm-yes]").click();
  await sheet(alice, "Remove post").waitFor({ state: "detached", timeout: 120000 });
  await bob.locator("[data-channel-post] .bubble--deleted", { hasText: "Removed by the channel owner" }).waitFor({ timeout: 180000 });
  check("the owner removes a moderator's post and the follower sees it removed", true);

  // Alice revokes Bob.
  await channelMenu(alice, "Moderators");
  await sheet(alice, "Moderators").waitFor();
  await alice.locator('[data-moderator-revoke="Bob the scout"]').click();
  await alice.locator("[data-channel-confirm]").waitFor();
  await axeOn(alice, "[role=dialog]", "revoke a moderator", violations);
  await shoot(alice, "channels-revoke");
  await alice.locator("[data-channel-confirm-yes]").click();
  await alice.locator("[data-moderator]", { hasText: "Bob the scout" }).locator("[data-moderator-revoked]").waitFor({ timeout: 120000 });
  check("the owner revokes the moderator: the list says Revoked", true);
  await closeSheet(alice, "Moderators");
  await composer(bob).waitFor({ state: "detached", timeout: 180000 });
  check("the revoked moderator's composer is gone", (await bob.locator("[data-channel-readonly]").count()) === 1);

  // Alice saves the root key as a file.
  await channelMenu(alice, "Save root key");
  await sheet(alice, "Save the root key").waitFor();
  await alice.locator("[data-channel-root-passphrase]").fill("short");
  await alice.locator("[data-channel-root-save]").click();
  await alice.getByRole("alert").filter({ hasText: "Use at least 12 characters." }).waitFor();
  check("a short passphrase is refused before anything is saved", true);
  await axeOn(alice, "[role=dialog]", "save the root key", violations);
  await shoot(alice, "channels-root-key");
  await alice.locator("[data-channel-root-passphrase]").fill("marsh heron passphrase");
  const [download] = await Promise.all([alice.waitForEvent("download", { timeout: 60000 }), alice.locator("[data-channel-root-save]").click()]);
  const saved = statSync(await download.path());
  check("the root key file is downloaded and not empty", saved.size > 0, `${download.suggestedFilename()}, ${saved.size} bytes`);

  // Bob unfollows, in a sheet.
  await channelMenu(bob, "Unfollow");
  await sheet(bob, "Unfollow").waitFor();
  await axeOn(bob, "[role=alertdialog]", "unfollow", violations);
  await shoot(bob, "channels-unfollow");
  await bob.locator("[data-channel-confirm-yes]").click();
  await bob.locator("[data-channel-list-empty]").waitFor({ timeout: 60000 });
  check("Bob unfollows and his list is empty again", (await bob.locator("[data-channel-row]").count()) === 0);

  // Alice's list: the owned channel, with its chips.
  await backToList(alice);
  await alice.locator("[data-channel-row]", { hasText: "Birdwatchers" }).waitFor({ timeout: 30000 });
  check("the list shows the owned channel with its role", (await alice.locator("[data-channel-row] [data-channel-role]").innerText()) === "Owner");
  await axeOn(alice, ".app-frame__list", "channels list", violations);
  await shoot(alice, "channels-list");

  // A second channel is the second creation of the day; the third is refused.
  await openNewChannel(alice);
  await alice.locator("[data-channel-create-open]").click();
  await alice.locator("[data-channel-name]").fill("Night walks");
  await alice.locator("[data-channel-description]").fill("Walks after dark.");
  await alice.getByRole("switch").check();
  await alice.locator("[data-channel-create-submit]").click();
  await alice.locator("[data-channel] .conversation-header", { hasText: "Night walks" }).waitFor({ timeout: 180000 });
  check("a second channel can be created, listed on the server", true);
  await backToList(alice);
  await openNewChannel(alice);
  await alice.locator("[data-channel-create-open]").click();
  await alice.locator("[data-channel-name]").fill("One too many");
  await alice.locator("[data-channel-description]").fill("A third channel today.");
  await alice.locator("[data-channel-create-submit]").click();
  await alice.getByRole("alert").filter({ hasText: "You can create two channels a day. Try again tomorrow." }).waitFor({ timeout: 180000 });
  check("a third creation in one day is refused with its own words", true);
  await axeOn(alice, "[role=dialog]", "no creation left", violations);
  await shoot(alice, "channels-forbidden");

  // Offline: the call waits, then says why it failed.
  await alice.locator("[data-channel-name]").fill("Offline try");
  await alice.context().setOffline(true);
  await alice.locator("[data-channel-create-submit]").click();
  await shootEach(alice, "channels-in-progress", async () => {
    await alice.locator("[data-channel-pending]").waitFor({ timeout: 10000 }).catch(() => undefined);
  });
  await alice.getByRole("alert").waitFor({ timeout: 120000 }).catch(() => undefined);
  await shoot(alice, "channels-offline");
  await alice.context().setOffline(false);

  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  check("axe: no WCAG 2.2 A/AA issue on the channel screens", violations.length === 0, violations.map((v) => `${v.impact} ${v.id} @ ${v.screen}: ${v.nodes.slice(0, 3).join(" | ")}`).join("; "));
  check("axe: nothing serious or critical", blocking.length === 0);
  check("no page asked any host but the server under test", foreign.length === 0, describeForeign(foreign));
  check("no page error or console error", problems.length === 0, problems.slice(0, 5).join(" | "));
} catch (error) {
  check("scenario ran to the end", false, error instanceof Error ? error.stack ?? error.message : String(error));
  if (problems.length) console.log(`page problems:\n${problems.slice(0, 20).join("\n")}`);
  for (const context of browsers.flatMap((b) => b.contexts())) {
    for (const page of context.pages()) {
      if (process.env.QXP_E2E_FAIL_SHOTS) await page.screenshot({ path: join(process.env.QXP_E2E_FAIL_SHOTS, `fail-${Date.now()}.png`) }).catch(() => undefined);
      const d = await page.evaluate(() => window.__qxp2Diagnostics?.()).catch(() => null);
      if (d?.core) console.log(`diagnostics: channel ${JSON.stringify(d.core.channel)} lastError ${d.core.lastError ?? "-"} loop ${JSON.stringify(d.loop)}`);
    }
  }
} finally {
  await cleanup();
}
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
