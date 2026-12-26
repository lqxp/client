#!/usr/bin/env node
/**
 * End-to-end test of groups in the web client against the real server
 * (`qxp serve`, real PostgreSQL) with three headless browsers, no mock:
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   CHROMIUM=…/chrome node scripts/e2e-groups.mjs     (full-scope build, see below)
 *
 * Alice creates a group and an invite link with approval; Bob and Carol
 * ask to join under names only the group sees, Alice accepts both; the
 * open links list counts the uses and a second link is revoked. They
 * chat; Alice mentions Bob (his chat row shows the @ badge); Alice posts a
 * poll that Bob and Carol vote on and every member sees the same tally;
 * Carol replies to Alice, Bob reacts, Carol edits her reply and deletes it
 * for everyone (members' own changes); Alice sets the group's description
 * and image (Bob may not, and sees them); Alice deletes one of Bob's
 * messages as a moderator; Alice removes Carol,
 * who can no longer post, and the admin log lists it. Then, one to one,
 * Alice deletes a message for everyone and Bob sees "Message deleted";
 * Alice's profile editor keeps what she saves, and her pronouns, about and
 * picture reach Bob (the operator's profile delay is set to 2 s here);
 * Alice changes her contact key and Bob is told; Dave, granted a badge
 * by the operator from the web admin section, logs in on a new device, gets his name back from his
 * backup (Carol then sees it), shows the badge to Carol and hides it again, joins the group and shows it to the members, and the
 * operator revokes it. Bob and Alice compare the group's safety words and Bob marks Alice verified. The join sheet
 * previews the link's group (a changed link previews nothing), Alice accepts both requests at once, searches the member list and turns
 * the group's calls off (Bob sees the switch off, read only), then on for admins only (Bob sees it, read only); Bob's own row says where his badges are.
 * fingerprint: Alice and Bob read the same 6 member-list words; once Carol is removed the words change, the same on both sides. axe runs on every group
 * screen; no page may ask any host but the server under test.
 *
 * The badge flows need the hidden features: it serves dist-full/, a build
 * with VITE_QXP_FULL_SCOPE=1 (`bun run test:e2e-groups` makes it).
 * QXP_E2E_DIST=<dir> serves another full-scope build.
 *
 * QXP_E2E_GROUP_SCREENS=<dir> saves the group screens there, desktop
 * (1440x900) and phone (390x844), light and dark.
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
import { saveWords, signIn, signUp } from "./e2e-arrival.mjs";

const BIN = process.env.QXP_BIN;
const PG = process.env.QXP_TEST_POSTGRES_URL;
const SCREENS = process.env.QXP_E2E_GROUP_SCREENS || "";
const DIST = process.env.QXP_E2E_DIST ? `${process.env.QXP_E2E_DIST.replace(/\/+$/, "")}/` : new URL("../dist-full/", import.meta.url).pathname;
if (!BIN || !existsSync(BIN)) fail("QXP_BIN must point to the qxp binary");
if (!PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
if (!existsSync(join(DIST, "index.html"))) fail("dist-full/ missing: run `bun run test:e2e-groups`");
const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

const DAVE_LOGIN = `dave${randomBytes(3).toString("hex")}`;
const DAVE_PASSWORD = "dave long password";

function fail(message) {
  console.error(`e2e-groups: ${message}`);
  process.exit(1);
}

const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const tag = randomBytes(4).toString("hex");
const DB = `e2egroup_${tag}`;
const ROLE_PREFIX = `e2egroup${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-groups-"));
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

/**
 * The client configuration with a profile delay of 0 to 2 s, edited as text:
 * a JSON.parse round trip would round its u64 fields past 2^53.
 */
function withProfileDelay(json) {
  if (!json.trimStart().startsWith("{") || json.includes('"profileDelayMs"')) throw new Error("unexpected client configuration");
  return json.replace("{", '{"profileDelayMs":[0,2000],');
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
    `connect-src 'self' ws://127.0.0.1:${PORT} http://127.0.0.1:${VITRINE_PORT} ${ADMIN_ORIGIN}`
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
  // The operator key of the admin listener: badges are granted in the web
  // admin section with it.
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
  // The operator's profile delay (default 0 to 30 minutes, drawn per
  // contact) set to 0 to 2 s: the profile messages arrive within the run.
  writeFileSync(join(work, "client-config.json"), withProfileDelay(clientJson));
  const signedPath = join(work, "signed-1.bin");
  const signed = await run(["sign-config", "--config", join(work, "planes.toml"), "--client-config", join(work, "client-config.json"), "--seq", "1", "--out", signedPath]);
  if (!/signed configuration 1 logged/.test(signed)) throw new Error(signed);
  await waitCosigned(clientConfig);
  // The server's badge catalogue: only a catalogue badge can be granted.
  await run(["admin", "request", "--key-file", ADMIN_KEY, "--url", ADMIN_ORIGIN, "--method", "POST", "--path", "/admin/v1/badges", "--body", '{"badge":"early","kind":"expression"}']);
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

async function connectContacts(alice, bob, bobName, aliceName) {
  await alice.getByRole("button", { name: "New chat" }).click();
  await alice.getByRole("menuitem", { name: "Add someone" }).click();
  await alice.locator("[data-add-show]").click();
  const input = alice.locator("input[data-invite-link]");
  const link = await waitFor(async () => (await input.count()) && input.inputValue(), "invitation link");
  await alice.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await bob.goto(link);
  await bob.getByRole("dialog").getByRole("button", { name: "Accept" }).click();
  await alice.getByRole("option", { name: new RegExp(bobName) }).click({ timeout: 120000 });
  await bob.getByRole("option", { name: new RegExp(`${aliceName}|\\(no name\\)`) }).first().click({ timeout: 120000 });
  // Type only once the chat is on screen: the previous chat's composer is still there during the pane change.
  await alice.locator(".conversation-header", { hasText: bobName }).waitFor({ timeout: 30000 });
  await bob.locator('.conversation-header:not([data-group-header])').waitFor({ timeout: 30000 });
  // One message each way: both sides then hold the conversation as active.
  for (const [page, text] of [[bob, "hello from bob"], [alice, "hello from alice"]]) {
    const box = page.locator('textarea[name="message"]');
    await box.fill(text);
    await box.press("Enter");
  }
  await alice.locator(".bubble__text", { hasText: "hello from bob" }).waitFor({ timeout: 120000 });
  await bob.locator(".bubble__text", { hasText: "hello from alice" }).waitFor({ timeout: 120000 });
}

/** axe on one part of the page (the rest of the old screens is audited elsewhere). */
/** Pictures of the admin badge UI (QXP_E2E_SHOTS: a directory). */
async function shot(page, name) {
  if (process.env.QXP_E2E_SHOTS) await page.screenshot({ path: join(process.env.QXP_E2E_SHOTS, `${name}.png`) });
}

/**
 * Opens Settings > Server admin > Badges with the operator key and
 * the account-badges sheet; `connected`: the key was given before.
 */
async function openAdminBadges(page, violations, connected = false) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  if (!connected) {
    await page.locator('[data-settings-section="about"]').click();
    await page.locator('[data-subject="dev"]').click();
    await page.locator('[data-row="AB10"]').getByRole("switch").check();
  }
  await page.locator('[data-settings-section="admin"]').click();
  if (!connected) {
    await page.locator('input[name="adminUrl"]').fill(ADMIN_ORIGIN);
    await page.locator('input[name="adminKey"]').fill(readFileSync(ADMIN_KEY).toString("base64"));
    await shot(page, "web-admin-connect");
    await axeOn(page, "[data-admin-connect]", "admin connect", violations);
    await page.locator("[data-admin-connect-submit]").click();
  }
  await page.locator('[data-admin-tab="badges"]').click();
  await page.locator('[data-admin-catalogue="early"]').waitFor({ timeout: 30000 });
  await page.locator("[data-admin-account-badges-open]").click();
  return page.locator("[data-admin-account-badges]");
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
  return page.getByRole("dialog", { name: title });
}

async function closeSheet(page, title) {
  await sheet(page, title).getByRole("button", { name: "Close" }).click();
  await sheet(page, title).waitFor({ state: "detached", timeout: 30000 });
}

async function openGroup(page, name) {
  await page.getByRole("option", { name: new RegExp(name) }).click({ timeout: 120000 });
  await page.locator("[data-group-header]").waitFor({ timeout: 60000 });
}

/**
 * Opens or closes the group's info (its page). The
 * screenshots resize the window, which can leave the sheet's state behind
 * what shows: toggle until it matches.
 */
async function toggleInfo(page, open) {
  // Let a sheet that the resize is closing finish first.
  await page.waitForTimeout(1500);
  await waitFor(async () => {
    if ((await page.locator("[data-group-info]").isVisible()) === open) return true;
    if (open) await page.locator("[data-group-header]").getByRole("button", { name: "Info" }).click({ timeout: 5000 });
    else await page.keyboard.press("Escape");
    await page.waitForTimeout(1500);
    return (await page.locator("[data-group-info]").isVisible()) === open;
  }, open ? "the group info open" : "the group info closed", 30000);
}

/** Opens the group's page at one of its subjects. */
async function subject(page, name) {
  await groupInfo(page);
  await page.locator(`[data-subject=${name}]`).click();
  const pane = page.locator(`[data-group-subject=${name}]`);
  await pane.waitFor({ timeout: 30000 });
  return pane;
}

/** Opens the group's info. A closed sheet may keep its content in the page, hidden: only a visible one is open. */
async function groupInfo(page) {
  await toggleInfo(page, true);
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

/** A 600 x 600 PNG drawn in the page: the avatar editor crops and re-encodes it. */
async function squarePng(page) {
  const data = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(600, 600);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#2090ea";
    ctx.fillRect(0, 0, 600, 600);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(150, 150, 300, 300);
    const blob = await canvas.convertToBlob({ type: "image/png" });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return Buffer.from(data);
}

async function shoot(page, name, fr = "") {
  if (!SCREENS) return;
  mkdirSync(SCREENS, { recursive: true });
  const size = page.viewportSize() ?? { width: 1440, height: 900 };
  for (const [device, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.screenshot({ path: join(SCREENS, `${name}-${device}-${scheme}${fr}-web.png`) });
    }
  }
  await page.setViewportSize(size);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
}

const problems = [];
const foreign = [];
const violations = [];
try {
  const clientConfig = await startLocal();
  const allowedHosts = hostsOf([APP_URL, ADMIN_ORIGIN, clientConfig.guichetUrl, clientConfig.posteRpcUrl, clientConfig.posteFeedUrl, clientConfig.vitrineUrl]);
  const chrome = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  browsers.push(chrome);
  const suffix = tag.slice(0, 6);
  const alice = await openProfile(chrome, "alice", problems, allowedHosts, foreign);
  const bob = await openProfile(chrome, "bob", problems, allowedHosts, foreign);
  const carol = await openProfile(chrome, "carol", problems, allowedHosts, foreign);
  await register(alice, `alice${suffix}`, "alice group password 1", "Alice");
  await register(bob, `bob${suffix}`, "bob group password 1", "Bob login name");
  await register(carol, `carol${suffix}`, "carol group password 1", "Carol login name");

  // Alice creates the group from the invitation sheet.
  await alice.getByRole("button", { name: "New chat" }).click();
  await alice.getByRole("menuitem", { name: "New group" }).click();
  await alice.locator("[data-group-create]").waitFor();
  await axeOn(alice, "[data-group-create]", "new group", violations);
  await alice.getByLabel("Group name").fill("Hikers");
  await alice.locator("[data-group-create-submit]").click();
  await alice.locator("[data-group-header]", { hasText: "Hikers" }).waitFor({ timeout: 60000 });
  check("Alice created the group and is its only member", (await alice.locator("[data-group-header]").innerText()).includes("1 member"));

  async function inviteLink() {
    const invite = await subject(alice, "invite");
    // Two people use this link (a batch beyond its uses would refuse only the excess).
    await invite.getByRole("button", { name: "5", exact: true }).click();
    await alice.locator("[data-group-invite-create]").click();
    await alice.locator("[data-group-invite-link]").waitFor({ timeout: 60000 });
    const link = (await alice.locator("[data-group-invite-link]").inputValue()).trim();
    return link;
  }

  async function join(page, link, name, preview = false) {
    await page.goto(link);
    await sheet(page, "Join a group").waitFor({ timeout: 60000 });
    const card = page.locator("[data-group-join-preview]");
    await card.waitFor({ timeout: 60000 });
    const text = await card.innerText();
    check(`${name} sees the link's group before joining`, text.includes("Hikers") && text.includes("Classic") && text.includes("An admin accepts each request") && text.includes("Link works until"), text);
    if (preview) {
      await axeOn(page, "[role=dialog]", "join preview", violations);
      await shoot(page, "rest-join-preview");
    }
    await page.getByLabel("Your name in this group").fill(name);
    await page.locator("[data-group-join-submit]").click();
    await page.locator("[data-group-join-sent]").waitFor({ timeout: 120000 });
    await closeSheet(page, "Join a group");
  }

  async function acceptAll(names) {
    await alice.locator("[data-subject=requests]").waitFor({ timeout: 120000 });
    await subject(alice, "requests");
    for (const name of names) await alice.locator("[data-join-request]", { hasText: name }).waitFor({ timeout: 120000 });
    await axeOn(alice, "[data-group-info]", "requests", violations);
    await shoot(alice, "rest-requests-all");
    await alice.locator("[data-approve-all]").click();
    await waitFor(async () => (await alice.locator("[data-join-request]").count()) === 0, "every request answered", 120000);
  }

  async function accept(name) {
    await alice.locator("[data-subject=requests]").waitFor({ timeout: 120000 });
    await subject(alice, "requests");
    const request = alice.locator("[data-join-request]", { hasText: name });
    await request.waitFor({ timeout: 120000 });
    await request.getByRole("button", { name: `Accept ${name}` }).click();
    await request.waitFor({ state: "detached", timeout: 60000 });
  }

  const link = await inviteLink();
  check("the invite link is a group link with its secret in the fragment", /#\/join\?invite=group=[A-Za-z0-9_-]{43}$/.test(link), link);
  await axeOn(alice, "[data-group-info]", "invite", violations);
  await shoot(alice, "group-invite");
  // A link changed by one character opens no card: no preview, a calm error.
  // Not the last character: of its 6 bits only 4 carry the secret, and the
  // core refuses a set padding bit as invalid (a different message).
  {
    const at = link.length - 2;
    await carol.goto(`${link.slice(0, at)}${link[at] === "A" ? "B" : "A"}${link.slice(at + 1)}`);
    await sheet(carol, "Join a group").waitFor({ timeout: 60000 });
    await carol.locator("[role=dialog] [role=alert]", { hasText: "This invite no longer works" }).waitFor({ timeout: 60000 });
    check("a changed link previews nothing", (await carol.locator("[data-group-join-preview]").count()) === 0);
    await shoot(carol, "rest-join-dead");
    await closeSheet(carol, "Join a group");
  }
  await join(bob, link, "Bob", true);
  await join(carol, link, "Carol");
  await acceptAll(["Bob", "Carol"]);
  // The open links: this one counts its two uses; a second link is revoked.
  const rows = alice.locator("[data-invite-link-row]");
  await subject(alice, "invite");
  await waitFor(async () => (await rows.first().innerText()).includes("Used: 2 of 5"), "the link counts its uses", 60000);
  await alice.locator("[data-group-invite]").getByRole("button", { name: "1", exact: true }).click();
  await alice.locator("[data-group-invite-create]").click();
  await waitFor(async () => (await rows.count()) === 2, "the second link listed", 60000);
  await alice.locator("[data-group-invite-link]").blur();
  await shoot(alice, "core-group-links");
  await rows.nth(1).locator("[data-invite-revoke]").click();
  await waitFor(async () => (await rows.count()) === 1, "the revoked link leaves the list", 60000);
  check("the open links are listed with their uses and a revoked one leaves the list", (await alice.locator("[data-group-invite]").getByRole("status").innerText()).includes("Link revoked"));
  await axeOn(alice, "[data-group-info]", "invite with open links", violations);
  await toggleInfo(alice, false);
  await openGroup(bob, "Hikers");
  await carol.getByRole("option", { name: /Hikers/ }).waitFor({ timeout: 120000 });
  check("Bob and Carol were let in by Alice", true);
  await alice.locator("[data-group-header]", { hasText: "3 members" }).waitFor({ timeout: 120000 });
  check("the group counts three members", true);

  await say(bob, "hello hikers");
  await bubble(alice, "hello hikers");
  check("a message of Bob reaches Alice", true);
  check("the bubble names its author by the name chosen for the group", (await (await bubble(alice, "hello hikers")).innerText()).includes("Bob") || (await alice.locator(".msg", { hasText: "hello hikers" }).innerText()).includes("Bob"));

  // A mention of Carol, who has not opened the group: her row shows the @ badge.
  const box = alice.locator('textarea[name="message"]');
  await box.click();
  await box.pressSequentially("see you @Car");
  await alice.locator("[data-mention-option]", { hasText: "Carol" }).waitFor({ timeout: 30000 });
  await axeOn(alice, ".composer", "mention picker", violations);
  await box.press("Enter");
  check("picking a mention writes the member's group name", (await box.inputValue()) === "see you @Carol ");
  await box.pressSequentially("on Sunday");
  await box.press("Enter");
  await bubble(bob, "see you @Carol on Sunday");
  await carol.getByRole("option", { name: /Hikers/ }).locator(".chat-row__count.is-mention").waitFor({ timeout: 120000 });
  check("the mentioned member sees the @ badge on the group", true);
  await openGroup(carol, "Hikers");
  await bubble(carol, "see you @Carol on Sunday");

  // A poll: Bob and Carol vote, both see the same tally.
  await alice.getByRole("button", { name: "More to send" }).click();
  await alice.getByRole("button", { name: "Poll", exact: true }).click();
  await sheet(alice, "New poll").waitFor();
  await alice.getByLabel("Question").fill("Which day?");
  await alice.getByLabel("Answer 1").fill("Saturday");
  await alice.getByLabel("Answer 2").fill("Sunday");
  await axeOn(alice, "[role=dialog]", "poll composer", violations);
  await shoot(alice, "group-poll-new");
  // The first field's floating label sits inside the sheet's scroll box, not cut by its top edge.
  const cut = await alice.evaluate(() => {
    const body = document.querySelector("[role=dialog] .m3-sheet__body")?.getBoundingClientRect();
    return [...document.querySelectorAll("[role=dialog] .m3-field__label")].filter((l) => body && l.getBoundingClientRect().top < body.top - 0.5).map((l) => l.textContent?.trim());
  });
  check("the poll composer's field labels are drawn whole", cut.length === 0, cut.join(", "));
  await alice.locator("[data-poll-send]").click();
  await sheet(alice, "New poll").waitFor({ state: "detached", timeout: 60000 });
  const hiddenBefore = [];
  for (const voter of [bob, carol]) {
    const poll = voter.getByRole("group", { name: "Which day?" });
    await poll.waitFor({ timeout: 120000 });
    // No results before our vote; one tap on an answer votes, it is then marked as ours.
    hiddenBefore.push(await poll.locator("[data-poll-count]").count());
    await poll.getByRole("button", { name: /Sunday/ }).click();
    await poll.locator('[data-poll-option][aria-pressed="true"]', { hasText: "Sunday" }).waitFor({ timeout: 60000 });
  }
  const sundayAt = (page) => page.getByRole("group", { name: "Which day?" }).locator("[data-poll-option]", { hasText: "Sunday" });
  await waitFor(async () => (await sundayAt(bob).locator("[data-poll-count]").innerText()) === "100%" && (await bob.getByRole("group", { name: "Which day?" }).locator("[data-poll-voter-count]").innerText()).startsWith("2 voters"), "both votes on Sunday at Bob", 120000);
  await waitFor(async () => (await sundayAt(bob).locator("[data-poll-voters] .avatar").count()) === 2, "both voters' faces at Bob", 60000);
  check("every voter sees the same tally, in per cent with the voters' faces and the count of voters", true);
  check("a member sees no results before voting", hiddenBefore.every((n) => n === 0), hiddenBefore.join(","));
  await shoot(alice, "group-poll");
  // The author closes the poll from its card: no answer takes a vote any more.
  await alice.getByRole("group", { name: "Which day?" }).locator("[data-poll-close]").click({ timeout: 60000 });
  await waitFor(async () => (await bob.locator("[data-poll][data-poll-closed]").count()) === 1, "poll closed at Bob", 120000);
  check("the author closes the poll from its card; members see it closed", await sundayAt(bob).isDisabled());
  // Our poll and theirs, both cards on surface colours: both must read.
  await axeOn(alice, ".feed", "group chat with our poll", violations);
  // The pointer rests on the composer, not on the answer it voted with: a
  // hovered bubble's toolbar covers the bubble above it while it is hovered.
  await bob.locator('textarea[name="message"]').hover();
  await axeOn(bob, ".feed", "group chat with their poll, voted", violations);
  // Hovered, each bubble's toolbar covers no text, its own or a neighbour's.
  const covered = [];
  for (const page of [alice, bob]) {
    const bubbles = page.locator(".feed .bubble");
    for (let i = 0; i < (await bubbles.count()); i++) {
      await bubbles.nth(i).hover();
      covered.push(...(await page.evaluate(() => {
        const bar = [...document.querySelectorAll(".bubble-actions")].find((el) => getComputedStyle(el).display !== "none");
        if (!bar) return [];
        const box = bar.getBoundingClientRect();
        const out = [];
        const walker = document.createTreeWalker(document.querySelector(".feed") ?? document.body, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent?.trim() || bar.contains(node) || node.parentElement?.closest(".m3-visually-hidden")) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          // Covered where the toolbar is drawn above the text.
          const under = (r) => {
            const [x0, x1, y0, y1] = [Math.max(r.left, box.left), Math.min(r.right, box.right), Math.max(r.top, box.top), Math.min(r.bottom, box.bottom)];
            return x1 - x0 > 1 && y1 - y0 > 1 && bar.contains(document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2));
          };
          if ([...range.getClientRects()].some(under)) out.push(node.textContent.trim().slice(0, 30));
        }
        return out;
      })));
    }
    await axeOn(page, ".feed", "group chat, last bubble hovered", violations);
    await page.locator('textarea[name="message"]').hover();
  }
  check("a hovered bubble's toolbar covers no text", covered.length === 0, covered.join(" | "));

  // Replies, reactions, edits and own deletes, as one to one.
  {
    const msgOf = (page, text) => page.locator(".feed article.msg", { hasText: text }).last();
    const act = async (page, text, name) => {
      const msg = msgOf(page, text);
      await msg.locator(".bubble").hover();
      const direct = msg.getByRole("button", { name, exact: true });
      if (await direct.count()) return direct.click();
      if (/^React with /.test(name)) {
        await msg.getByRole("button", { name: "React", exact: true }).click();
        return direct.click();
      }
      // The row can render again under the pointer (an edit or tick landing)
      // and drop its hover toolbar: hover again until the menu opens.
      await waitFor(async () => {
        await msg.locator(".bubble").hover();
        await msg.getByRole("button", { name: "More", exact: true }).click({ timeout: 5000 }).catch(() => {});
        return page.getByRole("menuitem", { name, exact: true }).isVisible();
      }, `the menu of "${text}"`, 30000);
      await page.getByRole("menuitem", { name, exact: true }).click();
    };
    const menuOf = async (page, text) => {
      const msg = msgOf(page, text);
      await msg.locator(".bubble").hover();
      await msg.getByRole("button", { name: "More", exact: true }).click();
      await page.getByRole("menuitem").first().waitFor({ timeout: 10000 });
      const names = await page.getByRole("menuitem").allInnerTexts();
      await page.keyboard.press("Escape");
      await page.getByRole("menuitem").first().waitFor({ state: "hidden", timeout: 10000 });
      return names.map((n) => n.trim());
    };
    const sunday = "see you @Carol on Sunday";
    await act(carol, sunday, "Reply");
    await carol.locator('[data-composer-context="reply"]').waitFor({ timeout: 10000 });
    await carol.locator('textarea[name="message"]').fill("count me in");
    await shoot(carol, "core-group-reply");
    await carol.keyboard.press("Enter");
    const quoted = msgOf(bob, "count me in").locator('[data-quote="text"]');
    await quoted.waitFor({ timeout: 120000 });
    check("a reply in a group shows the quoted message to other members", (await quoted.innerText()).includes(sunday));
    await quoted.click();
    const threadRoot = await bob.evaluate(() => document.activeElement?.getAttribute("data-message-id"));
    if (!threadRoot) throw new Error("the group reply did not focus its root");
    const answerId = await msgOf(bob, "count me in").getAttribute("data-message-id");
    const threadCount = bob.locator(".chat__detail").locator(`article.msg[data-message-id="${threadRoot}"]`).locator("[data-open-thread]");
    await threadCount.waitFor({ timeout: 120000 });
    await threadCount.click();
    const thread = bob.locator("[data-thread-panel]:visible");
    await thread.waitFor({ timeout: 30000 });
    await thread.locator(`article.msg[data-message-id="${answerId}"]`).waitFor();
    check("a group reply count opens the root and its answer in the thread panel", (await thread.locator(`article.msg[data-message-id="${threadRoot}"]`).count()) === 1);
    await axeOn(bob, "[data-thread-panel]", "group thread", violations);
    if (await bob.locator("[data-thread-close]").isVisible()) await bob.locator("[data-thread-close]").click();
    else await bob.keyboard.press("Escape");
    await thread.waitFor({ state: "hidden", timeout: 10000 });
    const chip = (page) => msgOf(page, "count me in").locator(".reaction", { hasText: "👍" });
    await act(bob, "count me in", "React with 👍");
    await chip(carol).waitFor({ timeout: 120000 });
    await chip(alice).waitFor({ timeout: 120000 });
    check("a reaction in a group reaches every member, ours pressed", (await chip(bob).getAttribute("aria-pressed")) === "true" && (await chip(carol).getAttribute("aria-pressed")) === "false");
    await bob.locator('textarea[name="message"]').hover();
    await shoot(alice, "core-group-reactions");
    const theirs = await menuOf(bob, "count me in");
    const mine = await menuOf(carol, "count me in");
    check("edit and delete for everyone are offered on our own group message only", !theirs.includes("Edit") && !theirs.includes("Delete for everyone") && mine.includes("Edit") && mine.includes("Delete for everyone"), `theirs ${theirs.join("/")}, mine ${mine.join("/")}`);
    await act(carol, "count me in", "Edit");
    await carol.locator('[data-composer-context="edit"]').waitFor({ timeout: 10000 });
    await carol.locator('textarea[name="message"]').fill("count me in, with snacks");
    await shoot(carol, "core-group-edit");
    await carol.locator("form.composer").getByRole("button", { name: "Save", exact: true }).click();
    await msgOf(bob, "count me in, with snacks").locator("[data-edited]").waitFor({ timeout: 120000 });
    await msgOf(alice, "count me in, with snacks").locator("[data-edited]").waitFor({ timeout: 120000 });
    check("an edit in a group reaches every member, marked edited", true);
    await act(carol, "count me in, with snacks", "Delete for everyone");
    const own = await carol.locator("[data-delete-confirm]").innerText();
    check("deleting our group message says it is best effort for every member", /Every member/.test(own) && /best effort/.test(own) && /modified app/.test(own), own);
    await axeOn(carol, "[role=alertdialog]", "own delete in a group", violations);
    await shoot(carol, "core-group-delete-own");
    await carol.locator("[data-delete-confirm-yes]").click();
    await waitFor(async () => (await bob.locator(".bubble", { hasText: "count me in, with snacks" }).count()) === 0, "Carol's message deleted at Bob", 120000);
    check("a member's own delete reaches the others as Message deleted", (await bob.getByText("Message deleted").count()) > 0);
    await axeOn(bob, ".feed", "group chat with a reply, a reaction and a delete", violations);
  }

  // The description and image of the group: only Alice (owner) may change them; Bob sees them.
  {
    const shot = (page, name) => (SCREENS ? shoot(page, name) : undefined);
    await groupInfo(bob);
    check("a plain member is not offered to edit the description and image", (await bob.locator("[data-open-group-about]:visible").count()) === 0);
    await shot(bob, "meta-group-info-member-empty");
    await toggleInfo(bob, false);
    await groupInfo(alice);
    await shot(alice, "meta-group-info-owner-empty");
    await groupInfo(alice);
    const about = await subject(alice, "group");
    await axeOn(alice, "[data-group-info]", "group description and image", violations);
    await shot(alice, "meta-group-about-sheet-empty");
    await about.locator("textarea[data-group-description-field]").fill("é".repeat(300));
    await about.getByText("Keep it under 512 bytes.").waitFor({ timeout: 10000 });
    check("a description over 512 bytes is refused before it is sent", await about.locator("[data-group-about-save]").isDisabled());
    await shot(alice, "meta-group-about-sheet-toolong");
    await about.locator("[data-group-image-input]").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
    await about.locator("[data-group-about-error]").waitFor({ timeout: 30000 });
    check("a file that is no picture is refused before it is sent", (await about.locator("[data-group-about-error]").innerText()).includes("could not be read as a picture"));
    await shot(alice, "meta-group-about-sheet-error");
    await about.locator("textarea[data-group-description-field]").fill("Hikes every Sunday.\nBring water.");
    await about.locator("[data-group-image-input]").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: await squarePng(alice) });
    await about.locator('[data-group-about-preview="image"]').waitFor({ timeout: 30000 });
    await shot(alice, "meta-group-about-sheet-picked");
    await about.locator("[data-group-about-save]").click();
    await about.getByRole("status").filter({ hasText: "Saved" }).waitFor({ state: "attached", timeout: 120000 });
    await groupInfo(alice);
    await alice.locator('[data-group-image="image"]:visible').waitFor({ timeout: 30000 });
    check("the owner sees the new description and image at once", (await about.locator("[data-group-description-field]").inputValue()).includes("Hikes every Sunday."));
    await shot(alice, "meta-group-info-owner-set");
    await toggleInfo(alice, false);
    await groupInfo(bob);
    await bob.locator('[data-group-image="image"]:visible').waitFor({ timeout: 120000 });
    check("a member gets the description and the image", (await bob.locator("[data-group-description]:visible").innerText()).includes("Bring water."));
    await axeOn(bob, "[data-group-info]", "group info with a description and an image", violations);
    await shot(bob, "meta-group-info-member-set");
    await toggleInfo(bob, false);
    check("the group header shows the image", (await bob.locator("[data-group-header] img").count()) > 0);
    await shot(bob, "meta-group-header-image");
    // The chat list shows it too, for a member whose group detail was never loaded (Carol).
    const row = (page) => page.locator(".chat-list__rows li", { hasText: "Hikers" }).locator("img");
    await waitFor(async () => (await row(carol).count()) > 0, "carol's chat list row shows the group image", 120000);
    check("the chat list row shows the group image", (await row(bob).count()) > 0);
    await shot(carol, "img-chat-list-row");
  }

  // A moderator delete of Bob's message, by Alice (owner).
  await (await bubble(alice, "hello hikers")).click({ button: "right" });
  await alice.getByRole("menuitem", { name: "Delete for the group" }).click();
  await alice.locator("[data-moderator-delete-confirm]").waitFor();
  await axeOn(alice, "[role=alertdialog]", "moderator delete", violations);
  await alice.locator("[data-moderator-delete-yes]").click();
  // A moderator's delete leaves no line behind: the message is gone for every member.
  await waitFor(async () => (await alice.locator(".bubble", { hasText: "hello hikers" }).count()) === 0, "Bob's message deleted at Alice", 60000);
  await waitFor(async () => (await bob.locator(".bubble", { hasText: "hello hikers" }).count()) === 0, "Bob's message deleted at Bob", 120000);
  check("a moderator delete removes the message for its author too", true);

  // Group settings and the member list.
  await groupInfo(alice);
  await axeOn(alice, "[data-group-info]", "group info", violations);
  await shoot(alice, "group-info");
  // A phone-width screenshot can close the info sheet: groupInfo opens it again when it is not visible.
  await groupInfo(alice);
  // the member search.
  {
    await subject(alice, "members");
    const search = alice.locator("input[data-group-member-search]");
    await search.fill("car");
    await waitFor(async () => (await alice.locator("[data-member]").count()) === 1, "search keeps Carol");
    check("the member search keeps the members whose name holds the text", (await alice.locator("[data-member]").innerText()).includes("Carol"));
    await shoot(alice, "rest-member-search");
    await groupInfo(alice);
    await alice.locator("input[data-group-member-search]").fill("zzz");
    await alice.locator("[data-group-member-none]").waitFor();
    check("a search without a match says so", (await alice.locator("[data-member]").count()) === 0);
    await shoot(alice, "rest-member-search-none");
    await groupInfo(alice);
    await alice.locator("input[data-group-member-search]").fill("");
  }
  const rights = await subject(alice, "rights");
  await axeOn(alice, "[data-group-info]", "group settings", violations);
  await shoot(alice, "group-settings");
  const calls = rights.getByRole("switch", { name: "Group calls" });
  const onlyAdmins = rights.getByRole("switch", { name: "Only admins start calls" });
  const saveRights = async () => {
    await alice.locator("[data-group-settings-save]").click();
    await rights.getByRole("status").filter({ hasText: "Saved" }).waitFor({ state: "attached", timeout: 60000 });
  };
  // Alice turns the group's calls off, then on again for admins only; Bob has no permissions page.
  await calls.click();
  check("with calls off, 'only admins start calls' cannot be changed", await onlyAdmins.isDisabled());
  await saveRights();
  await shoot(alice, "rest-calls-off");
  await subject(alice, "rights");
  check("calls off is kept", !(await calls.isChecked()));
  await calls.click();
  await onlyAdmins.click();
  await shoot(alice, "fp-calls-admins-edit");
  await saveRights();
  await subject(alice, "group");
  await subject(alice, "rights");
  check("calls on for admins only is kept", (await calls.isChecked()) && (await onlyAdmins.isChecked()));
  await groupInfo(bob);
  check("a plain member is not offered the permissions", (await bob.locator("[data-open-group-settings]").count()) === 0);
  // Bob's own row: nothing to do to himself, and where his badges are.
  await subject(bob, "members");
  await bob.locator("[data-member]", { hasText: "(you)" }).click();
  await bob.locator("[data-member-self]").waitFor();
  await shoot(bob, "rest-member-self");

  // Bob and Alice compare the safety words of the group (a key of
  // this group only), Bob marks Alice verified on his device.
  {
    const wordsOf = async (page, other) => {
      await subject(page, "members");
      await page.locator("[data-member]", { hasText: other }).click();
      await page.locator("[data-member-verify]").click();
      const words = page.locator("[data-member-sheet] [data-safety-words]");
      await words.waitFor({ timeout: 30000 });
      return (await words.innerText()).split(/\s+/).filter(Boolean);
    };
    const fromBob = await wordsOf(bob, "Alice");
    check("a plain member's sheet of another member has no 'nothing allowed' line", !(await bob.locator("[data-member-sheet]").innerText()).includes("does not allow"));
    const fromAlice = await wordsOf(alice, "Bob");
    check("two members see the same 8 safety words for each other in a group", fromBob.length === 8 && fromBob.join(" ") === fromAlice.join(" "), fromBob.join(" "));
    await axeOn(bob, "[data-group-info]", "group member verification", violations);
    await shoot(bob, "admin-member-verify");
    await bob.locator("[data-member-sheet] [data-safety-confirm]").click();
    await bob.locator("[data-member-sheet] .verify__state").waitFor({ timeout: 30000 });
    await subject(bob, "members");
    await subject(alice, "members");
    await bob.locator("[data-member]", { hasText: "Alice" }).locator("[data-member-verified]").waitFor({ timeout: 30000 });
    const summary = await bob.locator("[data-verified-summary]").innerText();
    check("the member list marks the verified member and counts them", summary.includes("You verified 1 of 2 members."), summary);
    check("the other member is not verified by Bob's mark", (await alice.locator("[data-member]").count()) === 3 && (await alice.locator("[data-member] [data-member-verified]").count()) === 0);
    await shoot(bob, "admin-members-verified");
  }

  // fingerprint: the member-list words, the same for Alice and Bob.
  const listWords = async (page) => {
    await subject(page, "members");
    const words = page.locator("[data-member-list-words]:visible");
    if (!(await words.isVisible())) {
      const open = page.locator("[data-member-list-check-open]:visible").first();
      // On a phone the sheet may still slide in: a native click on the row's button does not wait for it.
      await open.evaluate((b) => b.click());
    }
    await words.waitFor({ timeout: 30000 });
    await words.scrollIntoViewIfNeeded();
    return (await words.innerText()).split(/\s+/).filter(Boolean);
  };
  // A resize closes the info sheet: open it and the words again at each size before the shot.
  const shootWords = async (page, name) => {
    if (!SCREENS) return;
    const size = page.viewportSize() ?? { width: 1440, height: 900 };
    for (const [device, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      await page.setViewportSize(viewport);
      // The resize may close the info sheet, or the chat on a phone: open them again.
      await page.waitForTimeout(800);
      if (!(await page.locator("[data-group-header]").isVisible())) await openGroup(page, "Hikers");
      await listWords(page);
      for (const scheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await page.screenshot({ path: `${SCREENS}/${name}-${device}-${scheme}-web.png` });
      }
    }
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  };
  const listBefore = await listWords(alice);
  await waitFor(async () => (await listWords(bob)).join(" ") === listBefore.join(" "), "Bob reads Alice's member-list words", 60000);
  check("two members read the same 6 member-list words", listBefore.length === 6, listBefore.join(" "));
  await axeOn(bob, "[data-group-info]", "member-list check", violations);
  await shootWords(bob, "fp-member-list-words");

  // Alice removes Carol: Carol can no longer post; the admin log says so.
  await subject(alice, "members");
  await alice.locator("[data-member]", { hasText: "Carol" }).click();
  await alice.locator("[data-member-sheet]").waitFor();
  await axeOn(alice, "[data-group-info]", "member", violations);
  await shoot(alice, "group-member");
  await alice.locator("[data-member-remove]").click();
  check("removing asks once more and says what happens to messages", (await alice.locator("[data-member-confirm]").innerText()).includes("Messages they already have stay on their devices"));
  await alice.locator("[data-member-confirm-yes]").click();
  await carol.locator(".composer__blocked", { hasText: "You are no longer in this group." }).waitFor({ timeout: 120000 });
  check("the removed member can no longer post", true);
  await alice.locator("[data-group-header]", { hasText: "2 members" }).waitFor({ timeout: 120000 });
  await subject(alice, "rights");
  await alice.locator("[data-open-admin-log]").click();
  await alice.locator("[data-admin-log]").waitFor({ timeout: 30000 });
  await waitFor(async () => (await alice.locator("[data-admin-log]").innerText()).includes("Alice removed Carol"), "the removal in the admin log", 60000);
  check("the admin log lists the removal and the delete", (await alice.locator("[data-admin-log]").innerText()).includes("Alice deleted 1 message"));
  await axeOn(alice, "[data-group-info]", "admin log", violations);
  await shoot(alice, "group-log");
  {
    const listAfter = await listWords(alice);
    check("the member-list words change once a member is removed", listAfter.length === 6 && listAfter.join(" ") !== listBefore.join(" "), listAfter.join(" "));
    await waitFor(async () => (await listWords(bob)).join(" ") === listAfter.join(" "), "Bob reads the new member-list words", 120000);
    check("both members read the same new words", true);
    await shootWords(bob, "fp-member-list-words-changed");
    // The info sheets opened for the words close again.
    for (const page of [alice, bob]) {
      if (await page.locator("[data-group-info]").isVisible()) await page.keyboard.press("Escape");
      await waitFor(async () => !(await page.locator("[data-group-info]").isVisible()), "the group info closed", 30000);
    }
  }
  await shoot(bob, "group-chat");

  // One to one: delete for everyone.
  await connectContacts(alice, bob, "Bob login name", "Alice");
  await say(alice, "wrong chat, sorry");
  await bubble(bob, "wrong chat, sorry");
  await (await bubble(alice, "wrong chat, sorry")).click({ button: "right" });
  await alice.getByRole("menuitem", { name: "Delete for everyone" }).click();
  const body = await alice.locator("[data-delete-confirm]").innerText();
  check("delete for everyone says it is best effort", /best effort/.test(body) && /modified app/.test(body), body);
  await axeOn(alice, "[role=alertdialog]", "delete for everyone", violations);
  await alice.locator("[data-delete-confirm-yes]").click();
  await waitFor(async () => (await bob.locator(".bubble", { hasText: "wrong chat, sorry" }).count()) === 0, "the deleted message gone at Bob", 120000);
  check("the contact sees the message deleted for everyone", (await bob.getByText("Message deleted").count()) > 0);

  // The profile editor keeps what it saves.
  await alice.getByRole("button", { name: "Settings", exact: true }).click();
  await alice.locator('[data-settings-section="profile"]').click();
  await alice.locator("[data-profile-editor]").waitFor({ timeout: 30000 });
  await shoot(alice, "profile-editor-empty");
  await alice.getByLabel("Pronouns").fill("she/her");
  await alice.getByLabel("About").fill("Walks on Sundays.");
  // The core, not the page, refuses a link that is not https.
  await alice.locator("[data-profile-link-add]").click();
  await alice.locator("[data-profile-link]").fill("http://example.org/alice");
  await alice.locator("[data-profile-save]").click();
  await alice.locator("[data-profile-editor] [role=alert]").waitFor({ timeout: 30000 });
  check("a link that is not https is refused by the core", (await alice.locator("[data-profile-saved]").count()) === 0);
  await shoot(alice, "profile-editor-error-link");
  await alice.locator("[data-profile-link]").fill("https://example.org/alice");
  // Colours are read from our own pictures: a banner first (cut to 1280:451, kept by the core), then its blue.
  await alice.locator("[data-banner-input]").setInputFiles({ name: "banner.png", mimeType: "image/png", buffer: await squarePng(alice) });
  await alice.locator("[data-profile-accent] [role=radio]").nth(1).click({ timeout: 30000 });
  await alice.locator("[data-profile-save]").click();
  await alice.locator("[data-profile-saved]").waitFor({ timeout: 30000 });
  await axeOn(alice, "[data-profile-editor]", "profile editor", violations);
  await shoot(alice, "profile-editor-saved");

  // Edge states, shown and then discarded by the reload below.
  await alice.getByLabel("Pronouns").fill("she/her, they/them, ze/zir and then a few more that do not fit");
  await alice.getByLabel("About").fill("Walks on Sundays and reads about long walks. ".repeat(4));
  for (let i = 0; i < 3; i++) {
    await alice.locator("[data-profile-link-add]").click();
    await alice.locator("[data-profile-link]").nth(i + 1).fill(`https://example.org/a-very-long-path-segment/another-long-segment/and-yet-another-one/${i}`);
  }
  await shoot(alice, "profile-editor-overflow");
  await alice.context().setOffline(true);
  await alice.waitForTimeout(1500);
  await shoot(alice, "profile-editor-offline");
  await alice.context().setOffline(false);
  await alice.getByLabel(/^(Display )?name/i).first().fill("");
  await shoot(alice, "profile-editor-disabled");

  await alice.reload();
  await alice.getByRole("button", { name: "Settings", exact: true }).click({ timeout: 120000 });
  await alice.locator('[data-settings-section="profile"]').click();
  await alice.locator("[data-profile-editor]").waitFor({ timeout: 30000 });
  check("the saved pronouns and about come back after a reload", (await alice.getByLabel("Pronouns").inputValue()) === "she/her" && (await alice.getByLabel("About").inputValue()) === "Walks on Sundays.");
  check("the saved link and accent come back after a reload", (await alice.locator("[data-profile-link]").inputValue()) === "https://example.org/alice" && (await alice.locator('[data-profile-accent] [role=radio][aria-checked="true"]').count()) === 1);

  // The banner saved above is still there.
  check("the core keeps our banner", (await alice.locator('[data-banner-preview="image"]').count()) === 1);
  await shoot(alice, "profile-editor-banner-saved");
  await alice.locator("[data-banner-input]").setInputFiles({ name: "banner.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await alice.locator("[data-profile-editor] [role=alert]").waitFor({ timeout: 30000 });
  await shoot(alice, "profile-editor-banner-error");

  // A profile picture: square WebP made in the page, kept by the core, sent with the profile.
  await alice.locator("[data-avatar-input]").setInputFiles({ name: "face.png", mimeType: "image/png", buffer: await squarePng(alice) });
  await alice.locator("[data-profile-save]").click();
  await alice.locator("[data-profile-saved]").waitFor({ timeout: 30000 });
  check("the core keeps our profile picture", (await alice.locator("[data-avatar-settings]").getAttribute("data-avatar-preview")) === "image");

  // What Alice shared reaches Bob: picture, pronouns and about. The picture
  // goes once its object is on the Poste, with the profile of that moment.
  const sharedSince = Date.now();
  if (!(await bob.locator(".conversation-header__who").count())) await bob.getByRole("option", { name: /Alice/ }).click();
  const picture = await bob.locator(".conversation-header__who img").waitFor({ timeout: 240000 }).then(() => true, () => false);
  check("the contact's profile picture reaches us", picture && (await bob.locator(".conversation-header__who img").getAttribute("src"))?.startsWith("blob:") === true, `${Math.round((Date.now() - sharedSince) / 1000)} s`);
  const card = bob.locator(".profile-card");
  // The card reads what was shared once it opens: reopen it until the link and the banner (a second message, a second object) are there.
  const readCard = async () => (await card.innerText()).replace(/\s+/g, " ");
  let cardText = "";
  let bannerShown = false;
  const cardFull = await waitFor(async () => {
    await bob.locator(".conversation-header__who").click();
    await card.waitFor({ timeout: 10000 });
    await bob.waitForTimeout(1500);
    cardText = await readCard();
    bannerShown = (await card.locator(".profile-card__banner img").count()) > 0;
    const ok = cardText.includes("she/her") && cardText.includes("Walks on Sundays.") && cardText.includes("https://example.org/alice") && bannerShown;
    if (!ok) {
      await bob.keyboard.press("Escape");
      await card.waitFor({ state: "detached", timeout: 10000 });
    }
    return ok;
  }, "the shared profile on the card", 240000).catch(() => false);
  check("the profile a contact saves reaches us: pronouns and about", cardText.includes("she/her") && cardText.includes("Walks on Sundays."), cardText.slice(0, 200));
  check("the contact's link is shown as text and opens only by tap", cardFull && (await card.locator("a[data-profile-link], [data-profile-link] a").first().getAttribute("href")) === "https://example.org/alice");
  check("the contact's banner reaches us", bannerShown);
  await shoot(bob, "profile-card-populated");
  await axeOn(bob, ".profile-card", "a contact's shared profile", violations);
  await bob.keyboard.press("Escape");
  await card.waitFor({ state: "detached", timeout: 10000 });

  // Alice draws a new contact key for this conversation: Bob is told.
  await alice.getByRole("button", { name: /^Chats( \d+ new| New)?$/ }).click();
  await alice.getByRole("option", { name: /Bob/ }).click();
  const info = alice.locator(".chat-info");
  if (!(await info.isVisible())) await alice.locator(".conversation-header").getByRole("button", { name: "Chat info" }).click();
  await info.locator("[data-conversation-settings-open]").click();
  const rotation = alice.locator("[data-rotate-key]");
  await rotation.getByRole("button", { name: "Change my contact key" }).click();
  await rotation.locator("[data-rotate-confirm]").getByRole("button", { name: "Change key", exact: true }).click();
  await rotation.locator("[data-rotate-sent]").waitFor({ timeout: 60000 });
  await axeOn(alice, "[role=dialog]", "contact key changed", violations);
  await closeSheet(alice, "Conversation with Bob");
  check("our side notes the new key", (await alice.locator('[data-key-changed="me"]').count()) === 1);
  if (!(await bob.locator(".conversation-header__who").count())) await bob.getByRole("option", { name: /Alice/ }).click();
  await bob.locator('[data-key-changed="peer"]').waitFor({ timeout: 120000 });
  check("the contact is told our key changed", true);

  // A badge shown to one contact: a proof for that conversation only, sent
  // with the profile; the contact sees it, then no longer once hidden.
  const daveSetup = await openProfile(chrome, "dave-setup", problems, allowedHosts, foreign);
  const daveWords = await register(daveSetup, DAVE_LOGIN, DAVE_PASSWORD, "Dave");
  await daveSetup.getByRole("button", { name: "Settings", exact: true }).click();
  await daveSetup.locator('[data-settings-section="devices"]').click();
  await daveSetup.locator('[data-subject="words"]').click();
  await daveSetup.getByRole("button", { name: "Back up now" }).click();
  await daveSetup.locator("[data-backup-written]").waitFor({ timeout: 120000 });
  await daveSetup.context().close();
  // The operator grants Dave a badge from the admin section of the web
  // client: Alice's browser, the developer options on, the
  // operator key pasted; each request is signed in the worker.
  const admin = await openAdminBadges(alice, violations);
  await admin.locator('input[name="adminLogin"]').fill(DAVE_LOGIN);
  await admin.locator("[data-admin-look-up]").click();
  await admin.locator("[data-admin-held-none]").waitFor({ timeout: 30000 });
  await admin.locator('[data-admin-pick="early"]').click();
  await admin.locator("[data-admin-grant]").click();
  await admin.locator('[data-admin-held="early"]').waitFor({ timeout: 30000 });
  check("the operator grants a badge from the web admin section", true);
  await shot(alice, "web-admin-badge-granted");
  await axeOn(alice, "[role=dialog]", "admin account badges", violations);
  await alice.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  // The Guichet makes the monthly key of a badge granted after its start at
  // its next hourly run, or when it starts: restart it, as an operator would.
  await restartPlanes();
  // Badges are listed at login: Dave logs in on a fresh browser profile.
  const dave = await openProfile(chrome, "dave", problems, allowedHosts, foreign);
  await signIn(dave, DAVE_LOGIN, DAVE_PASSWORD);
  await dave.getByRole("button", { name: "New chat" }).click({ timeout: 120000 });
  await dave.getByRole("menuitem", { name: "Add someone" }).click();
  await dave.locator("[data-add-show]").click();
  const daveLink = await waitFor(async () => (await dave.locator("input[data-invite-link]").count()) && dave.locator("input[data-invite-link]").inputValue(), "Dave's invitation link");
  await dave.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await carol.goto(daveLink);
  await carol.getByRole("dialog").getByRole("button", { name: "Accept" }).click({ timeout: 60000 });
  await carol.getByRole("option", { name: /Dave|\(no name\)/ }).first().click({ timeout: 120000 });
  await carol.locator(".conversation-header:not([data-group-header])").waitFor({ timeout: 30000 });
  await say(carol, "hi Dave");
  await dave.getByRole("option", { name: /Carol/ }).click({ timeout: 120000 });
  await dave.locator(".bubble__text", { hasText: "hi Dave" }).waitFor({ timeout: 120000 });
  // A device that logged in has no name of its own and sends no profile
  // until it has one: the backup brings it back, and Carol gets it.
  await dave.getByRole("button", { name: "Settings", exact: true }).click();
  await dave.locator('[data-settings-section="devices"]').click();
  await dave.locator('[data-subject="words"]').click();
  await dave.locator("[data-backup-restore-open]").click();
  await dave.locator('textarea[name="backupWords"]').fill(daveWords.join(" "));
  await dave.getByRole("button", { name: "Restore the backup" }).click();
  await dave.locator("[data-backup-restored]").waitFor({ timeout: 120000 });
  await dave.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await dave.getByRole("button", { name: /^Chats( \d+ new| New)?$/ }).click();
  await carol.locator(".conversation-header:not([data-group-header])", { hasText: "Dave" }).waitFor({ timeout: 120000 });
  check("a new device's name comes back from its backup and reaches its contacts", true);
  await dave.getByRole("option", { name: /Carol/ }).click({ timeout: 120000 });
  const daveInfo = dave.locator(".chat-info");
  if (!(await daveInfo.isVisible())) await dave.locator(".conversation-header").getByRole("button", { name: "Chat info" }).click();
  await daveInfo.locator("[data-conversation-settings-open]").click();
  const choice = dave.locator("[data-badge-choice]");
  await choice.locator('[data-badge="early"]').click();
  await waitFor(async () => (await choice.locator('[data-badge="early"]').getAttribute("aria-pressed")) === "true", "the badge shown to Carol", 60000).catch(async (error) => {
    const said = await dave.getByRole("dialog").getByRole("alert").allInnerTexts().catch(() => []);
    throw new Error(`${error.message} (${said.join(" | ") || "no error shown"})`);
  });
  await axeOn(dave, "[role=dialog]", "a badge shown to one contact", violations);
  const shownToCarol = carol.locator('.conversation-header [data-badge="early"]');
  await shownToCarol.waitFor({ timeout: 120000 });
  check("a badge shown to one contact reaches that contact, checked by its core", true);
  await choice.locator('[data-badge="early"]').click();
  await waitFor(async () => (await choice.locator('[data-badge="early"]').getAttribute("aria-pressed")) === "false", "the badge hidden from Carol", 60000);
  await shownToCarol.waitFor({ state: "detached", timeout: 120000 });
  check("a badge hidden again leaves the contact's view", true);

  // Dave joins Hikers and shows his badge to the group; Alice sees
  // it on his member row, checked by her core against the group and Dave's
  // member there.
  if (!(await alice.getByRole("option", { name: /Hikers/ }).isVisible())) await alice.getByRole("button", { name: /^Chats( \d+ new| New)?$/ }).click();
  await openGroup(alice, "Hikers");
  await groupInfo(alice);
  // Dave's conversation settings (the badge shown to Carol) are still open.
  await dave.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
  await join(dave, link, "Dave");
  await accept("Dave");
  // The Welcome leaves once Alice's commit is ordered and she has a token for it (the
  // scenario has spent many by now): wait longer than for a message.
  await dave.getByRole("option", { name: /Hikers/ }).waitFor({ timeout: 300000 });
  await openGroup(dave, "Hikers");
  await subject(dave, "members");
  await dave.locator("[data-member]", { hasText: "(you)" }).click();
  const groupChoice = dave.locator("[data-member-sheet] [data-badge-choice]");
  await groupChoice.locator('[data-badge="early"]').click();
  await waitFor(async () => (await groupChoice.locator('[data-badge="early"]').getAttribute("aria-pressed")) === "true", "the badge shown to the group", 60000);
  await axeOn(dave, "[data-group-info]", "a badge shown to a group", violations);
  await shoot(dave, "admin-group-badge-choice");
  await subject(alice, "members");
  await alice.locator("[data-member]", { hasText: "Dave" }).locator('[data-badge="early"]').waitFor({ timeout: 120000 });
  check("a badge shown to a group reaches its members, checked by their core", true);
  await shoot(alice, "admin-group-member-badge");
  // The group's page is over the chat: close it before Settings.
  await toggleInfo(alice, false);

  // The operator revokes it from the same section; the server no longer
  // lists it for Dave.
  const again = await openAdminBadges(alice, violations, true);
  await again.locator('input[name="adminLogin"]').fill(DAVE_LOGIN);
  await again.locator("[data-admin-look-up]").click();
  await again.locator('[data-admin-revoke="early"]').click();
  await again.locator("[data-admin-held-none]").waitFor({ timeout: 30000 });
  check("the operator revokes a badge from the web admin section", true);
  await alice.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  const hikers = bob.getByRole("option", { name: /Hikers/ });
  await hikers.click({ button: "right" });
  await bob.getByRole("menuitem", { name: "Leave group", exact: true }).click();
  const leave = bob.locator('[data-chat-ask="leave"]');
  await leave.locator("[data-chat-ask-body]").waitFor();
  check("leaving a group says what happens to its messages", (await leave.locator("[data-chat-ask-body]").innerText()).includes("The members keep the messages you sent"));
  await leave.locator("[data-chat-ask-yes]").click();
  await hikers.waitFor({ state: "detached", timeout: 60000 });
  check("a member leaves a group from the chat list", (await bob.getByRole("option", { name: /Hikers/ }).count()) === 0);

  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  // One French variant of the editor, last: the page reads navigator.language at load.
  await alice.addInitScript(() => Object.defineProperty(navigator, "language", { get: () => "fr-FR" }));
  await alice.reload();
  await alice.locator('[data-settings-section="profile"]').click({ timeout: 120000 }).catch(async () => {
    await alice.getByRole("button", { name: /Réglages|Paramètres/ }).click({ timeout: 120000 });
    await alice.locator('[data-settings-section="profile"]').click();
  });
  await alice.locator("[data-profile-editor]").waitFor({ timeout: 30000 });
  await shoot(alice, "profile-editor-saved", "-fr");

  check("axe: no WCAG 2.2 A/AA issue on the group screens", violations.length === 0, violations.map((v) => `${v.impact} ${v.id} @ ${v.screen}: ${v.nodes.slice(0, 3).join(" | ")}`).join("; "));
  check("axe: nothing serious or critical", blocking.length === 0);
  check("no page asked any host but the server under test", foreign.length === 0, describeForeign(foreign));
  check("no page error or console error", problems.length === 0, problems.slice(0, 5).join(" | "));
} catch (error) {
  check("scenario ran to the end", false, error instanceof Error ? error.stack ?? error.message : String(error));
  if (problems.length) console.log(`page problems:\n${problems.slice(0, 20).join("\n")}`);
  // What each core counted, to tell a lost delivery from a refused one.
  for (const context of browsers.flatMap((b) => b.contexts())) {
    for (const page of context.pages()) {
      const d = await page.evaluate(() => window.__qxp2Diagnostics?.()).catch(() => null);
      if (d?.core) {
        const drops = Object.entries(d.core.drops).filter(([, n]) => n > 0);
        const rows = await page.locator("article.msg").evaluateAll((els) => els.slice(-4).map((el) => `${el.classList.contains("is-own") ? "me" : "them"}:${el.getAttribute("data-status")}:${(el.querySelector(".bubble__text")?.textContent ?? "").slice(0, 20)}`)).catch(() => []);
        console.log(`messages: ${rows.join(" | ")}`);
        if (process.env.QXP_E2E_FAIL_SHOTS) await page.screenshot({ path: join(process.env.QXP_E2E_FAIL_SHOTS, `fail-${Date.now()}.png`) }).catch(() => undefined);
        console.log(`diagnostics: feed ${JSON.stringify(d.core.feedCounts)} pending ${d.core.pendingDeposits} retry ${d.core.retryItems} lastError ${d.core.lastError ?? "-"} drops ${JSON.stringify(Object.fromEntries(drops))} loop ${JSON.stringify(d.loop)}`);
      }
    }
  }
} finally {
  await cleanup();
}
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
