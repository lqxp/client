#!/usr/bin/env node
/**
 * End-to-end test of the emoji picker in the web client against the real
 * server (`qxp serve`, real PostgreSQL), two headless browsers, no mock:
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   node scripts/e2e-emoji.mjs            (after `bun run build`)
 *
 * Alice and Bob connect. Alice picks a skin tone and searches the picker,
 * types `:party_pop` and takes the suggestion with Enter, sends; Bob receives
 * the emoji. Alice reacts to Bob's message from the "Recently used" tab of
 * the reaction picker; Bob sees the reaction. After a reload the recents
 * and the tone are still there: the core keeps them in its sealed state.
 * No page asks any other host, and no request names an emoji.
 *
 * QXP_E2E_DIST=<dir> serves another build than dist/.
 * QXP_E2E_SHOTS=<dir> saves emoji-<what>-<phone|desktop>-<light|dark>-web.png there.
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
  console.error(`e2e-emoji: ${message}`);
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
const DB = `e2eemoji_${tag}`;
const ROLE_PREFIX = `e2eemoji${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-emoji-"));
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

/** Every request path of each page, for the "no request names an emoji" check. */
const requests = [];

async function openProfile(browser, name, problems, allowedHosts, foreign) {
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 } });
  await guardForeignRequests(context, allowedHosts, name, foreign);
  const page = await context.newPage();
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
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

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `emoji-${name}-web.png`) });
}

const row = (page, name) => page.getByRole("option", { name: new RegExp(name) });

const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };

/** Saves the page in phone and desktop sizes, light and dark, then puts it back. */
async function shots(page, name) {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  for (const [form, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(400);
      await auditState(page, name, a11y);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `emoji-${name}-${form}-${scheme}-web.png`) });
    }
  }
  await page.setViewportSize(SIZES.desktop);
  await page.emulateMedia({ colorScheme: "light" });
}

const picker = (page) => page.locator(".emoji-picker").last();
const field = (page) => page.locator('textarea[name="message"]');

// What fetching one emoji at a time would look like: an image, a Lottie file or a path named after one.
const PER_EMOJI = /lottie|emoji[^/]*\.(json|svg|webp|gif|png|avif)$|%F0%9F|\/u?(1f[0-9a-f]{3}|2[0-9a-f]{3})[0-9a-f_-]*\.\w+$/i;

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
  await register(alice, `alice${suffix}`, "alice emoji password 1", "Alice");
  await register(bob, `bob${suffix}`, "bob emoji password 1", "Bob");
  await connectContacts(alice, bob, "Bob");

  // First open: no recents yet, the first group is shown.
  await alice.getByRole("button", { name: "Emoji", exact: true }).click();
  await picker(alice).waitFor();
  check("a new account has no recently used emoji", (await picker(alice).getByRole("tab", { name: "Recently used" }).count()) === 0);
  await shots(alice, "picker");

  // A skin tone applies to every emoji that has one; search finds CLDR names.
  await picker(alice).locator(".emoji-picker__hand").click();
  await picker(alice).locator(".emoji-picker__tone").nth(3).click();
  await picker(alice).locator('input[type="text"]').fill("thumbs up");
  const thumb = picker(alice).locator(".emoji-picker__cell").first();
  await thumb.waitFor();
  check("search by name finds the emoji in the chosen tone", (await thumb.innerText()).includes("👍🏽"), await thumb.innerText());
  await shots(alice, "picker-search");
  await thumb.click();
  await picker(alice).locator('input[type="text"]').fill("zzzqqq");
  await picker(alice).locator(".emoji-picker__cell").first().waitFor({ state: "detached" });
  await shots(alice, "picker-empty");
  await alice.keyboard.press("Escape");
  await picker(alice).waitFor({ state: "detached" });
  check("picking an emoji types it", (await field(alice).inputValue()) === "👍🏽", await field(alice).inputValue());

  // :shortcode suggestions; Enter takes the first, it does not send.
  await field(alice).focus();
  await field(alice).press("End");
  await alice.keyboard.type(" :party_pop");
  const option = alice.locator("[data-shortcode-option]").first();
  await option.waitFor({ timeout: 10000 });
  check("typing :party_pop suggests the party popper", (await option.innerText()).includes("🎉"), await option.innerText());
  check("the field is a combobox pointing at the list", (await field(alice).getAttribute("role")) === "combobox" && (await field(alice).getAttribute("aria-activedescendant")) !== null);
  await shots(alice, "shortcode");
  await alice.keyboard.press("Enter");
  await alice.locator("[data-shortcode-list]").waitFor({ state: "detached" });
  check("Enter replaces the shortcode with the emoji", (await field(alice).inputValue()) === "👍🏽 🎉", await field(alice).inputValue());
  check("a time like 10:30 opens no suggestions", await (async () => {
    await alice.keyboard.type(" at 10:30");
    return (await alice.locator("[data-shortcode-list]").count()) === 0;
  })());
  await alice.keyboard.press("Enter");
  await bob.locator(".bubble__text", { hasText: "👍🏽 🎉 at 10:30" }).waitFor({ timeout: 120000 });
  check("Bob receives the emoji", true);

  // An emoji-only message is shown large.
  await say(alice, "🎉");
  await bob.locator(".feed [data-emoji-only]").last().waitFor({ timeout: 120000 });
  check("an emoji-only message is shown as such", (await bob.locator(".feed [data-emoji-only]").last().innerText()).includes("🎉"));

  // React from the recents of the reaction picker.
  const theirs = alice.locator(".bubble", { hasText: `hello from Bob` }).first();
  await theirs.hover();
  await theirs.getByRole("button", { name: "React", exact: true }).click();
  await theirs.getByRole("button", { name: "More reactions" }).click();
  const reactions = alice.locator("[data-reaction-picker]");
  await reactions.waitFor();
  await reactions.getByRole("tab", { name: "Recently used" }).click();
  const recentCells = await reactions.locator(".emoji-picker__cell").allInnerTexts();
  check("the reaction picker lists the recently used emoji, newest first", recentCells.slice(0, 2).join(" ") === "🎉 👍🏽", recentCells.join(" "));
  await shots(alice, "reaction-picker");
  await reactions.locator(".emoji-picker__cell").first().click();
  await bob.locator(".reaction", { hasText: "🎉" }).first().waitFor({ timeout: 120000 });
  check("Bob sees the reaction picked from the recents", true);

  // The core keeps recents and tone: a reload shows them again.
  await alice.keyboard.press("Escape").catch(() => undefined);
  await alice.reload();
  await row(alice, "Bob").click({ timeout: 120000 });
  await alice.getByRole("button", { name: "Emoji", exact: true }).click();
  await picker(alice).waitFor();
  const recentTab = picker(alice).getByRole("tab", { name: "Recently used" });
  await recentTab.waitFor({ timeout: 10000 });
  check("after a reload the recents open first", (await recentTab.getAttribute("aria-selected")) === "true");
  check("after a reload the chosen tone is kept", (await picker(alice).locator(".emoji-picker__hand").innerText()).includes("✋🏽"));
  await shots(alice, "picker-recents");
  check("Bob's picker has none of Alice's recents", await (async () => {
    await bob.getByRole("button", { name: "Emoji", exact: true }).click();
    await picker(bob).waitFor();
    return (await picker(bob).getByRole("tab", { name: "Recently used" }).count()) === 0;
  })());

  const named = requests.filter((p) => PER_EMOJI.test(p));
  check("no request names an emoji", named.length === 0, named.slice(0, 5).join(", "));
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
