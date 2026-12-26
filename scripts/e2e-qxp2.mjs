#!/usr/bin/env node
/**
 * End-to-end test of the qxp.2 web client against the real Rust planes.
 *
 *   QXP_BIN=/path/to/qxp \
 *   QXP_TEST_POSTGRES_URL=postgres://admin:pw@127.0.0.1:5432/postgres \
 *   node scripts/e2e-qxp2.mjs            (after `bun run build`)
 *
 * Creates one database with `qxp db-init` (a schema and a login role per
 * plane; the administrator URL is only used there and for the cleanup),
 * starts the planes (`qxp serve`), serves dist/ with the production CSP
 * and a runtime-config.json carrying the qxp2 section, then drives two
 * isolated Chromium profiles: registration, invitation, messages both ways,
 * signed-feed statuses, safety numbers, reload from the encrypted vault, and
 * checks that the vault holds no plaintext, that no CSP violation or page
 * error happened and that no page or worker asked any host but the server
 * under test for anything. Fails (exit 1) when anything is missing: never
 * skipped.
 *
 * Full stack (QXP_E2E_FULL_STACK=1, QXP_MINISIGN_BIN=rsign or minisign):
 * instead of the test static server, a release is built (scripts/release.mjs,
 * minisign) and signed with SLH-DSA (`qxp web release-keygen`,
 * `release-sign`), installed with `qxp web install`, logged with `qxp
 * log-release`, and `qxp serve --web` serves /app and the planes on one
 * listener: runtime-config.json and the CSP come from the server.
 *
 * The default public channel: QXP_CHANNEL_TOOL points to the test tool
 * that plays its owner and a moderator (`cargo build --release --example
 * channel_post -p qxp-planes`); the planes serve a channel whose root key
 * it generated, and the test appends a moderator post through the Poste.
 *
 * Remote (QXP_E2E_URL=https://host/app/): the same scenario against a
 * deployed instance. QXP_E2E_INSECURE_TLS=1 accepts a certificate from a
 * private CA.
 *
 * QXP_E2E_SCREENSHOTS=<dir> saves screenshots of the Polish pass and of
 * every screen the accessibility audit visits there.
 * QXP_E2E_A11Y_REPORT=<file> writes every axe-core finding there as JSON.
 * QXP_E2E_FEATURE_SHOTS=<dir> saves the profile picture screens at
 * 1440x900 and 390x844, light and dark.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createServer as createTcpServer, connect as tcpConnect } from "node:net";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { join, normalize, extname } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { describeForeign, guardForeignRequests, hostsOf, PROBE_PATHS, probeGuard } from "./foreign-requests.mjs";
import { installMotionSampler, maxSpeeds } from "./motion-sampler.mjs";
import { AXE_VERSION, BLOCKING, auditScreen, contrastRatio, focused, summarize, tabTo, touchTargetsBelow } from "./a11y.mjs";
import { newPassword, openRecovery, saveWords, signIn, signUp } from "./e2e-arrival.mjs";

/** Remote mode: an already deployed instance (staging or production). */
const REMOTE_URL = (process.env.QXP_E2E_URL || "").replace(/\/?$/, "/");
const REMOTE = REMOTE_URL !== "/";
// A deployment behind a private CA; only a remote run ever talks TLS.
const INSECURE_TLS = REMOTE && process.env.QXP_E2E_INSECURE_TLS === "1";
/** The one server binary: planes, web client, operator commands. */
const BIN = process.env.QXP_BIN;
/** Administrator URL of the test PostgreSQL server (only for `qxp db-init` and the cleanup). */
const PG = process.env.QXP_TEST_POSTGRES_URL;
for (const gone of ["QXP_SERVER_BIN", "QXP_PLANES_BIN", "QXP_WEB_BIN"]) {
  if (process.env[gone]) fail(`${gone} is gone: set QXP_BIN to the qxp binary (and QXP_E2E_FULL_STACK=1 for the full stack)`);
}
if (!REMOTE && (!BIN || !existsSync(BIN))) fail("QXP_BIN must point to the qxp binary");
if (!REMOTE && !PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
/** Plays the channel's owner and moderator (local runs only: a deployment keeps its keys offline). */
const CHANNEL_TOOL = process.env.QXP_CHANNEL_TOOL;
if (!REMOTE && (!CHANNEL_TOOL || !existsSync(CHANNEL_TOOL))) fail("QXP_CHANNEL_TOOL must point to the channel_post example of qxp-planes");
/** Full stack: `qxp serve --web` serves a signed release and the planes on one listener. */
const FULL_STACK = process.env.QXP_E2E_FULL_STACK === "1";
const DIST = process.env.QXP_E2E_DIST ? `${process.env.QXP_E2E_DIST.replace(/\/+$/, "")}/` : new URL("../dist/", import.meta.url).pathname;
if (!REMOTE && !FULL_STACK && !existsSync(join(DIST, "index.html"))) fail("dist/ missing: run `bun run build` first");
const PROJECT_ROOT = new URL("..", import.meta.url).pathname;
/**
 * Chaos (optional): a shell command run while two clients are in use, e.g.
 * `docker compose -p <project> restart poste` against a staging deployment.
 */
const RESTART_CMD = process.env.QXP_E2E_RESTART_CMD || "";
/** Messages exchanged in the chaos step, half in each direction (200). */
const SCREENSHOTS = process.env.QXP_E2E_SCREENSHOTS || "";
/** Screenshots of the contact-key screens at 1440x900 and 390x844, light and dark. */
const KT_SCREENSHOTS = process.env.QXP_E2E_KT_SCREENSHOTS || "";
const FEATURE_SHOTS = process.env.QXP_E2E_FEATURE_SHOTS || "";
/** Accessible names the scenario clicks, per UI language. */
const TEXT = {
  en: { register: "Create an account", next: "Continue", invite: "New chat", settings: "Settings" },
  pl: { register: "Załóż konto", next: "Dalej", invite: "Nowy czat", settings: "Ustawienia" }
};
const MESSAGES = Number(process.env.QXP_E2E_MESSAGES || 200);

function fail(message) {
  console.error(`e2e-qxp2: ${message}`);
  process.exit(1);
}

const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  // Later animation-conflict reports name the step they happened after.
  for (const { page } of pages) if (!page.isClosed()) page.evaluate((step) => window.__qxpMotion?.setStep(step), `after: ${name}`).catch(() => {});
}

/**
 * Animation-conflict sampler (scripts/motion-sampler.mjs) in every page:
 * violations reach this array at once, so closed pages still count. Under
 * reduced motion an animation may last the fast effects spring plus one
 * frame at 60 Hz.
 */
const motionViolations = [];
const FAST_EFFECTS_MS = Number(/--m-fast-effects-duration:\s*(\d+)ms/.exec(readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8"))?.[1]);
if (!FAST_EFFECTS_MS) fail("--m-fast-effects-duration missing from src/styles/tokens.css");
async function watchMotion(page, name) {
  await page.exposeBinding("__qxpMotionReport", (_source, violation) => {
    motionViolations.push({ who: name, ...violation });
  });
  await page.addInitScript(installMotionSampler, { reducedLimitMs: FAST_EFFECTS_MS + 17 });
}
/** A jump moves several times faster than the same motion uninterrupted. */
const JUMP_RATIO = 2;

async function psql(sql, url = PG) {
  // CREATE/DROP DATABASE, and the operator-side setup of a test account.
  return new Promise((resolve, reject) => {
    const p = spawn("psql", [url, "-qc", sql], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(err))));
  });
}

const tag = randomBytes(4).toString("hex");

/** One database, a schema and a login role per plane (`qxp db-init`). */
const DB = `e2e_${tag}`;
const ROLE_PREFIX = `e2e${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-e2e-"));
const PLANES_PORT = 18190 + Math.floor(Math.random() * 100);
const VITRINE_PORT = PLANES_PORT + 200;
const WEB_PORT = PLANES_PORT + 400;
/**
 * The browsers reach the planes' WebSocket port through a TCP relay of
 * this script, which can cut every connection for a while (network cuts).
 */
const WS_PORT = PLANES_PORT + 600;
/**
 * Static mode: the script serves dist/ on WEB_PORT. Full stack: the one
 * `qxp serve --web` listener serves the app too, reached through the relay.
 */
const WEB_ORIGIN = FULL_STACK ? `http://127.0.0.1:${WS_PORT}` : `http://127.0.0.1:${WEB_PORT}`;
/** Page of the app: the server serves it under /app/. */
const APP_URL = REMOTE ? REMOTE_URL : FULL_STACK ? `${WEB_ORIGIN}/app/` : `${WEB_ORIGIN}/`;

let planes = null;
let web = null;
let server = null;
let browser = null;
const pages = [];
let planesLog = "";
let relay = null;
let camBrowser = null;
let kim = null;
/**
 * The server under test, as `host:port`: the app and the planes it names.
 * Every other host a browser asks for fails the run (zero third-party
 * requests at run time).
 */
let allowedHosts = [];
/** Requests to any other host, from every profile; `watched`: counts of all requests per profile. */
const foreignRequests = [];
const watched = [];
/** axe-core findings of every audited screen (scripts/a11y.mjs). */
const a11y = { violations: [], smallTargets: [], audits: 0, requests: [], screens: [] };
/** Signed client configurations by sequence number (`qxp sign-config`). */
const signedConfigs = {};
/** Makes the server hand out the signed configuration `seq` (set by the local modes). */
let serveSigned = async (_seq) => {
  throw new Error("no signed configuration in this mode");
};
let signConfig = async (_seq) => {
  throw new Error("no signed configuration in this mode");
};

async function cleanup() {
  try {
    await browser?.close();
    await camBrowser?.close();
  } catch {}
  web?.close();
  relay?.close();
  server?.kill("SIGTERM");
  planes?.kill("SIGTERM");
  if (REMOTE) {
    rmSync(work, { recursive: true, force: true });
    return;
  }
  if (process.env.QXP_E2E_KEEP === "1") {
    writeFileSync(join(work, "planes.log"), planesLog);
    console.log(`kept database ${DB} (roles ${ROLE_PREFIX}_*); planes log in ${join(work, "planes.log")}`);
    return;
  }
  await psql(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`).catch(() => {});
  for (const plane of PLANES) await psql(`DROP ROLE IF EXISTS ${ROLE_PREFIX}_${plane}`).catch(() => {});
  rmSync(work, { recursive: true, force: true });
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

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ico": "image/x-icon"
};

function csp() {
  // Same policy as qxp-web (crates/qxp-web/src/web/serve.rs) plus the planes,
  // with Trusted Types enforced.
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
    // Enforced, not report-only: the app must run with Trusted Types on.
    "require-trusted-types-for 'script'",
    "trusted-types vue qxp2-worker qxchat-html",
    `connect-src 'self' ws://127.0.0.1:${WS_PORT} http://127.0.0.1:${WS_PORT}`
  ].join("; ");
}

/** runtime-config.json of the test static server (its signed configuration changes during the run). */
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
      // What `qxp web serve` publishes for a development directory (not a signed release).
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
    res.writeHead(200, {
      "content-type": MIME[extname(file)] || "application/octet-stream",
      "content-security-policy": csp(),
      "x-content-type-options": "nosniff",
      "cross-origin-opener-policy": "same-origin"
    });
    res.end(readFileSync(file));
  }).listen(WEB_PORT, "127.0.0.1");
}

function runSync(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.status !== 0) throw new Error(`${command} ${args[0] || ""} failed: ${result.stderr || result.stdout}`);
  return result.stdout;
}

/**
 * Signed release (minisign and SLH-DSA) → `qxp web install` → `qxp serve
 * --web`: the planes and the app on one listener, behind the relay.
 */
async function startServer(clientConfig) {
  const signer = process.env.QXP_MINISIGN_BIN || "minisign";
  const rsign = /Usage:\s*rsign\b/.test(`${spawnSync(signer, ["--help"], { encoding: "utf8" }).stdout || ""}${spawnSync(signer, ["--help"], { encoding: "utf8" }).stderr || ""}`);
  const keyDir = join(work, "sign");
  mkdirSync(keyDir);
  const pub = join(keyDir, "e2e.pub");
  const key = join(keyDir, "e2e.key");
  runSync(signer, rsign ? ["generate", "-W", "-f", "-p", pub, "-s", key] : ["-G", "-W", "-f", "-p", pub, "-s", key]);
  const out = runSync(
    process.execPath,
    [join(PROJECT_ROOT, "scripts/release.mjs"), "--out-dir", join(work, "release"), "--sign-key", key, "--verify-key", pub],
    { cwd: PROJECT_ROOT, env: { ...process.env, QXP_MINISIGN_PASSWORDLESS: "1", QXP_MINISIGN_BIN: signer } }
  );
  const archive = JSON.parse(out.slice(out.indexOf("{"))).archive;
  const version = /qxchat-web-(.+)\.tar$/.exec(archive)?.[1];
  const publicKey = readFileSync(pub, "utf8").trim().split(/\r?\n/).pop();
  // The post-quantum release signature: SLH-DSA key made on the
  // release machine, its key id logged with the release.
  const slhKey = join(keyDir, "release.slhkey");
  const generated = await run(["web", "release-keygen", "--secret-key", slhKey]);
  const slhPublicKey = /slhPublicKey = "([^"]+)"/.exec(generated)?.[1];
  const keyId = /key id[^:]*:\s*([0-9a-f]{64})/.exec(generated)?.[1];
  if (!slhPublicKey || !keyId) throw new Error(`release-keygen: ${generated}`);
  await run(["web", "release-sign", "--secret-key", slhKey, archive]);
  check("the release archive carries a minisign and an SLH-DSA signature", existsSync(`${archive}.minisig`) && existsSync(`${archive}.slhsig`));
  const root = join(work, "server");
  mkdirSync(join(root, "files"), { recursive: true });
  writeFileSync(join(root, "files/qxp2-client.json"), JSON.stringify(clientConfig));
  writeFileSync(join(root, "files/qxp2-signed.bin"), signedConfigs[1]);
  writeFileSync(
    join(root, "files/config.custom.toml"),
    [
      "[qxp2]",
      'clientConfig = "files/qxp2-client.json"',
      'signedConfig = "files/qxp2-signed.bin"',
      "",
      "[web]",
      'source = "release"',
      `version = "${version}"`,
      `publicKey = "${publicKey}"`,
      `slhPublicKey = "${slhPublicKey}"`,
      ""
    ].join("\n")
  );
  const env = { ...process.env, QXP_ROOT: root, RUST_LOG: "warn", PRODUCTION: "1" };
  const installed = runSync(BIN, ["web", "install", archive], { cwd: root, env });
  check("qxp web install verified the minisign and SLH-DSA signatures and installed the release", installed.includes(`installed qxchat-web ${version}`), installed.trim().split("\n").pop());
  webRoot = root;
  const start = async () => {
    await restartPlanes();
    return waitFor(async () => {
      const response = await fetch(`${APP_URL}runtime-config.json`);
      return response.ok ? response.json() : null;
    }, "qxp serve --web serving /app", 120000);
  };
  const runtime = await start();
  check(
    "server publishes the qxp2 section from the planes' client configuration",
    runtime.qxp2?.enabled === true && runtime.qxp2.feedId === clientConfig.feedId && runtime.qxp2.posteStatic === clientConfig.posteStatic && !("inviteBase" in runtime.qxp2)
  );
  check("server publishes the signed configuration (VIA)", runtime.qxp2?.signedConfig === signedConfigs[1].toString("base64"));
  // The operator logs the release it serves in the Vitrine: the core
  // checks the served version and manifest against the log.
  const served = await (await fetch(`${APP_URL}.well-known/qxchat-web.json`)).json();
  const logged = await run(["log-release", "--config", join(work, "planes.toml"), "--version", served.version, "--manifest-sha256", served.manifestSha256, "--slh-key-id", keyId]);
  check("the operator logged the served release and its SLH-DSA key id in the transparency log", served.version === version && /release .+ logged at index \d+/.test(logged), logged.trim());
  await waitCosigned(clientConfig);
  serveSigned = async (seq) => {
    writeFileSync(join(root, "files/qxp2-signed.bin"), signedConfigs[seq]);
    const again = await start();
    if (again.qxp2?.signedConfig !== signedConfigs[seq].toString("base64")) throw new Error(`qxp did not serve signed configuration ${seq}`);
  };
  const index = await fetch(APP_URL);
  const csp = index.headers.get("content-security-policy") || "";
  check(
    "server CSP lets the page reach the planes, and only them",
    csp.includes(`ws://127.0.0.1:${WS_PORT}`) && csp.includes("'wasm-unsafe-eval'") && !/connect-src[^;]*\*/.test(csp),
    /connect-src[^;]*/.exec(csp)?.[0] ?? ""
  );
  check("app served from a verified signed release", index.ok && Boolean(version));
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

/** Every request of each profile (path and time), for the animated emoji checks. */
const requestLogs = new Map();
/** When each profile's page finished its first load (the animation set must come after). */
const loadedAt = new Map();
const MAX_LOGGED_REQUESTS = 100000;
const EMOJI_BUNDLE = /\/assets\/noto-animated-[\w-]+\.bin$/;
// What fetching one emoji at a time would look like: an image, a Lottie file or an emoji path.
const PER_EMOJI = /emoji|lottie|\.(json|svg|webp|gif|png|avif)$/i;

/** Records the context's requests to other hosts in `foreignRequests`. */
async function guard(context, name) {
  watched.push((await guardForeignRequests(context, allowedHosts, name, foreignRequests)).watched);
}

async function openProfile(name, problems, { goto = true, locale = "en-US" } = {}) {
  const context = await browser.newContext({ locale, ignoreHTTPSErrors: INSECURE_TLS });
  await guard(context, name);
  const page = await context.newPage();
  pages.push({ name, page });
  page.on("pageerror", (e) => problems.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => {
    // The browser's own favicon request for a non-HTML page (runtime-config.json) is not the app's.
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) problems.push(`${name} console: ${m.text()} ${m.location().url}`);
  });
  page.on("load", () => loadedAt.set(page, Date.now()));
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`${name} HTTP ${r.status()} ${new URL(r.url()).pathname}`);
  });
  const log = [];
  requestLogs.set(page, log);
  context.on("request", (r) => {
    if (log.length < MAX_LOGGED_REQUESTS) log.push({ at: Date.now(), path: new URL(r.url()).pathname });
  });
  await watchMotion(page, name);
  await page.addInitScript(() => {
    // The CSP keeps blob: out of connect-src, so the harness keeps the
    // blobs behind the page's object URLs to read the avatar bytes.
    const blobs = new Map();
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      if (blob instanceof Blob) blobs.set(url, blob);
      return url;
    };
    window.__blobOf = (url) => blobs.get(url) ?? null;
    document.addEventListener("securitypolicyviolation", (e) => {
      window.__cspViolations = (window.__cspViolations || []).concat([`${e.disposition} ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}:${e.columnNumber} sample=${JSON.stringify(e.sample)}`]);
    });
  });
  if (goto) await page.goto(`${APP_URL}#/`);
  return { context, page };
}

/** Signs up through the arrival pages and saves the 24 words (typed back, once wrong first when `wrongFirst`); resolves to the words. */
async function register(page, login, password, name, { wrongFirst = false, text = TEXT.en, audited = false } = {}) {
  const visit = async (screen) => {
    if (audited) await audit(page, `arrival: ${screen}`);
  };
  await signUp(page, login, password, name, { visit });
  const words = await saveWords(page, { wrongFirst, visit });
  await page.getByRole("button", { name: text.invite }).waitFor({ timeout: 120000 });
  return words;
}

/** Logs in on a freshly loaded welcome page; resolves to "inbox" or the alert text. */
async function loginAs(page, login, password) {
  await page.goto(`${APP_URL}#/`);
  await page.reload();
  await signIn(page, login, password);
  const inbox = page.getByRole("button", { name: "New chat" });
  const alert = page.locator('[data-arrival="login"] [role=alert]');
  await Promise.race([inbox.waitFor({ timeout: 120000 }), alert.waitFor({ timeout: 120000 })]);
  return (await inbox.count()) ? "inbox" : (await alert.innerText()).trim();
}

/** Seq of the signed configuration in use, from the settings dialog. */
async function screenshot(page, name) {
  if (SCREENSHOTS) await page.screenshot({ path: join(SCREENSHOTS, `${name}.png`), animations: "disabled" });
}

function ktShots(page, name) {
  return viewShots(KT_SCREENSHOTS, page, name);
}

/** `page` at 1440x900 and 390x844, light and dark, saved in `dir` (nothing when unset). */
async function viewShots(dir, page, name) {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const viewport = page.viewportSize();
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [size, dimensions] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      await page.setViewportSize(dimensions);
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(dir, `${name}-${size}-${scheme}.png`), animations: "disabled" });
    }
  }
  await page.emulateMedia({ colorScheme: null });
  if (viewport) await page.setViewportSize(viewport);
}

/**
 * A 900x600 JPEG drawn by the page, with an EXIF segment that names a fake
 * GPS position: the avatar must come out square, WebP, without it.
 */
async function photoWithExif(page) {
  const jpeg = Buffer.from(
    await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 600;
      const g = canvas.getContext("2d");
      g.fillStyle = "#1565c0";
      g.fillRect(0, 0, 900, 600);
      g.fillStyle = "#ffb300";
      g.beginPath();
      g.arc(450, 300, 220, 0, Math.PI * 2);
      g.fill();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    })
  );
  const tiff = Buffer.concat([Buffer.from("Exif\0\0MM\0*\0\0\0\x08\0\0\0\0\0\0", "latin1"), Buffer.from("QXPGPS 48.8584N 2.2945E", "latin1")]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (tiff.length + 2) >> 8, (tiff.length + 2) & 0xff]), tiff]);
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
}

/** The bytes and size of the picture behind an `<img>` with a `blob:` URL. */
async function blobImage(locator) {
  return locator.evaluate(async (img) => {
    const blob = window.__blobOf(img.src);
    const bitmap = await createImageBitmap(blob);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { type: blob.type, width: bitmap.width, height: bitmap.height, size: bytes.length, head: String.fromCharCode(...bytes.subarray(0, 4), ...bytes.subarray(8, 12)), text: new TextDecoder("latin1").decode(bytes) };
  });
}

async function audit(page, screen) {
  // Decrypted pictures are blob: loads; let them finish before axe counts requests.
  await page.waitForFunction(() => [...document.querySelectorAll("img")].every((img) => img.complete), null, { timeout: 30000 });
  a11y.screens.push(screen);
  a11y.serverHosts = allowedHosts;
  await auditScreen(page, screen, a11y, SCREENSHOTS);
}

/** Leftovers of an untranslated text: a raw key, or an English text the scenario knows. */
function untranslated(text) {
  return [...text.matchAll(/\b(?:shell|qxp2|qr|errors)\.[a-zA-Z]+[a-zA-Z.]*/g), ...text.matchAll(/Invite someone|New chat|Settings|Conversations|Log out|Safety number|Recovery words/g)].map((m) => m[0]);
}

async function configSeqShown(page) {
  await openSettings(page, "about", "Settings", "dev");
  const seq = await page.locator("[data-config-seq]").innerText({ timeout: 30000 });
  await leaveSettings(page);
  return Number(seq);
}

/** Feed size the core has verified (diagnostics: counters only). */
async function feedSize(page) {
  const diag = await page.evaluate(() => window.__qxp2Diagnostics?.());
  return diag?.core?.feedSize ?? 0;
}

let lastInvite = "";

/** A new invitation link from the invitation dialog (left open). */
async function newInvite(page) {
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("menuitem", { name: "Add someone" }).click();
  await page.locator("[data-add-show]").click();
  const input = page.locator("input[data-invite-link]");
  const link = await waitFor(async () => (await input.count()) && input.inputValue(), "invitation link");
  if (link === lastInvite) throw new Error("the invitation dialog shows a link it showed before");
  lastInvite = link;
  return link;
}

/** Opens Settings (the navigation destination) and one of its sections; returns the section's pane. */
async function openSettings(page, section, settingsLabel = "Settings", subject = "") {
  await page.getByRole("button", { name: settingsLabel, exact: true }).click();
  await page.locator(`[data-settings-section="${section}"]`).click();
  const pane = page.locator(section === "badges" ? "[data-badges-page]" : `[data-settings-page="${section}"]`);
  await pane.waitFor({ timeout: 30000 });
  if (subject) await openSubject(page, subject);
  return pane;
}

/** Opens one bubble of a settings page (S/settings); the open one stays. */
async function openSubject(page, subject) {
  const waiting = page.locator(`[data-subject="${subject}"]`);
  if (await waiting.count()) await waiting.click();
}

/** The device's notification choice is `value`, and saved: it is disabled while the worker writes. */
function notifySaved(page, value) {
  return page.locator(`[data-device-notifications] [data-value="${value}"][aria-checked="true"]:not([disabled])`).waitFor({ timeout: 30000 });
}

/** Back to the chats from Settings. */
async function leaveSettings(page) {
  // The destination's name carries its unread count ("Chats 1 new", "Chats New").
  await page.getByRole("button", { name: /^Chats( \d+ new| New)?$/ }).click();
  await page.locator("[data-settings-home]").waitFor({ state: "detached", timeout: 30000 });
}

async function closeDialog(page) {
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
}

/** Picture of a QR code on one page, given to another page's scanner as a file. */
async function scanFrom(sourcePage, targetPage, selector = "[role=dialog] svg[data-qr]") {
  const code = sourcePage.locator(selector).first();
  await code.waitFor();
  // Let the dialog's opening animation finish before taking the picture.
  await sourcePage.waitForTimeout(500);
  const png = await code.screenshot({ animations: "disabled" });
  await targetPage.locator("input[data-qr-picture]").setInputFiles({ name: "code.png", mimeType: "image/png", buffer: png });
  await targetPage.waitForTimeout(300);
  if (await targetPage.getByText("No QR code found in this picture.").count()) throw new Error("QR picture not decoded");
}

function sameList(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/**
 * Every message of the open conversation already loaded, oldest first. The
 * list keeps only a window of them in the page (`data-above` counts those
 * above it), so this scrolls up as a reader would until none is left above,
 * from the latest, merging each window into the rows already read, then
 * jumps back to the latest. It stops before the top would load an older page.
 */
async function feedMessages(page) {
  return page.locator(".feed").first().evaluate(async (feed) => {
    const read = () =>
      [...feed.querySelectorAll("article.msg")].map((el) => ({
        id: el.getAttribute("data-message-id") ?? "",
        text: el.querySelector(".bubble__text")?.textContent ?? "",
        own: el.classList.contains("is-own"),
        status: el.getAttribute("data-status"),
      }));
    const above = () => Number(feed.getAttribute("data-above") ?? "0");
    const latest = async () => {
      const jump = () => feed.parentElement?.querySelector(".message-list__jump");
      jump()?.click();
      // On a busy machine the latest messages can take longer than this to be drawn.
      for (let t = 0; t < 40; t++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (!jump()) break;
      }
    };
    // Start from the latest message: the window may have been left higher up.
    await latest();
    let list = read();
    for (let step = 0; step < 100 && above() > 0; step++) {
      const was = above();
      feed.scrollTop = 0;
      feed.dispatchEvent(new Event("scroll"));
      for (let t = 0; t < 50 && above() === was; t++) await new Promise((resolve) => setTimeout(resolve, 20));
      const shown = read();
      const known = new Map(list.map((m) => [m.id, m]));
      const joint = shown.findIndex((m) => known.has(m.id));
      // Rows above the first one already read are older; the others refresh their status.
      for (const m of shown) if (known.has(m.id)) known.set(m.id, m);
      list = [...(joint < 0 ? shown : shown.slice(0, joint)), ...list.map((m) => known.get(m.id) ?? m)];
    }
    await latest();
    return list.map(({ text, own, status }) => ({ text, own, status }));
  });
}

/** The e2e database through the administrator role (operator-side tampering). */
function dbUrl() {
  const url = new URL(PG);
  url.pathname = `/${DB}`;
  return url.toString();
}

/** Opens the settings, writes a backup now and returns its version. */
async function backupNow(page, { audited = false } = {}) {
  await openSettings(page, "devices", "Settings", "words");
  await page.getByRole("button", { name: "Back up now" }).click();
  const version = await page.locator("[data-backup-written]").getAttribute("data-version", { timeout: 120000 });
  if (audited) await audit(page, "settings, backup written");
  await leaveSettings(page);
  return Number(version ?? NaN);
}

function conversation(page, name) {
  return page.getByRole("option", { name: new RegExp(name) });
}

/** Picks a file as a person does: it goes to the chat whose picker was opened. */
async function attachFile(page, file) {
  const chooser = page.waitForEvent("filechooser", { timeout: 30000 });
  await page.locator("[data-tray-open]").click();
  await page.locator('[data-tray="file"]').click();
  await (await chooser).setFiles(file);
}

/** Opens the open conversation's info (a pane or a sheet) and picks an item, by its name or a selector. */
async function conversationMenu(page, item) {
  const info = page.locator(".chat-info");
  if (!(await info.isVisible())) await page.locator(".conversation-header").getByRole("button", { name: "Chat info" }).click();
  await (item.startsWith("[") ? info.locator(item) : info.getByRole("button", { name: item, exact: true })).click();
}

/** The current account's sealed message pages, read from IndexedDB: [conversation, index, bytes]. */
async function vaultPages(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("qxp-store");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const reg = db.transaction("meta", "readonly").objectStore("meta").get("registry");
          reg.onsuccess = () => {
            const id = reg.result?.current;
            const store = db.transaction("pages", "readonly").objectStore("pages");
            const range = IDBKeyRange.bound([id], [id, []]);
            const keys = store.getAllKeys(range);
            const values = store.getAll(range);
            values.onsuccess = () => {
              db.close();
              resolve(keys.result.map((k, i) => ({ conversation: k[1], index: k[2], bytes: Array.from(new Uint8Array(values.result[i])) })));
            };
            values.onerror = () => reject(values.error);
          };
        };
      })
  );
}

/** Loads every older page of the open conversation ("Show older messages" until it is gone). */
async function loadAllOlder(page) {
  await page.locator(".feed article.msg").first().waitFor({ timeout: 120000 });
  const button = page.locator("[data-older-messages]");
  const firstId = () => page.locator(".feed article.msg").first().getAttribute("data-message-id");
  // The list shows a window of messages: an older page shows as a new first row.
  for (let i = 0; i < 20 && (await button.count()) > 0; i++) {
    const before = await firstId();
    // Scrolling the button into view reaches the top, which loads the page
    // by itself; when that was the last one the button goes away mid-click.
    await button.click({ timeout: 10000 }).catch(async (err) => {
      if ((await button.count()) > 0) throw err;
    });
    await waitFor(async () => (await firstId()) !== before || (await button.count()) === 0, "older messages loaded", 60000);
  }
  return (await button.count()) === 0;
}

/** The current account's slot and sealed state, read from IndexedDB (schema 3). */
async function vaultRecord(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("qxp-store");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const reg = db.transaction("meta", "readonly").objectStore("meta").get("registry");
          reg.onsuccess = () => {
            const id = reg.result?.current;
            if (!id) {
              db.close();
              resolve({ id: null, bytes: [], accounts: reg.result?.accounts?.length ?? 0 });
              return;
            }
            const tx = db.transaction(["state", "keys"], "readonly");
            const state = tx.objectStore("state").get(id);
            const slot = tx.objectStore("keys").get(id);
            tx.oncomplete = () => {
              db.close();
              resolve({
                id,
                accounts: reg.result.accounts.length,
                bytes: Array.from(new Uint8Array(state.result || [])),
                mode: slot.result?.mode,
                wraps: (slot.result?.wraps || []).map((w) => w.kind),
                extractable: slot.result?.key?.extractable,
                algorithm: slot.result?.key?.algorithm?.name
              });
            };
          };
        };
      })
  );
}

/** With the web client (full stack, once the release is installed): `qxp serve --web` under QXP_ROOT. */
let webRoot = "";

/** Starts `qxp serve` on the test database (again after a restart: same keys, same data). */
async function spawnPlanes() {
  let log = "";
  const web = webRoot ? ["--web"] : [];
  planes = spawn(
    BIN,
    ["serve", "--config", join(work, "planes.toml"), "--listen", `127.0.0.1:${PLANES_PORT}`, "--vitrine-listen", `127.0.0.1:${VITRINE_PORT}`, ...web],
    {
      stdio: ["ignore", "pipe", "pipe"],
      cwd: webRoot || work,
      env: { ...process.env, RUST_LOG: "info", ...(webRoot ? { QXP_ROOT: webRoot, PRODUCTION: "1" } : {}) }
    }
  );
  const append = (d) => {
    log += d;
    planesLog += d;
  };
  planes.stdout.on("data", append);
  planes.stderr.on("data", append);
  await waitFor(() => log.includes("planes listening"), "planes start", 300000);
}

/** Stops the planes process (SIGTERM, then waits for its exit) and starts it again. */
async function restartPlanes() {
  const old = planes;
  const exited = new Promise((resolve) => old.once("exit", resolve));
  old.kill("SIGTERM");
  await exited;
  await spawnPlanes();
}

/**
 * TCP relay browser → planes; `cut(ms)` drops every connection and refuses
 * new ones for `ms` (Infinity: until `restore()`).
 */
function startRelay() {
  const sockets = new Set();
  let cutUntil = 0;
  const server = createTcpServer((client) => {
    if (Date.now() < cutUntil) {
      client.destroy();
      return;
    }
    const upstream = tcpConnect(PLANES_PORT, "127.0.0.1");
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("close", () => {
        sockets.delete(s);
        client.destroy();
        upstream.destroy();
      });
      s.on("error", () => {
        client.destroy();
        upstream.destroy();
      });
    }
    client.pipe(upstream);
    upstream.pipe(client);
  }).listen(WS_PORT, "127.0.0.1");
  return {
    restore() {
      cutUntil = 0;
    },
    cut(ms) {
      cutUntil = Date.now() + ms;
      for (const s of sockets) s.destroy();
    },
    close() {
      for (const s of sockets) s.destroy();
      server.close();
    }
  };
}

/** Local planes (fresh databases) and, in full-stack mode, the real server. */
const channelDir = join(work, "channel");
/** `--rpc` and `--poste-static` of the channel tool, once the planes run. */
let channelRpc = [];

/** Runs the channel tool; resolves with its standard output. */
function runTool(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(CHANNEL_TOOL, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    const timer = setTimeout(() => p.kill("SIGKILL"), 60000);
    p.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`channel tool ${args[0]}: exit ${code}: ${err.trim().split("\n").pop()}`));
    });
  });
}

async function startLocal() {
  // The operator creates the one database: a schema and a login role per
  // plane, passwords in files.
  const passwordDir = join(work, "pg");
  await run(["db-init", "--admin-url", PG, "--database", DB, "--password-dir", passwordDir, "--role-prefix", ROLE_PREFIX]);
  const admin = new URL(PG);
  const roleUrl = (plane) => {
    const url = new URL(PG);
    url.username = `${ROLE_PREFIX}_${plane}`;
    url.password = readFileSync(join(passwordDir, `pg_${plane}`), "utf8").trim();
    url.pathname = `/${DB}`;
    return url.toString();
  };
  const keyDir = join(work, "keys");
  const channelRoot = (await runTool(["keygen", "--dir", channelDir])).trim();
  const planesToml = (url) =>
    [
      `key_dir = "${keyDir}"`,
      ...PLANES.map((plane) => `${plane}_db = "${url(plane)}"`),
      `vitrine_url = "http://127.0.0.1:${VITRINE_PORT}"`,
      `issuer = "guichet.e2e.test"`,
      `origin = "poste.e2e.test"`,
      `allowed_origins = ["${WEB_ORIGIN}"]`,
      `channel_root = "${channelRoot}"`,
      ...(process.env.QXP_E2E_FAST ? [`checkpoint_interval_ms = 200`, `checkpoint_heartbeat_ms = 1000`] : [])
    ].join("\n");
  await run(["keygen", "--key-dir", keyDir]);
  // A plane connected as a superuser (the administrator URL) refuses to start.
  admin.pathname = `/${DB}`;
  writeFileSync(join(work, "planes-superuser.toml"), planesToml(() => admin.toString()));
  const refused = await new Promise((resolve) => {
    const p = spawn(BIN, ["serve", "--config", join(work, "planes-superuser.toml"), "--listen", `127.0.0.1:${PLANES_PORT}`, "--vitrine-listen", `127.0.0.1:${VITRINE_PORT}`], {
      stdio: ["ignore", "pipe", "pipe"]
    });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    const timer = setTimeout(() => p.kill("SIGKILL"), 60000);
    p.on("exit", (code) => {
      clearTimeout(timer);
      resolve(code === 0 || code === null ? `still running: ${out}` : out);
    });
  });
  check("a plane connected with a superuser role refuses to start", /superuser/.test(refused), refused.trim().split("\n").pop());
  writeFileSync(join(work, "planes.toml"), planesToml(roleUrl));
  await spawnPlanes();
  relay = startRelay();
  // The signed configuration carries the invitation base of this app: the
  // core builds invitation links from it, not from the page's location.
  const clientJson = await run([
    "client-config",
    "--config",
    join(work, "planes.toml"),
    "--ws-base",
    `ws://127.0.0.1:${WS_PORT}`,
    "--vitrine-base",
    `http://127.0.0.1:${WS_PORT}`,
    "--invite-base",
    `${APP_URL}#/join?invite=`
  ]);
  const clientConfig = JSON.parse(clientJson);
  check("the client configuration names the public channel", clientConfig.channel?.root === channelRoot, JSON.stringify(clientConfig.channel ?? null));
  channelRpc = ["--rpc", `ws://127.0.0.1:${PLANES_PORT}/v2/poste/rpc`, "--poste-static", clientConfig.posteStatic];
  await runTool(["init", "--dir", channelDir, ...channelRpc, "--name", "QxChat announcements", "--description", "News from the QxChat team.", "--moderator", "QxChat team"]);
  allowedHosts = serverHosts(clientConfig);
  writeFileSync(join(work, "client-config.json"), clientJson);
  signConfig = async (seq) => {
    const out = join(work, `signed-${seq}.bin`);
    const signed = await run(["sign-config", "--config", join(work, "planes.toml"), "--client-config", join(work, "client-config.json"), "--seq", String(seq), "--out", out]);
    if (!new RegExp(`signed configuration ${seq} logged`).test(signed)) throw new Error(signed);
    signedConfigs[seq] = readFileSync(out);
    await waitCosigned(clientConfig);
  };
  await signConfig(1);
  const { inviteBase: _unused, ...qxp2 } = clientConfig;
  if (FULL_STACK) await startServer(clientConfig);
  else {
    const document = (seq) => JSON.stringify({ schema: 1, qxp2: { enabled: true, ...qxp2, signedConfig: signedConfigs[seq].toString("base64") } });
    runtimeDocument = document(1);
    serveSigned = async (seq) => {
      runtimeDocument = document(seq);
    };
    web = serveDist();
  }

}

/**
 * Waits until the witnesses cosigned a log head covering everything logged
 * so far. A client syncs only up to the latest cosigned head, so one that
 * looks too early finds a new configuration or release missing from its
 * view; the local witness cosigns every 5 s.
 */
async function waitCosigned(config) {
  const base = config.vitrineUrl.replace(/\/+$/, "");
  const logged = (await (await fetch(`${base}/head`)).json()).tree_size;
  await waitFor(
    async () => (await (await fetch(`${base}/head?cosigned=${config.witnessThreshold}`)).json()).tree_size >= logged,
    `a log head of size ${logged} cosigned by ${config.witnessThreshold} witnesses`,
    30000
  );
}

/** The app's host and the planes' hosts of a client configuration. */
function serverHosts(config) {
  return hostsOf([APP_URL, config.guichetUrl, config.posteRpcUrl, config.posteFeedUrl, config.vitrineUrl]);
}

/** Waits until nothing animates on the page (bounded). */
async function motionSettled(page) {
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().activeDuration !== Infinity), null, { timeout: 10000, polling: 50 });
}

/** Traces a sheet's scrim and panel while `act` runs (a sheet only slides, it never scales). */
async function traceDialog(page, name, act) {
  await page.evaluate((n) => window.__qxpMotion.startTrace(n, [
    { selector: ".m3-sheet-scrim", prop: "opacity" },
    { selector: ".m3-sheet", prop: "translate" },
  ]), name);
  await act();
  await motionSettled(page);
  return maxSpeeds(await page.evaluate((n) => window.__qxpMotion.stopTrace(n), name));
}

/**
 * Interruptions: a dialog closed 50 ms after it opened
 * and reopened 50 ms into its exit turns back from where it is (no frame
 * faster than JUMP_RATIO times the uninterrupted motion), stays one element,
 * and the click that reopens it lands while the exit still runs. Then the
 * same flows under reduced motion, splash included.
 */
async function motionChecks(page, peer) {
  // The "Add someone" sheet, opened from the chats header (Settings is a destination, not a dialog).
  const settings = page.locator(".chat-list").getByRole("button", { name: "Add by QR code" });
  const open = await traceDialog(page, "open", () => settings.click());
  const close = await traceDialog(page, "close", () => page.keyboard.press("Escape"));
  const reference = open.map((v, i) => Math.max(v ?? 0, close[i] ?? 0));
  await page.evaluate(() => {
    document.addEventListener("click", () => {
      window.__qxpReopenedDuringExit = Boolean(document.querySelector(".motion-overlay[data-motion=\"leaving\"]"));
    }, { capture: true, once: true });
  });
  const interrupted = await traceDialog(page, "interrupted", async () => {
    await settings.click();
    await page.waitForTimeout(50);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(50);
    await settings.click({ timeout: 5000 });
  });
  const backdrops = await page.locator(".m3-sheet-scrim").count();
  const duringExit = await page.evaluate(() => window.__qxpReopenedDuringExit === true);
  const smooth = reference.every((ref, i) => (interrupted[i] ?? 0) <= ref * JUMP_RATIO + 1e-6);
  check(
    "a dialog closed while it opens and reopened while it closes turns back without a jump, as one element, and takes the click during its exit",
    smooth && backdrops === 1 && duringExit && reference.every((v) => v > 0),
    `peak speeds per ms (scrim opacity, panel translate): uninterrupted ${reference.map((v) => v.toFixed(4)).join("/")}, interrupted ${interrupted.map((v) => (v ?? 0).toFixed(4)).join("/")}; ${backdrops} backdrop(s); click during exit ${duringExit}`
  );
  await closeDialog(page);
  await motionSettled(page);

  const before = motionViolations.length;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
  // The scenario goes on in this conversation.
  await conversation(page, peer).click({ timeout: 120000 });
  await page.locator(".conversation-header").getByText("verified").waitFor({ timeout: 60000 });
  await openSettings(page, "privacy", "Settings", "verify");
  await page.locator("[data-safety-numbers]").waitFor({ timeout: 30000 });
  await leaveSettings(page);
  await settings.click();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await settings.hover();
  await motionSettled(page);
  const seen = await page.evaluate(() => window.__qxpMotion.animationsSeen);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const reducedFaults = motionViolations.slice(before).filter((v) => v.kind === "reduced");
  check(
    "reduced motion: nothing moves, grows or loops, no fade outlasts the fast effects spring (reload, splash, dialogs, hover)",
    reducedFaults.length === 0 && seen > 0,
    `${seen} animations sampled; ${reducedFaults.map((v) => v.detail).join(" | ")}`
  );
}

/** Checks a deployed instance before the browser scenario. */
async function checkRemote() {
  const response = await fetch(`${APP_URL}runtime-config.json`);
  const runtime = response.ok ? await response.json() : {};
  check("deployment publishes a qxp2 section", runtime.qxp2?.enabled === true, response.status === 200 ? "" : `HTTP ${response.status}`);
  const index = await fetch(APP_URL);
  const csp = index.headers.get("content-security-policy") || "";
  const hsts = index.headers.get("strict-transport-security") || "";
  check("deployment CSP allows WebAssembly and the planes only", csp.includes("'wasm-unsafe-eval'") && !/connect-src[^;]*\*/.test(csp));
  check("deployment is served over HTTPS with HSTS", APP_URL.startsWith("https://") && hsts.includes("max-age="));
  if (!runtime.qxp2?.enabled) throw new Error("qxp.2 is not enabled on this deployment");
  allowedHosts = serverHosts(runtime.qxp2);
  for (const [name, url] of [["vitrine", `${runtime.qxp2.vitrineUrl}/head`]]) {
    const r = await fetch(url);
    check(`${name} answers publicly`, r.ok);
  }
  const publish = await fetch(`${runtime.qxp2.vitrineUrl}/publish`, { method: "POST", body: "x" });
  check("vitrine publication is not reachable from the internet", publish.status === 404 || publish.status === 403 || publish.status === 405);
}

try {
  if (REMOTE) await checkRemote();
  else await startLocal();

  if (!REMOTE) {
    // axe-core belongs to this harness: the built app must not carry it.
    const files = readdirSync(DIST, { recursive: true }).map((f) => join(DIST, f)).filter((f) => statSync(f).isFile());
    const carrying = files.filter((f) => /axe-core|Deque Systems/.test(readFileSync(f, "latin1")));
    check("the built app carries no axe-core (test harness only)", files.length > 0 && carrying.length === 0, carrying.join(", "));
  }

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    // The full browser in its new headless mode: the headless shell answers
    // "denied" to Notification.permission whatever was granted.
    ...(process.env.CHROMIUM ? {} : { channel: "chromium" }),
    // Staging with a private CA: QXP_E2E_HOST_RULES="MAP host 127.0.0.1".
    args: process.env.QXP_E2E_HOST_RULES ? [`--host-resolver-rules=${process.env.QXP_E2E_HOST_RULES}`] : []
  });
  const problems = [];

  // The guard itself, on a page that does reach for another host in every
  // way (font, images, fetch, WebSockets, workers): it must catch each one.
  const probe = await probeGuard(browser, createServer);
  check(
    "the foreign-request guard catches a font, images, fetch, WebSockets and workers on a probe page, and passes a clean one",
    PROBE_PATHS.every((p) => probe.caughtPaths.includes(p)) && probe.clean.length === 0,
    `caught ${probe.caughtPaths.join(",")}; clean page: ${describeForeign(probe.clean)}`
  );

  // SIG: a page below the server's minimum version does not start; an
  // unsigned build says so; a signed release shows no integrity banner.
  const old = await openProfile("old", problems, { goto: false });
  await old.page.route("**/.well-known/qxchat-web.json", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ version: "999.0.0", manifestSha256: "0".repeat(64), source: "release", minVersion: "999.0.0" }) })
  );
  await old.page.goto(`${APP_URL}#/`);
  await old.page.locator('[data-release="belowMinimum"]').waitFor({ timeout: 60000 });
  await audit(old.page, "release refused");
  check("a version below the server's minimum is refused before anything starts", (await old.page.getByRole("button", { name: "Create an account" }).count()) === 0 && (await old.page.evaluate(async () => (await indexedDB.databases()).length)) === 0);
  await old.context.close();

  // A reload while runtime-config.json is in flight cancels that fetch; the
  // page being left must not report it as a failure.
  const reloadProblems = [];
  const early = await openProfile("reload-early", reloadProblems, { goto: false });
  let configFetches = 0;
  let configHeld;
  const configRequested = new Promise((resolve) => (configHeld = resolve));
  await early.page.route("**/runtime-config.json", async (route) => {
    if (configFetches++ === 0) {
      configHeld();
      await new Promise((r) => setTimeout(r, 3000));
    }
    // The first request was cancelled by the reload: nothing left to answer.
    await route.continue().catch(() => {});
  });
  await early.page.goto(`${APP_URL}#/`, { waitUntil: "commit" });
  await configRequested;
  await early.page.reload({ waitUntil: "commit" });
  await early.page.locator("html[data-runtime-config]").waitFor({ state: "attached", timeout: 60000 });
  const earlySource = await early.page.evaluate(() => document.documentElement.dataset.runtimeConfig);
  check(
    "a reload during the runtime-config fetch reports no error and loads the configuration",
    configFetches >= 2 && earlySource !== "defaults" && reloadProblems.length === 0,
    `${configFetches} fetches, source ${earlySource}; ${reloadProblems.join(" | ")}`
  );
  await early.context.close();

  // The main button of the welcome page stays readable in every language and theme.
  const tabContrast = [];
  for (const locale of ["en-US", "fr-FR", "es-ES", "ru-RU", "pl-PL"]) {
    const profile = await openProfile(`tabs-${locale}`, problems, { locale });
    const selected = profile.page.locator("[data-arrival-create]");
    await selected.waitFor({ timeout: 60000 });
    for (const scheme of ["light", "dark"]) {
      await profile.page.emulateMedia({ colorScheme: scheme });
      await profile.page.waitForFunction((want) => document.documentElement.dataset.theme === want, scheme, { timeout: 10000 });
      // The colours ease to the new theme: measure once the button's transitions end.
      await selected.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      // The button's fill may sit on an inner container (M3 button): measure the
      // first painted background and the colour of the label text itself.
      const style = await selected.evaluate((el) => {
        const painted = [el, ...el.querySelectorAll("*")].find((node) => getComputedStyle(node).backgroundColor !== "rgba(0, 0, 0, 0)") ?? el;
        const label = [...el.querySelectorAll("*")].find((node) => [...node.childNodes].some((c) => c.nodeType === Node.TEXT_NODE && c.textContent.trim())) ?? el;
        return { color: getComputedStyle(label).color, background: getComputedStyle(painted).backgroundColor, label: el.textContent.trim() };
      });
      tabContrast.push({ locale, scheme, label: style.label, ratio: Number(contrastRatio(style.color, style.background).toFixed(2)) });
    }
    await profile.context.close();
  }
  check(
    "the main button of the welcome page has a text contrast of at least 4.5:1 in light and dark, in en, fr, es, ru and pl",
    tabContrast.length === 10 && tabContrast.every((c) => c.ratio >= 4.5),
    tabContrast.map((c) => `${c.locale}/${c.scheme} ${c.ratio}`).join(", ")
  );

  // On a touch screen every onboarding control is at least 48 px (Material touch target).
  {
    const touch = await browser.newContext({ locale: "en-US", isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
    await guard(touch, "touch");
    const page = await touch.newPage();
    await page.goto(`${APP_URL}#/`);
    await page.locator("[data-arrival-create]").waitFor({ timeout: 60000 });
    const small = await touchTargetsBelow(page);
    await openRecovery(page);
    small.push(...(await touchTargetsBelow(page)));
    await page.locator(".pile__back").click();
    await page.locator('[data-arrival="login"]').waitFor({ timeout: 60000 });
    small.push(...(await touchTargetsBelow(page)));
    check("on a touch screen the arrival fields and buttons are at least 48 px", small.length === 0, small.map((t) => `${t.control} "${t.name}" ${t.size}`).join(", "));
    await touch.close();
  }

  const alice = await openProfile("alice", problems);
  const bob = await openProfile("bob", problems);
  const carol = await openProfile("carol", problems);
  const suffix = randomBytes(3).toString("hex");

  // A browser set to Polish shows the whole app in Polish, from onboarding to settings.
  if (SCREENSHOTS) mkdirSync(SCREENSHOTS, { recursive: true });
  const polish = await openProfile("polish", problems, { locale: "pl-PL" });
  const pl = polish.page;
  await pl.getByRole("button", { name: TEXT.pl.register }).waitFor({ timeout: 60000 });
  await screenshot(pl, "pl-onboarding");
  const onboardingLeft = untranslated(await pl.locator("body").innerText());
  const pageLang = await pl.evaluate(() => document.documentElement.lang);
  check("the page language follows the interface language (html lang=pl)", pageLang === "pl", pageLang);
  let rule = "";
  await signUp(pl, `polka${suffix}`, "polskie hasło do konta", "Zofia", { visit: async (screen) => {
    onboardingLeft.push(...untranslated(await pl.locator("body").innerText()));
    if (screen === "password") rule = (await pl.locator("#arrival-status").innerText()).trim();
  } });
  await saveWords(pl);
  await pl.getByRole("button", { name: TEXT.pl.invite }).waitFor({ timeout: 120000 });
  check("the browser language pl is detected; the password rule uses the Polish plural (10 znaków)", rule === "Co najmniej 10 znaków", rule);
  await screenshot(pl, "pl-inbox");
  const inboxLeft = untranslated(await pl.locator("body").innerText());
  const look = await openSettings(pl, "appearance", TEXT.pl.settings, "text");
  const settingsText = await pl.locator("[data-settings-home]").innerText() + "\n" + await look.innerText();
  await screenshot(pl, "pl-settings");
  const settingsLeft = untranslated(settingsText);
  check("the language menu shows Polski", settingsText.includes("Polski"), settingsText.slice(0, 200));
  check(
    "onboarding, recovery, inbox and settings show no raw key or English text in Polish",
    onboardingLeft.length + inboxLeft.length + settingsLeft.length === 0,
    JSON.stringify({ onboardingLeft, inboxLeft, settingsLeft })
  );
  await polish.context.close();
  await alice.page.locator("[data-arrival-create]").waitFor({ timeout: 60000 });
  await audit(alice.page, "arrival: welcome");
  await openRecovery(alice.page);
  await audit(alice.page, "arrival: recovery");
  await alice.page.locator(".pile__back").click();
  await alice.page.locator('[data-arrival="login"]').waitFor({ timeout: 60000 });
  await audit(alice.page, "arrival: login");
  await alice.page.locator(".pile__back").click();
  await register(alice.page, `alice${suffix}`, "alice web password", "Alice", { audited: true });
  await audit(alice.page, "chat list, empty");
  await register(bob.page, `bob${suffix}`, "bob web password", "Bob");
  const carolWords = await register(carol.page, `carol${suffix}`, "carol web password", "Carol", { wrongFirst: true });
  check("profiles registered through the WebAssembly core", true);
  // The animation set (9.7 MB) waits for a conversation: nothing of it so far.
  const bundlesOf = (page) => (requestLogs.get(page) ?? []).filter((r) => EMOJI_BUNDLE.test(r.path));
  await new Promise((r) => setTimeout(r, 6000));
  check("animated emoji: nothing fetched before a conversation is opened", [alice, bob, carol].every(({ page }) => bundlesOf(page).length === 0));
  check("recovery words (REC): 24 words drawn on the device, a wrong word refused, then registered", new Set(carolWords).size > 12 && carolWords.every((w) => /^[a-z]{3,8}$/.test(w)));
  // The core's release check runs once the worker is up.
  const releaseLog = await waitFor(async () => {
    const value = await alice.page.locator("[data-release-log]").getAttribute("data-release-log");
    return value && value !== "checking" && value !== "unknown" ? value : FULL_STACK || REMOTE ? null : value;
  }, "release log check", 60000);
  if (FULL_STACK || REMOTE) check("the core finds the served release in the public transparency log", releaseLog === "logged", releaseLog);
  const banners = alice.page.locator("[data-release]");
  const releaseBanner = (await banners.count()) ? await banners.first().getAttribute("data-release") : null;
  check(
    FULL_STACK || REMOTE ? "a signed release served by qxp serve --web shows no integrity banner" : "a development build is flagged as not a signed release",
    FULL_STACK || REMOTE ? releaseBanner === null : releaseBanner === "unsigned",
    String(releaseBanner)
  );

  const link = await newInvite(alice.page);
  check("invitation link carries the secret in the fragment only", /#\/join\?invite=[A-Za-z0-9_-]{43}$/.test(link), link.replace(/invite=.*/, "invite=…"));
  check("invitation shown as a QR code", (await alice.page.locator("[role=dialog] svg[data-qr]").count()) === 1);
  await audit(alice.page, "invite dialog, link");
  await closeDialog(alice.page);

  // Bob opens the link: the app offers to accept it.
  await bob.page.goto(link);
  await bob.page.getByRole("dialog").getByRole("button", { name: "Accept" }).waitFor({ timeout: 60000 });
  await audit(bob.page, "invite dialog, accept a link");
  await bob.page.getByRole("dialog").getByRole("button", { name: "Accept" }).click();
  // The inviter's name arrives with their first message: "(no name)" until then.
  await conversation(bob.page, "Alice|\\(no name\\)").first().waitFor({ timeout: 120000 });
  await conversation(alice.page, "Bob").waitFor({ timeout: 120000 });
  check("contacts established on both sides (link)", true);

  // Carol scans a second invitation's QR code from a picture.
  await newInvite(alice.page);
  await carol.page.getByRole("button", { name: "New chat" }).click();
  await carol.page.getByRole("menuitem", { name: "Add someone" }).click();
  await carol.page.locator("[data-add-use]").click();
  await carol.page.getByRole("button", { name: "Scan an invitation QR code" }).click();
  await carol.page.locator("input[data-qr-picture]").waitFor({ state: "attached" });
  await audit(carol.page, "invite dialog, scan");
  await scanFrom(alice.page, carol.page);
  await conversation(carol.page, "Alice|\\(no name\\)").first().waitFor({ timeout: 120000 });
  await closeDialog(alice.page);
  await conversation(alice.page, "Carol").waitFor({ timeout: 120000 });
  check("contact established by scanning the invitation QR code", true);
  // Then once, whole, at idle, with no emoji on screen: never again.
  {
    await conversation(carol.page, "Alice|\\(no name\\)").first().click();
    await waitFor(async () => bundlesOf(carol.page).length > 0, "the animation set fetched once a conversation is open", 60000);
    await new Promise((r) => setTimeout(r, 3000));
    check("animated emoji: exactly one full download, after the first load, with no emoji on screen", bundlesOf(carol.page).length === 1 && bundlesOf(carol.page)[0].at >= (loadedAt.get(carol.page) ?? Infinity) && (await carol.page.locator("span.emoji").count()) === 0);
  }

  // The same with the camera: Chromium's fake capture device plays a
  // picture of Alice's invitation QR code (MJPEG), in a separate browser.
  await newInvite(alice.page);
  const shot = alice.page.locator("[role=dialog] svg[data-qr]").first();
  await alice.page.waitForTimeout(500);
  // Even dimensions: the fake capture device converts frames to YUV 4:2:0.
  const box = await shot.boundingBox();
  const even = (n) => 2 * Math.ceil(n / 2);
  const clip = { x: Math.floor(box.x), y: Math.floor(box.y), width: even(box.width + 1), height: even(box.height + 1) };
  const jpeg = await alice.page.screenshot({ type: "jpeg", quality: 95, animations: "disabled", clip });
  const camFile = join(work, "camera.mjpeg");
  writeFileSync(camFile, Buffer.concat(Array.from({ length: 30 }, () => jpeg)));
  if (process.env.QXP_E2E_DEBUG_DIR) writeFileSync(join(process.env.QXP_E2E_DEBUG_DIR, "camera.jpg"), jpeg);
  camBrowser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${camFile}`]
  });
  const frankContext = await camBrowser.newContext({ locale: "en-US", ignoreHTTPSErrors: INSECURE_TLS });
  await guard(frankContext, "frank");
  await frankContext.grantPermissions(["camera", "microphone"], { origin: new URL(APP_URL).origin });
  const frank = { context: frankContext, page: await frankContext.newPage() };
  pages.push({ name: "frank", page: frank.page });
  frank.page.on("pageerror", (e) => problems.push(`frank pageerror: ${e.message}`));
  await watchMotion(frank.page, "frank");
  await frank.page.goto(`${APP_URL}#/`);
  await register(frank.page, `frank${suffix}`, "frank web password", "Frank");
  await frank.page.getByRole("button", { name: "New chat" }).click();
  await frank.page.getByRole("menuitem", { name: "Add someone" }).click();
  await frank.page.locator("[data-add-use]").click();
  await frank.page.getByRole("button", { name: "Scan an invitation QR code" }).click();
  await frank.page.getByRole("button", { name: "Scan with the camera" }).click();
  await conversation(frank.page, "Alice|\\(no name\\)").first().waitFor({ timeout: 120000 }).catch(async (error) => {
    // Seen once in six runs: say whether the camera gave pictures, and keep the one it was fed.
    console.log(`scanner diagnostics: ${await frank.page.evaluate(() => { const v = document.querySelector(".ui-qr-scanner__video"); return JSON.stringify({ ready: v?.readyState, paused: v?.paused, at: v?.currentTime, w: v?.videoWidth, h: v?.videoHeight, live: v?.srcObject?.getTracks().map((t) => `${t.readyState} muted=${t.muted}`) }); })}`);
    if (process.env.QXP_E2E_DEBUG_DIR) await frank.page.locator(".ui-qr-scanner__video").screenshot({ path: join(process.env.QXP_E2E_DEBUG_DIR, "camera-seen.png"), timeout: 5000 }).catch(() => undefined);
    throw error;
  });
  await closeDialog(alice.page);
  await conversation(alice.page, "Frank").waitFor({ timeout: 120000 });
  check("contact established by scanning the invitation QR code with the camera", true);

  // Voice notes: Frank's browser has a fake microphone (a beep).
  // A held press records and sends on release; the keyboard starts a locked
  // recording and sends it on the second press. Alice gets both with the
  // sender's waveform and plays them as WAV decoded on her page.
  {
    await conversation(frank.page, "Alice|\\(no name\\)").first().click();
    await conversation(alice.page, "Frank").click();
    const mic = frank.page.locator("button[data-record]");
    await mic.waitFor({ timeout: 30000 });
    await mic.hover();
    await frank.page.mouse.down();
    await frank.page.locator('[data-voice-phase="held"] [role="timer"]').waitFor({ timeout: 15000 });
    await frank.page.waitForTimeout(2000);
    check("holding the microphone shows the recorder with its clock and the slide hint", (await frank.page.locator(".voice-rec__hint").innerText()).includes("Slide left to cancel"));
    await frank.page.mouse.up();
    await frank.page.locator('[data-voice-phase]').waitFor({ state: "detached", timeout: 30000 });
    await frank.page.locator('.feed [data-attachment="voice"]').first().waitFor({ timeout: 60000 });
    check("releasing the held microphone sends the note", true);

    await mic.focus();
    await frank.page.keyboard.press("Enter");
    await frank.page.locator('[data-voice-phase="locked"]').waitFor({ timeout: 15000 });
    check("the keyboard starts a locked recording with a delete button", (await frank.page.locator("[data-voice-cancel]").count()) === 1 && (await mic.getAttribute("aria-label")) === "Send voice message");
    await audit(frank.page, "voice note recording, locked");
    await frank.page.waitForTimeout(1500);
    await mic.press("Enter");
    await waitFor(async () => (await frank.page.locator('.feed [data-attachment="voice"]').count()) === 2, "Frank's second voice note in his feed", 60000);

    const notes = alice.page.locator('.feed [data-attachment="voice"]');
    await waitFor(async () => (await notes.count()) === 2, "two voice notes at Alice", 180000);
    const first = notes.first();
    const action = first.locator('[data-attachment-action="download"]');
    if (await action.count()) await action.click();
    const audioEl = first.locator("audio[data-voice-audio]");
    await audioEl.waitFor({ state: "attached", timeout: 180000 });
    const wave = await first.locator("[data-voice-wave] > i").evaluateAll((bars) => bars.map((b) => b.style.blockSize));
    check("the received note draws the sender's waveform, not a made-up one", wave.length > 1 && wave.length <= 64 && new Set(wave).size > 1, `${wave.length} bars`);
    const seconds = await waitFor(async () => {
      const d = await audioEl.evaluate((a) => a.duration);
      return Number.isFinite(d) && d > 0 ? d : null;
    }, "the decoded note's duration", 30000);
    check("the note decodes to about the two seconds Frank held", seconds > 1.2 && seconds < 3.5, `${seconds.toFixed(2)} s`);
    // The speed shows once the note plays.
    await first.locator(".att-voice__play").click();
    await first.locator("[data-voice-speed]").click();
    check("the speed button steps to 1.5x", (await first.locator("[data-voice-speed]").innerText()).startsWith("1.5"));
    const played = await waitFor(async () => {
      const t = await audioEl.evaluate((a) => a.currentTime);
      return t > 0.2 ? t : null;
    }, "the note playing", 15000);
    check("the note plays (WAV decoded from its Opus frames)", played > 0.2, `${played.toFixed(2)} s in`);
    await audit(alice.page, "conversation with voice notes");
    await screenshot(alice.page, "voice-notes");
  }
  await frankContext.close();

  await conversation(alice.page, "Bob").click();
  await alice.page.locator('textarea[name="message"]').fill("hello from Alice <b>not html</b>");
  await alice.page.getByRole("button", { name: "Send", exact: true }).click();
  await conversation(bob.page, "Alice").click();
  await bob.page.locator(".feed").getByText("hello from Alice <b>not html</b>").waitFor({ timeout: 120000 });
  check("message delivered and rendered as text", (await bob.page.locator(".feed b").count()) === 0);
  await bob.page.locator('textarea[name="message"]').fill("hi Alice");
  await bob.page.keyboard.press("Enter");
  await alice.page.locator(".feed").getByText("hi Alice").waitFor({ timeout: 120000 });
  await alice.page.locator(".feed").getByText("in the signed feed").first().waitFor({ timeout: 60000 });
  check("reply delivered (Enter sends); own message confirmed by the signed feed", true);

  // Send queue: 50 messages typed and entered as fast as the keyboard goes,
  // then a draft typed while they are still going out (send shaping holds
  // each one 0.5-3 s). All 50 arrive in the order entered and the draft is
  // never touched.
  {
    const box = alice.page.locator('textarea[name="message"]');
    for (let i = 1; i <= 50; i++) {
      await box.fill(`burst ${i}`);
      await box.press("Enter");
    }
    const field = await box.inputValue();
    await box.fill("draft kept while sending");
    await bob.page.locator(".feed").getByText("burst 50", { exact: true }).waitFor({ timeout: 300000 });
    const received = await bob.page.locator(".feed .bubble__text").evaluateAll((texts) => texts.map((text) => /^burst (\d+)$/.exec(text.textContent?.trim() ?? "")?.[1]).filter(Boolean).map(Number));
    const sentInOrder = received.length === 50 && received.every((n, i) => n === i + 1);
    check("50 messages sent fast all arrive, in the order entered", sentInOrder, `received ${received.join(",")}`);
    check("the field is free at once after Enter, and a draft typed during the sends is kept", field === "" && (await box.inputValue()) === "draft kept while sending", `field after the burst "${field}"`);
    await box.fill("");
  }
  await audit(alice.page, "conversation");
  await audit(bob.page, "chat list with a contact");

  // SAR: Alice attaches a photo carrying a GPS position in its EXIF block,
  // then a PDF. The photo leaves re-encoded without its hidden details:
  // Bob sees its preview, then the full image (automatic download: the
  // browser cannot tell Wi-Fi from mobile data); the bytes he holds are a
  // WebP without EXIF. The PDF needs Alice to accept that its hidden
  // details stay; Bob can only save it, never open it in the app.
  {
    const jpeg = Buffer.from(
      await alice.page.evaluate(async () => {
        const canvas = new OffscreenCanvas(640, 480);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#3a7";
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = "#fff";
        ctx.fillRect(40, 40, 200, 120);
        return [...new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 })).arrayBuffer())];
      })
    );
    // APP1 "Exif\0\0" + a TIFF header and a marker string standing for the GPS IFD.
    const gps = Buffer.from("QXP-E2E-GPS-48.8584N-2.2945E");
    const tiff = Buffer.concat([Buffer.from("Exif\0\0MM\0*\0\0\0\x08", "binary"), gps]);
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.from([(tiff.length + 2) >> 8, (tiff.length + 2) & 0xff]), tiff]);
    const photo = Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
    // The page's CSP keeps fetch() away from blob: URLs; the DevTools
    // protocol reads what the image element loaded instead.
    const cdp = await bob.context.newCDPSession(bob.page);
    const blobRequests = new Map();
    cdp.on("Network.responseReceived", (e) => {
      if (e.response.url.startsWith("blob:")) blobRequests.set(e.response.url, e.requestId);
    });
    await cdp.send("Network.enable");
    await attachFile(alice.page, { name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: photo });
    const ownImage = alice.page.locator('.feed [data-attachment="image"]').last();
    await ownImage.waitFor({ timeout: 120000 });
    await bob.page.locator('.feed [data-attachment="image"] [data-attachment-preview], .feed [data-attachment="image"] [data-attachment-image]').first().waitFor({ timeout: 180000 });
    check("a photo arrives with its preview first (SAR)", true);
    const full = bob.page.locator(".feed [data-attachment-image]").last();
    await full.waitFor({ timeout: 240000 });
    const src = await full.getAttribute("src");
    await waitFor(() => blobRequests.has(src), "the decrypted photo loaded by the page", 30000);
    const loaded = await cdp.send("Network.getResponseBody", { requestId: blobRequests.get(src) });
    await cdp.detach();
    const bytes = Buffer.from(loaded.body, loaded.base64Encoded ? "base64" : "binary");
    const webp = bytes.subarray(0, 4).toString("binary") === "RIFF" && bytes.subarray(8, 12).toString("binary") === "WEBP";
    check("the received photo is a WebP without the sender's EXIF block or GPS marker", webp && !bytes.includes(gps) && !bytes.includes(Buffer.from("Exif")), `${bytes.length} bytes, webp=${webp}`);
    // A shown photo has no caption: its name, if one travelled, would be its alt text.
    check("no file name travels with a photo", (await full.getAttribute("alt")) === "Photo", await full.getAttribute("alt"));

    const pdf = Buffer.concat([Buffer.from("%PDF-1.4\n% QxChat E2E\n"), randomBytes(2048), Buffer.from("\n%%EOF\n")]);
    await attachFile(alice.page, { name: "rapport final.pdf", mimeType: "application/pdf", buffer: pdf });
    await alice.page.locator("[data-unclean-notice]").waitFor();
    check("a PDF is not sent before the notice that its hidden details stay", (await alice.page.locator('.feed [data-attachment="file"]').count()) === 0);
    await audit(alice.page, "conversation with the hidden-details notice");
    await alice.page.locator("[data-unclean-send]").click();
    const card = bob.page.locator('.feed [data-attachment="file"]').last();
    await card.waitFor({ timeout: 180000 });
    check("the file card shows the sanitized name", (await card.locator("[data-attachment-name]").innerText()) === "rapport final.pdf");
    const save = card.locator('[data-attachment-action="save"]');
    if (!(await save.count())) await card.locator('[data-attachment-action="download"]').click({ timeout: 5000 }).catch(() => undefined);
    await save.waitFor({ timeout: 240000 });
    check("a PDF offers Save only: nothing opens it in the app (D-50)", (await card.locator("iframe, embed, object, img, video").count()) === 0);
    const [download] = await Promise.all([bob.page.waitForEvent("download", { timeout: 60000 }), save.click()]);
    const savedPath = await download.path();
    check("the saved PDF has exactly the bytes Alice picked", savedPath !== null && readFileSync(savedPath).equals(pdf) && download.suggestedFilename() === "rapport final.pdf");
    await audit(bob.page, "conversation with a photo and a file");
  }


  // Animated emoji: every animation comes in one bundle, fetched whole once
  // at idle after start (see above), whatever is on screen. Emoji inside
  // text stay static glyphs; an emoji-only message animates. Displaying
  // emoji asks the server for nothing else, so it cannot learn which emoji
  // a person reads.
  {
    const EMOJI = "😀😃😄😁😆😅🤣😂🙂😉😊😇🥰😍🤩😘😋😛😜🤪";
    const log = requestLogs.get(bob.page) ?? [];
    const bundlesBefore = log.filter((r) => EMOJI_BUNDLE.test(r.path)).length;
    const sentAt = Date.now();
    await alice.page.locator('textarea[name="message"]').fill(`emoji ${EMOJI}`);
    await alice.page.keyboard.press("Enter");
    const shown = bob.page.locator(".feed .bubble__text").filter({ hasText: "emoji 😀" });
    await shown.waitFor({ timeout: 120000 });
    check("animated emoji: 20 emoji inside text stay static glyphs",
      (await shown.locator(".emoji").count()) === 20 && (await shown.locator(".emoji.is-animated, canvas").count()) === 0);
    await alice.page.locator('textarea[name="message"]').fill("🎉");
    await alice.page.keyboard.press("Enter");
    const alone = bob.page.locator(".feed [data-emoji-only]").filter({ hasText: "🎉" }).last();
    await alone.waitFor({ timeout: 120000 });
    await waitFor(async () => (await alone.locator(".emoji.is-animated canvas").count()) === 1, "the emoji-only message animated on canvas", 60000);
    const bundles = log.filter((r) => EMOJI_BUNDLE.test(r.path));
    check("animated emoji: still the one full download after 21 emoji were shown",
      bundles.length === 1, `${bundlesBefore} before, ${bundles.map((r) => r.path).join(", ")}`);
    const after = log.filter((r) => r.at >= sentAt);
    const perEmoji = after.filter((r) => PER_EMOJI.test(r.path) && !EMOJI_BUNDLE.test(r.path));
    check("animated emoji: displaying 21 emoji made no request for any of them", perEmoji.length === 0,
      `${after.length} request(s) while the messages arrived and animated; per-emoji: ${perEmoji.map((r) => r.path).join(", ") || "none"}`);
    if (process.env.QXP_E2E_DEBUG_DIR) await bob.page.screenshot({ path: join(process.env.QXP_E2E_DEBUG_DIR, "emoji-message.png") });
    // A transition already running when the preference flips is not one reduced motion started.
    await motionSettled(bob.page);
    await bob.page.emulateMedia({ reducedMotion: "reduce" });
    await waitFor(async () => (await bob.page.locator(".emoji__frame").count()) === 0, "players released under reduced motion", 10000);
    check("animated emoji: with reduced motion every emoji is the static glyph", (await alone.locator(".emoji").count()) === 1 && (await bob.page.locator(".emoji.is-animated").count()) === 0);
    await bob.page.emulateMedia({ reducedMotion: "no-preference" });
  }

  await conversationMenu(alice.page, "[data-safety-open]");
  // The words show first; the 60 digits are under "Show as numbers".
  await alice.page.locator("[data-safety-words]").waitFor();
  await audit(alice.page, "safety number");
  await alice.page.getByRole("button", { name: "Show as numbers" }).click();
  const aliceDigits = (await alice.page.locator("[data-safety-digits]").innerText()).replace(/\s+/g, "");
  await conversationMenu(bob.page, "[data-safety-open]");
  await bob.page.getByRole("button", { name: "Show as numbers" }).click();
  const bobDigits = (await bob.page.locator("[data-safety-digits]").innerText()).replace(/\s+/g, "");
  check("identical 60-digit safety numbers", /^\d{60}$/.test(aliceDigits) && aliceDigits === bobDigits);
  await bob.page.getByRole("button", { name: "Scan their code" }).click();
  await scanFrom(alice.page, bob.page);
  await bob.page.locator('[data-safety-result="match"]').waitFor({ timeout: 30000 });
  await audit(bob.page, "safety number, match");
  await closeDialog(bob.page);
  await bob.page.locator(".conversation-header").getByText("verified").waitFor({ timeout: 30000 });
  check("safety number verified by scanning the other's QR code", true);
  // Carol scans the code of Alice's conversation with Bob: other keys.
  await conversation(carol.page, "Alice").click();
  await conversationMenu(carol.page, "[data-safety-open]");
  await carol.page.getByRole("button", { name: "Scan their code" }).click();
  await scanFrom(alice.page, carol.page);
  await carol.page.locator('[data-safety-result="mismatch"]').waitFor({ timeout: 30000 });
  await audit(carol.page, "safety number, mismatch");
  await closeDialog(carol.page);
  check("a safety code of another conversation is a mismatch and verifies nothing", (await carol.page.locator(".conversation-header").getByText("verified").count()) === 0);
  // The settings list one safety number per conversation, not the
  // identity key: Bob's number with Alice is the one of their conversation.
  await openSettings(bob.page, "privacy", "Settings", "verify");
  await bob.page.locator("[data-safety-numbers] button").first().click();
  await bob.page.getByRole("button", { name: "Show as numbers" }).click();
  const listed = (await bob.page.locator("[data-safety-digits]").innerText({ timeout: 30000 })).replace(/\s+/g, "");
  await audit(bob.page, "settings");
  await closeDialog(bob.page);
  await leaveSettings(bob.page);
  check("the settings show the per-conversation safety number, not the identity key", listed === bobDigits);
  await alice.page.getByRole("button", { name: "They match" }).click();
  await closeDialog(alice.page);
  await alice.page.locator(".conversation-header").getByText("verified").waitFor();
  await motionChecks(alice.page, "Bob");

  // Replies, edits and reactions travel inside MLS; the quote is rebuilt
  // from each device's own copy of the original.
  {
    const bubble = (page, text) => page.locator(".feed article.msg", { hasText: text }).last();
    // Reply and React sit on the bubble; quick reactions open from React,
    // the other actions from the More menu.
    const act = async (page, text, name) => {
      const msg = bubble(page, text);
      await msg.locator(".bubble").hover();
      const direct = msg.getByRole("button", { name, exact: true });
      if (await direct.count()) return direct.click();
      if (/^React with |^More reactions$/.test(name)) {
        await msg.getByRole("button", { name: "React", exact: true }).click();
        return direct.click();
      }
      await msg.getByRole("button", { name: "More", exact: true }).click();
      await page.getByRole("menuitem", { name, exact: true }).click();
    };
    const offersEdit = async (page, text) => {
      const msg = bubble(page, text);
      await msg.locator(".bubble").hover();
      await msg.getByRole("button", { name: "More", exact: true }).click();
      await page.getByRole("menuitem").first().waitFor({ timeout: 10000 });
      const edits = await page.getByRole("menuitem", { name: "Edit", exact: true }).count();
      await page.keyboard.press("Escape");
      await page.getByRole("menuitem").first().waitFor({ state: "hidden", timeout: 10000 });
      return edits;
    };
    const original = "hello from Alice <b>not html</b>";
    await act(bob.page, original, "Reply");
    await bob.page.locator('[data-composer-context="reply"]').waitFor({ timeout: 10000 });
    await bob.page.locator('textarea[name="message"]').fill("a reply to Alice");
    await bob.page.keyboard.press("Enter");
    const quoted = bubble(alice.page, "a reply to Alice").locator('[data-quote="text"]');
    await quoted.waitFor({ timeout: 120000 });
    const quoteText = await quoted.innerText();
    const bobQuote = await bubble(bob.page, "a reply to Alice").locator('[data-quote="text"]').innerText();
    await quoted.click();
    const focused = await alice.page.evaluate(() => document.activeElement?.querySelector(".bubble__text")?.textContent ?? "");
    check(
      "a reply shows the quoted original on both sides, rebuilt locally, and the quote leads to the original",
      quoteText.includes(original) && bobQuote.includes(original) && focused === original,
      `${quoteText} / ${bobQuote} / focused ${focused}`
    );

    const originalId = await alice.page.evaluate(() => document.activeElement?.getAttribute("data-message-id"));
    if (!originalId) throw new Error("the original message has no id");
    const replyCount = bob.page.locator(".chat__detail").locator(`.feed article.msg[data-message-id="${originalId}"]`).locator("[data-open-thread]");
    await replyCount.waitFor({ timeout: 120000 });
    check("the root counts its reply", (await replyCount.innerText()) === "1 reply", await replyCount.innerText());
    await replyCount.click();
    const threadPanel = bob.page.locator("[data-thread-panel]:visible");
    await threadPanel.waitFor({ timeout: 30000 });
    await threadPanel.getByText("a reply to Alice", { exact: true }).waitFor();
    await threadPanel.locator('textarea[name="message"]').fill("a second reply in the panel");
    await threadPanel.locator('textarea[name="message"]').press("Enter");
    await threadPanel.locator(".bubble__text", { hasText: "a second reply in the panel" }).waitFor({ timeout: 120000 });
    await replyCount.getByText("2 replies", { exact: true }).waitFor({ timeout: 120000 });
    await audit(bob.page, "thread side panel");
    const rootsListed = await threadPanel.locator(`article.msg[data-message-id="${originalId}"]`).count();
    check("the thread panel lists the root and replies, and its composer joins the same thread", rootsListed === 1, `root rows ${rootsListed}`);
    await bob.page.locator("[data-thread-close]").click();
    await threadPanel.waitFor({ state: "hidden", timeout: 10000 });

    const desktopViewport = bob.page.viewportSize();
    if (!desktopViewport) throw new Error("Bob has no viewport");
    await bob.page.setViewportSize({ width: 390, height: 844 });
    await replyCount.click();
    await bob.page.getByRole("dialog", { name: "Thread", exact: true }).waitFor({ timeout: 30000 });
    await threadPanel.locator(".bubble__text", { hasText: "a second reply in the panel" }).waitFor();
    await audit(bob.page, "thread bottom sheet");
    await closeDialog(bob.page);
    await bob.page.setViewportSize(desktopViewport);

    await alice.page.locator('textarea[name="message"]').fill("an edit tset");
    await alice.page.keyboard.press("Enter");
    await bubble(alice.page, "an edit tset").getByText("in the signed feed").waitFor({ timeout: 120000 });
    await bubble(bob.page, "an edit tset").waitFor({ timeout: 120000 });
    const onTheirs = await offersEdit(alice.page, "a reply to Alice");
    const onMine = await offersEdit(alice.page, "an edit tset");
    check("Edit is offered on our own text, not on the contact's", onTheirs === 0 && onMine === 1, `theirs ${onTheirs}, mine ${onMine}`);
    await act(alice.page, "an edit tset", "Edit");
    await alice.page.locator('[data-composer-context="edit"]').waitFor({ timeout: 10000 });
    await alice.page.locator('textarea[name="message"]').fill("an edit test");
    await alice.page.locator("form.composer").getByRole("button", { name: "Save", exact: true }).click();
    await bubble(bob.page, "an edit test").locator("[data-edited]").waitFor({ timeout: 120000 });
    await bubble(alice.page, "an edit test").locator("[data-edited]").waitFor({ timeout: 60000 });
    await bubble(bob.page, "an edit test").locator("[data-edited]").click();
    await bob.page.locator("[data-edit-history] li").nth(1).waitFor({ timeout: 30000 });
    const versions = await bob.page.locator("[data-edit-history] li .bubble__text").allInnerTexts();
    await audit(bob.page, "edit history");
    await closeDialog(bob.page);
    check("an edit replaces the text on both sides, marked edited, with the original in the history", sameList(versions, ["an edit tset", "an edit test"]), versions.join(" -> "));

    const chip = (page, emoji) => bubble(page, "an edit test").locator(".reaction", { hasText: emoji });
    await act(bob.page, "an edit test", "React with 👍");
    await chip(alice.page, "👍").waitFor({ timeout: 120000 });
    const seen = { alice: await chip(alice.page, "👍").getAttribute("aria-pressed"), bob: await chip(bob.page, "👍").getAttribute("aria-pressed"), count: await chip(alice.page, "👍").innerText() };
    await chip(bob.page, "👍").click();
    await waitFor(async () => (await chip(alice.page, "👍").count()) === 0, "reaction removed on Alice's side", 120000);
    check("a reaction is counted on both sides (ours pressed) and a second tap takes it back", seen.alice === "false" && seen.bob === "true" && /1/.test(seen.count), JSON.stringify(seen));
    await act(alice.page, "an edit test", "More reactions");
    const picked = alice.page.locator("[data-reaction-picker] .emoji-picker__cell").nth(2);
    const pickedEmoji = await picked.innerText();
    await picked.click();
    await chip(bob.page, pickedEmoji).waitFor({ timeout: 120000 });
    check("an emoji from the picker (RGI list) reaches the contact", (await chip(alice.page, pickedEmoji).getAttribute("aria-pressed")) === "true", pickedEmoji);
    await alice.page.mouse.move(0, 0);
    await alice.page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await audit(alice.page, "conversation, replies and reactions");
    await alice.page.getByRole("button", { name: "Emoji", exact: true }).click();
    await alice.page.getByRole("dialog", { name: "Emoji" }).waitFor();
    await audit(alice.page, "emoji picker");
    await alice.page.keyboard.press("Escape");
    await alice.page.getByRole("dialog", { name: "Emoji" }).waitFor({ state: "hidden", timeout: 10000 });
    const richDrops = await alice.page.evaluate(() => window.__qxp2Diagnostics?.()).then((d) => d?.core?.drops);
    check("no edit or reaction was refused (unknownTarget, rejectedNotAuthor, editWindowClosed, overLimit, malformed all 0)", richDrops && ["unknownTarget", "rejectedNotAuthor", "editWindowClosed", "overLimit", "malformed"].every((k) => richDrops[k] === 0), JSON.stringify(richDrops));
  }

  // Bob leaves the conversation, Alice writes UNREAD messages, Bob
  // opens it again: the divider sits before the first unread message, the list
  // opens there with the count on the pill, the pill jumps to the latest, the
  // divider stays while the conversation is open and is gone after leaving. A
  // reply's quote jumps back to the original, wherever the window is. A pasted
  // and a dropped image are sent as photos.
  {
    const UNREAD = 30;
    const feed = bob.page.locator(".feed");
    const original = bob.page.viewportSize();
    // The info pane would become a sheet at phone width.
    if (await bob.page.locator(".chat-info").isVisible()) {
      await bob.page.locator(".conversation-header").getByRole("button", { name: "Chat info" }).click();
      await bob.page.locator(".chat-info").waitFor({ state: "hidden", timeout: 10000 });
    }
    await bob.page.setViewportSize({ width: 390, height: 844 });
    await bob.page.getByRole("button", { name: "Back", exact: true }).click();
    const box = alice.page.locator('textarea[name="message"]');
    for (let i = 1; i <= UNREAD; i++) {
      await box.fill(`unread ${String(i).padStart(2, "0")}`);
      await box.press("Enter");
    }
    // Without the time of the row: "3:30 PM" is no count.
    await waitFor(async () => /\b30\b/.test((await conversation(bob.page, "Alice").innerText()).replace(/\d+:\d+/g, "")), "Bob's list counts 30 unread", 300000);
    await conversation(bob.page, "Alice").click();
    const divider = feed.locator("[data-new-divider]");
    await divider.waitFor({ timeout: 60000 });
    await waitFor(async () => (await feed.evaluate((el) => el.scrollTop)) > 0, "the list opened at the divider", 10000);
    const placed = await feed.evaluate((el) => {
      const d = el.querySelector("[data-new-divider]");
      const next = d?.nextElementSibling;
      const box = el.getBoundingClientRect();
      const at = d?.getBoundingClientRect();
      return { next: next?.querySelector(".bubble__text")?.textContent ?? "", prev: d?.previousElementSibling?.querySelector(".bubble__text")?.textContent ?? "", text: d?.textContent ?? "", inView: !!at && at.top >= box.top - 2 && at.top < box.top + box.height / 2 };
    });
    check("the divider sits before the first unread message, says how many, and the list opens on it", placed.next === "unread 01" && !placed.prev.startsWith("unread") && placed.text === `${UNREAD} new messages` && placed.inView, JSON.stringify(placed));
    const pill = bob.page.locator(".message-list__jump");
    await pill.waitFor({ timeout: 10000 });
    check("the pill shows the unread count", (await pill.innerText()).includes(`${UNREAD} new messages`), await pill.innerText());
    if (process.env.QXP_E2E_DEBUG_DIR) await bob.page.screenshot({ path: join(process.env.QXP_E2E_DEBUG_DIR, "divider-new-messages-web.png") });
    // The composer takes the focus as the conversation opens; 350 ms later that focus once sent the list to its end.
    await bob.page.waitForTimeout(1000);
    const left = await feed.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
    check("the list is still at the divider a second later", left > 48 && (await pill.count()) === 1, `${left}px from the bottom`);
    await pill.click();
    await bob.page.locator(".feed article.msg", { hasText: `unread ${UNREAD}` }).last().waitFor({ timeout: 10000 });
    const bottom = await feed.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
    await pill.waitFor({ state: "detached", timeout: 10000 });
    check("the pill jumps to the latest message and goes; the divider stays while the conversation is open", bottom <= 48 && (await divider.count()) === 1, `${bottom}px from the bottom`);

    // Reply to the first unread message, then follow the quote back to it.
    const first = bob.page.locator(".feed article.msg", { hasText: "unread 01" });
    await first.scrollIntoViewIfNeeded();
    await first.locator(".bubble").hover();
    const direct = first.getByRole("button", { name: "Reply", exact: true });
    if (await direct.count()) await direct.click();
    else {
      await first.getByRole("button", { name: "More", exact: true }).click();
      await bob.page.getByRole("menuitem", { name: "Reply", exact: true }).click();
    }
    await bob.page.locator('textarea[name="message"]').fill("quoting the first unread");
    await bob.page.keyboard.press("Enter");
    const quote = bob.page.locator(".feed article.msg", { hasText: "quoting the first unread" }).locator('[data-quote="text"]');
    await quote.waitFor({ timeout: 120000 });
    await feed.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await quote.click();
    await waitFor(async () => {
      const at = await bob.page.locator(".feed article.msg", { hasText: "unread 01" }).first().boundingBox();
      const area = await feed.boundingBox();
      return !!at && !!area && at.y >= area.y && at.y + at.height <= area.y + area.height;
    }, "the quote leads to the first unread message, in view", 10000);
    check("a reply's quote jumps to the original message and shows it", true);

    // Leaving drops the divider: back to the list and in again.
    await bob.page.getByRole("button", { name: "Back", exact: true }).click();
    await conversation(bob.page, "Alice").click();
    await feed.waitFor();
    check("the divider is gone after leaving the conversation", (await feed.locator("[data-new-divider]").count()) === 0);
    await bob.page.setViewportSize(original ?? { width: 1280, height: 720 });

    // Paste and drop of an image (one real PNG each).
    const png = (label) =>
      bob.page.evaluate(async (label) => {
        const canvas = new OffscreenCanvas(320, 200);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = label === "paste" ? "#37a" : "#a73";
        ctx.fillRect(0, 0, 320, 200);
        const blob = await canvas.convertToBlob({ type: "image/png" });
        return [...new Uint8Array(await blob.arrayBuffer())];
      }, label);
    const images = bob.page.locator('.feed [data-attachment="image"]');
    const before = await images.count();
    const aliceImages = alice.page.locator('.feed [data-attachment="image"]');
    const aliceBefore = await aliceImages.count();
    const bytes = await png("paste");
    await bob.page.evaluate((bytes) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], "pasted.png", { type: "image/png" }));
      document.querySelector('textarea[name="message"]').dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, bytes);
    await waitFor(async () => (await images.count()) === before + 1, "the pasted image is in Bob's conversation", 120000);
    const dropped = await png("drop");
    await bob.page.evaluate((bytes) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], "dropped.png", { type: "image/png" }));
      document.querySelector("[data-drop-zone]").dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    }, dropped);
    await waitFor(async () => (await images.count()) === before + 2, "the dropped image is in Bob's conversation", 120000);
    await waitFor(async () => (await aliceImages.count()) === aliceBefore + 2, "both images reach Alice", 240000);
    check("a pasted and a dropped image are each sent as a photo and reach the contact", true);
  }

  // Contact-key rotation asks first and says what follows; it is left
  // unconfirmed here (this conversation stays verified for what follows,
  // e2e-groups.mjs runs a rotation through). The settings list this
  // browser and fold the key-transparency counters.
  {
    await conversationMenu(alice.page, "[data-conversation-settings-open]");
    const settingsSheet = alice.page.getByRole("dialog", { name: "Conversation with Bob" });
    const rotation = settingsSheet.locator("[data-rotate-key]");
    await rotation.getByRole("button", { name: "Change my contact key" }).click();
    const confirm = rotation.locator("[data-rotate-confirm]");
    await confirm.waitFor();
    check("changing the contact key asks first and says the safety number changes", (await confirm.innerText()).includes("safety number will be new"));
    await audit(alice.page, "change contact key, confirm");
    await ktShots(alice.page, "rotate-confirm");
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    check("cancelling keeps the key and the conversation verified",
      (await alice.page.locator(".conversation-header").getByText("verified", { exact: true }).count()) === 1 && (await alice.page.locator("[data-key-changed]").count()) === 0);
    await closeDialog(alice.page);

    await openSettings(bob.page, "devices");
    const devices = bob.page.locator("[data-devices]");
    await devices.waitFor();
    const browsers = await devices.locator('[data-device-row="this"]').count();
    await devices.scrollIntoViewIfNeeded();
    await audit(bob.page, "settings, devices");
    await ktShots(bob.page, "settings-devices");
    await bob.page.locator('[data-settings-section="about"]').click();
    await openSubject(bob.page, "dev");
    await bob.page.locator("[data-kt-diagnostics] summary").click();
    // The core counts key-transparency checks: the settings show its counters.
    await bob.page.locator("[data-kt-counts]").waitFor({ timeout: 30000 });
    const kt = await bob.page.locator("[data-kt-diagnostics] details").innerText();
    const logged = Number(await bob.page.locator('[data-kt-count="logged"]').innerText());
    check("the settings list this browser and the core's key-transparency counters", browsers === 1 && Number.isInteger(logged) && logged >= 0, kt);
    await audit(bob.page, "settings, key transparency");
    await bob.page.locator("[data-kt-diagnostics]").scrollIntoViewIfNeeded();
    await ktShots(bob.page, "settings-kt-counters");
    await leaveSettings(bob.page);
  }

  // forward (with the "Forwarded" mark), pin, ticks up to "read"
  // with the message info, and delete for me with its undo.
  {
    const shot = async (page, name) => {
      if (process.env.QXP_E2E_DEBUG_DIR) await page.screenshot({ path: join(process.env.QXP_E2E_DEBUG_DIR, `acts-${name}-web.png`), animations: "disabled" });
    };
    const msg = (page, text) => page.locator(".feed article.msg", { hasText: text }).last();
    // A message that just came still slides in: the list moves under the mouse and "More" hides. Point at it again, as a person does.
    const openMenu = (page, text) =>
      waitFor(async () => {
        const m = msg(page, text);
        await m.scrollIntoViewIfNeeded();
        await m.locator(".bubble").hover();
        return m.getByRole("button", { name: "More", exact: true }).click({ timeout: 2000 }).then(() => true, () => false);
      }, `the menu of "${text}"`, 20000);
    const menu = async (page, text, name) => {
      await openMenu(page, text);
      await page.getByRole("menuitem", { name, exact: true }).click();
    };
    const offers = async (page, text, name) => {
      await openMenu(page, text);
      await page.getByRole("menuitem").first().waitFor({ timeout: 10000 });
      const found = await page.getByRole("menuitem", { name, exact: true }).count();
      await page.keyboard.press("Escape");
      await page.getByRole("menuitem").first().waitFor({ state: "hidden", timeout: 10000 });
      return found > 0;
    };

    // Forward: Bob forwards Alice's text to Alice; both copies carry the mark and neither says from whom.
    await alice.page.locator('textarea[name="message"]').fill("wave1 forward source");
    await alice.page.keyboard.press("Enter");
    await msg(bob.page, "wave1 forward source").waitFor({ timeout: 120000 });
    await menu(bob.page, "wave1 forward source", "Forward");
    const sheet = bob.page.getByRole("dialog", { name: "Forward to" });
    await sheet.waitFor();
    await sheet.locator("[data-forward-target]", { hasText: "Alice" }).first().click();
    await audit(bob.page, "forward sheet");
    await shot(bob.page, "forward");
    await sheet.locator("[data-forward-send]").click();
    await sheet.waitFor({ state: "hidden", timeout: 30000 });
    await waitFor(async () => (await alice.page.locator(".feed article.msg [data-forwarded]", { hasText: "Forwarded" }).count()) === 1, "Alice receives the forwarded text with its mark", 120000);
    const copy = alice.page.locator(".feed article.msg:has([data-forwarded])");
    check("a forwarded text reaches the contact marked Forwarded, without saying from whom", (await copy.innerText()).includes("wave1 forward source") && !(await copy.innerText()).includes("Bob"), await copy.innerText());
    await shot(alice.page, "forwarded-mark");

    // A file is refused for groups, said before anything is chosen.
    const photo = bob.page.locator(".feed article.msg:has([data-attachment=\"image\"])").last();
    await photo.scrollIntoViewIfNeeded();
    await photo.locator(".bubble").hover();
    await photo.getByRole("button", { name: "More", exact: true }).click();
    await bob.page.getByRole("menuitem", { name: "Forward", exact: true }).click();
    await sheet.locator("[data-forward-file-hint]").waitFor({ timeout: 30000 });
    check("forwarding a file says it cannot go to groups yet", (await sheet.locator("[data-forward-file-hint]").innerText()).includes("groups"));
    await shot(bob.page, "forward-file");
    await sheet.getByRole("button", { name: "Cancel", exact: true }).click();
    await sheet.waitFor({ state: "hidden", timeout: 10000 });

    // Pin: Alice pins the received text; both see the bar with it; unpinning takes it away.
    check("Pin is offered on a message of a one-to-one chat", await offers(alice.page, "wave1 forward source", "Pin"));
    await menu(alice.page, "wave1 forward source", "Pin");
    const barOf = (page) => page.locator("[data-pinned-bar]");
    await barOf(alice.page).waitFor({ timeout: 120000 });
    await barOf(bob.page).waitFor({ timeout: 120000 });
    check("a pinned message shows in the bar of both sides", (await barOf(alice.page).innerText()).includes("wave1 forward source") && (await barOf(bob.page).innerText()).includes("wave1 forward source"));
    await msg(alice.page, "wave1 forward source").locator("[data-pinned-mark]").waitFor({ timeout: 30000 });
    await shot(alice.page, "pinned-bar");
    await barOf(bob.page).click();
    check("a tap on the bar goes to the pinned message", await bob.page.evaluate(() => document.activeElement?.querySelector(".bubble__text")?.textContent?.includes("wave1 forward source") === true));
    check("an unpin option replaces Pin on a pinned message", await offers(alice.page, "wave1 forward source", "Unpin"));
    await menu(alice.page, "wave1 forward source", "Unpin");
    await barOf(alice.page).waitFor({ state: "detached", timeout: 120000 });
    await barOf(bob.page).waitFor({ state: "detached", timeout: 120000 });
    check("an unpin takes the bar away on both sides", true);

    // Saved messages: Alice stars the text; only her bubble and her Saved list show it.
    check("Save is offered on a message of a one-to-one chat", await offers(alice.page, "wave1 forward source", "Save"));
    await menu(alice.page, "wave1 forward source", "Save");
    await msg(alice.page, "wave1 forward source").locator("[data-saved-mark]").waitFor({ timeout: 30000 });
    await msg(bob.page, "wave1 forward source").waitFor({ timeout: 30000 });
    check("a star is never sent to the other side", (await msg(bob.page, "wave1 forward source").locator("[data-saved-mark]").count()) === 0);
    check("Unsave replaces Save on a starred message", await offers(alice.page, "wave1 forward source", "Unsave"));
    await alice.page.locator("[data-saved-entry]").click();
    const savedSheet = alice.page.getByRole("dialog", { name: "Saved messages" });
    await savedSheet.waitFor({ timeout: 30000 });
    await savedSheet.locator("[data-saved-hit]", { hasText: "wave1 forward source" }).waitFor({ timeout: 30000 });
    check("the Saved sheet lists the starred message, named with its chat", (await savedSheet.innerText()).includes("wave1 forward source"));
    await audit(alice.page, "saved messages");
    await shot(alice.page, "saved-messages");
    await savedSheet.locator("[data-saved-hit]", { hasText: "wave1 forward source" }).click();
    await savedSheet.waitFor({ state: "hidden", timeout: 30000 });
    check(
      "a tap on a saved message opens it in its conversation",
      await alice.page.evaluate(() => document.activeElement?.querySelector(".bubble__text")?.textContent?.includes("wave1 forward source") === true)
    );
    await menu(alice.page, "wave1 forward source", "Unsave");
    await alice.page.locator("[data-saved-entry]").click();
    await savedSheet.locator("[data-saved-empty]").waitFor({ timeout: 30000 });
    check("an unstar takes the message out of the Saved list", (await savedSheet.locator("[data-saved-hit]").count()) === 0);
    await savedSheet.getByRole("button", { name: "Close", exact: true }).click();
    await savedSheet.waitFor({ state: "hidden", timeout: 30000 });

    // Read receipts are off by default and count only when both sides have them on (markRead).
    for (const side of [alice, bob]) {
      await openSettings(side.page, "privacy", "Settings", "friend");
      const privacy = side.page.locator("[data-privacy-settings]");
      await side.page.waitForTimeout(600); // the screen has finished opening, as a person's tap would be
      await privacy.locator('input[name="readReceipts"]').check();
      await waitFor(async () => privacy.locator('input[name="readReceipts"]').isChecked(), "read receipts saved", 30000);
      await side.page.waitForTimeout(600); // the switch and the saving state have settled
      await leaveSettings(side.page);
    }

    // Ticks: our message is sent, then delivered, then read once Bob has seen it and written back.
    await alice.page.locator('textarea[name="message"]').fill("wave1 ticks");
    await alice.page.keyboard.press("Enter");
    const tick = (page, text) => msg(page, text).locator("[data-tick]");
    await waitFor(async () => ["sent", "delivered", "read"].includes(await tick(alice.page, "wave1 ticks").getAttribute("data-tick")), "a tick shows on Alice's message", 120000);
    await msg(bob.page, "wave1 ticks").waitFor({ timeout: 120000 });
    await bob.page.locator('textarea[name="message"]').fill("wave1 ack");
    await bob.page.keyboard.press("Enter");
    await waitFor(async () => (await tick(alice.page, "wave1 ticks").getAttribute("data-tick")) === "read", "the message reaches the read tick", 600000);
    check("our message reaches the read tick, and there is no failed state", (await alice.page.locator('[data-tick="failed"]').count()) === 0);
    await shot(alice.page, "ticks-read");

    // Message info: sent, delivered and read, as arrivals on this device.
    await menu(alice.page, "wave1 ticks", "Message info");
    const info = alice.page.getByRole("dialog", { name: "Message info" });
    await info.locator("[data-info-note]").waitFor({ timeout: 30000 });
    const readLine = await info.locator("[data-info-read] .m3-list-item__supporting").innerText();
    check("the message info shows when it was read and says the times are arrivals here", !/not read yet/i.test(readLine) && (await info.locator("[data-info-note]").innerText()).includes("this device"), readLine);
    await audit(alice.page, "message info");
    await shot(alice.page, "message-info");
    await closeDialog(alice.page);

    // Delete for me: it hides at once, the undo brings it back, otherwise the core removes it here only.
    await menu(bob.page, "wave1 ticks", "Delete for me");
    await msg(bob.page, "wave1 ticks").waitFor({ state: "detached", timeout: 10000 });
    const snack = bob.page.locator("[data-delete-local-snackbar]");
    await snack.waitFor({ timeout: 10000 });
    await shot(bob.page, "delete-for-me-undo");
    await snack.getByRole("button", { name: "Undo", exact: true }).click();
    await msg(bob.page, "wave1 ticks").waitFor({ timeout: 10000 });
    check("undo brings a message deleted for me back", true);
    await menu(bob.page, "wave1 ticks", "Delete for me");
    await snack.waitFor({ state: "hidden", timeout: 30000 });
    await waitFor(async () => (await msg(bob.page, "wave1 ticks").count()) === 0, "the message is gone from this device", 30000);
    check("delete for me removes it here only: Alice still has it", (await msg(alice.page, "wave1 ticks").count()) === 1);
  }

  // Markdown texts rendered as nodes, and message search with a jump.
  {
    await conversation(bob.page, "Alice").click({ timeout: 120000 });
    const source = "**bold words** and ||hidden text|| and `inline`\n\n```js\nconst answer = 42;\n```\n\n| name | qty |\n|---|---|\n| apples | 3 |\n\n[the site](https://example.org/page) <script>alert(1)</script>";
    await alice.page.locator('textarea[name="message"]').fill(source);
    await alice.page.getByRole("button", { name: "Send", exact: true }).click();
    const rendered = bob.page.locator(".feed .markdown", { hasText: "bold words" }).last();
    await rendered.waitFor({ timeout: 120000 });
    check("Bob sees bold, inline code and the table as elements", (await rendered.locator("strong").innerText()) === "bold words" && (await rendered.locator("code").first().innerText()) === "inline" && (await rendered.locator("table th").allInnerTexts()).join() === "name,qty" && (await rendered.locator("table td").first().innerText()) === "apples");
    const spoiler = rendered.locator("[data-spoiler]");
    check("a spoiler starts hidden and opens on a tap", (await spoiler.getAttribute("class")).includes("is-revealed") === false && (await spoiler.getAttribute("role")) === "button");
    await spoiler.click();
    check("the tapped spoiler is revealed", (await spoiler.getAttribute("class")).includes("is-revealed"));
    await waitFor(async () => (await rendered.locator(".codeblock .tok--keyword").count()) > 0, "the code block is coloured", 30000);
    check("the code block keeps its text and its label, colours only", (await rendered.locator(".codeblock code").innerText()) === "const answer = 42;" && (await rendered.locator(".codeblock__label").innerText()) === "js");
    check("a script in the text stays text", (await rendered.locator("script").count()) === 0 && (await rendered.innerText()).includes("<script>alert(1)</script>"));
    await rendered.locator(".md-link").click();
    const address = await rendered.locator("[data-md-url]").innerText();
    check("a link shows its whole address before it can be opened", address === "https://example.org/page" && (await rendered.locator("a.md-link__go").getAttribute("href")) === "https://example.org/page");
    await viewShots(FEATURE_SHOTS, bob.page, "markdown-message");

    // Search inside the conversation: a hit far back opens at its message.
    await bob.page.locator(".conversation-header").getByRole("button", { name: "Search in chat" }).click();
    const field = bob.page.locator("[data-msg-search-input]");
    await field.fill("hello from Alice");
    const hit = bob.page.locator("[data-msg-search-hit]").first();
    await hit.waitFor({ timeout: 30000 });
    check("the hit marks the words found", (await hit.locator("mark").first().innerText()).toLowerCase().startsWith("hello"));
    await viewShots(FEATURE_SHOTS, bob.page, "search-results");
    await hit.click();
    await waitFor(async () => (await bob.page.evaluate(() => document.activeElement?.closest("[data-message-id]")?.textContent ?? "")).includes("hello from Alice"), "the list jumped to the message", 30000);
    check("a tap on a hit opens the message in its conversation", true);

    // Search from the chats list reaches every conversation.
    await bob.page.locator('input[name="chat-search"]').fill("apples");
    const listHit = bob.page.locator("[data-msg-search] [data-msg-search-hit]", { hasText: "apples" }).first();
    await listHit.waitFor({ timeout: 30000 });
    check("the chats list lists matching messages under the chats", (await listHit.innerText()).includes("apples"));
    await listHit.click();
    await waitFor(async () => (await bob.page.evaluate(() => document.activeElement?.closest("[data-message-id]")?.textContent ?? "")).includes("apples"), "the list jumped to the table message", 30000);
    await bob.page.locator('input[name="chat-search"]').fill("");
    await bob.page.keyboard.press("Escape");
  }

  // math: formulas and diagrams drawn on the device, hostile TeX shown as source.
  {
    const send = async (text) => {
      await alice.page.locator('textarea[name="message"]').fill(text);
      await alice.page.getByRole("button", { name: "Send", exact: true }).click();
    };
    await send("Euler $e^{i\\pi} + 1 = 0$ inline\n\n$$\n\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}\n$$");
    const math = bob.page.locator(".feed .markdown", { hasText: "Euler" }).last();
    await math.waitFor({ timeout: 120000 });
    await waitFor(async () => (await math.locator(".katex").count()) === 2, "Bob's formulas are drawn", 60000);
    check("Bob sees the inline and the display formula drawn", (await math.locator(".katex-display").count()) === 1 && (await math.locator(".richmath--refused").count()) === 0);
    await math.scrollIntoViewIfNeeded();
    await viewShots(FEATURE_SHOTS, bob.page, "math-drawn");
    const toggle = math.locator(".richmath--block .richmath__toggle");
    await toggle.click();
    check("Source shows the formula's TeX", (await toggle.getAttribute("aria-pressed")) === "true" && (await math.locator(".richmath--block .richmath__src").innerText()).includes("\\int_0^\\infty"));
    await math.scrollIntoViewIfNeeded();
    await viewShots(FEATURE_SHOTS, bob.page, "math-source");
    await toggle.click();

    await send("```mermaid\nflowchart TD\n  s[Message typed] --> e{Has math?}\n  e -->|yes| r((Drawn))\n  e -.->|no| t(Plain text)\n```");
    const diagram = bob.page.locator(".feed .markdown").filter({ has: bob.page.locator("svg.richmath-diagram__svg") }).last();
    await diagram.waitFor({ timeout: 120000 });
    check("Bob sees the diagram drawn with its labels", (await diagram.locator("svg text").allTextContents()).includes("Has math?"));
    await diagram.scrollIntoViewIfNeeded();
    await viewShots(FEATURE_SHOTS, bob.page, "diagram-drawn");

    await send("Hostile $\\href{https://evil.example}{click}$\n\n$$\n\\def\\a{\\a\\a}\\a\n$$\n\n```mermaid\ngraph LR\nA-->B\nclick A \"https://evil.example\"\n```");
    const hostile = bob.page.locator(".feed .markdown", { hasText: "Hostile" }).last();
    await hostile.waitFor({ timeout: 120000 });
    await waitFor(async () => (await hostile.locator(".richmath--refused").count()) === 3, "the hostile parts are refused", 60000);
    check("hostile TeX and diagram directives show their source, no link, no image", (await hostile.locator("a, img, image, foreignObject").count()) === 0 && (await hostile.locator(".richmath__note").count()) === 3 && (await hostile.locator(".richmath__src").first().innerText()).includes("\\href"));
    await hostile.scrollIntoViewIfNeeded();
    await viewShots(FEATURE_SHOTS, bob.page, "math-refused");
  }

  // Profile picture: cropped, scaled and encoded as WebP in the page,
  // without the photo's EXIF, then kept by the core and shown beside our
  // name.
  {
    await openSettings(alice.page, "profile");
    const avatarSection = alice.page.locator("[data-avatar-settings]");
    await avatarSection.scrollIntoViewIfNeeded();
    check("the profile picture starts with the initials", (await avatarSection.getAttribute("data-avatar-preview")) === "initials");
    await avatarSection.locator("[data-avatar-input]").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: await photoWithExif(alice.page) });
    await alice.page.locator("[data-profile-save]").waitFor({ timeout: 30000 });
    const preview = await blobImage(avatarSection.locator("img"));
    check(
      "the picked photo becomes a square WebP of at most 512 px and one object, without its EXIF",
      preview.type === "image/webp" && preview.head === "RIFFWEBP" && preview.width === 512 && preview.height === 512 && preview.size <= 59376 && !preview.text.includes("QXPGPS") && !preview.text.includes("Exif"),
      JSON.stringify({ ...preview, text: undefined })
    );
    await audit(alice.page, "settings, profile picture preview");
    await viewShots(FEATURE_SHOTS, alice.page, "avatar-preview");
    await alice.page.locator("[data-profile-save]").click();
    await alice.page.locator("[data-profile-saved]").waitFor({ timeout: 30000 });
    const kept = await blobImage(avatarSection.locator("img"));
    check("the core keeps the picture as sent: the same WebP, still without EXIF", kept.head === "RIFFWEBP" && kept.width === 512 && !kept.text.includes("Exif"), JSON.stringify({ ...kept, text: undefined }));
    await viewShots(FEATURE_SHOTS, alice.page, "avatar-saved");
    await leaveSettings(alice.page);
    check("our picture shows beside our name", (await alice.page.locator(".chat-list__me .avatar img").count()) === 1);
  }

  // Settings live in the account state: they come back after a reload.
  {
    await openSettings(alice.page, "privacy");
    const privacy = alice.page.locator("[data-privacy-settings]");
    await privacy.locator('[data-profile] [data-value="maximum"]').click();
    const changes = await alice.page.locator("[data-privacy-confirm] li").allInnerTexts();
    await alice.page.locator("[data-privacy-maximum]").click();
    await privacy.locator('[data-profile] [data-value="maximum"][aria-checked="true"]').waitFor({ timeout: 30000 });
    await openSubject(alice.page, "friend");
    const typingOff = !(await privacy.locator('input[name="typing"]').isChecked());
    await privacy.locator('input[name="readReceipts"]').check();
    await privacy.locator('input[name="readReceipts"]:checked:not([disabled])').waitFor({ state: "attached", timeout: 30000 });
    // The size kept on this device: the bar's next points, saved when it is let go.
    await openSettings(alice.page, "devices");
    await openSubject(alice.page, "kept");
    const limit = alice.page.locator("[data-media-limit] input");
    for (let i = 0; i < 6 && (await limit.getAttribute("aria-valuetext")) !== "2 GB"; i++) {
      await limit.press("ArrowRight");
      await alice.page.locator("[data-media-limit] input:not([disabled])").waitFor({ state: "attached", timeout: 30000 });
    }
    await leaveSettings(alice.page);
    const conversationTypingBox = alice.page.locator('[data-conversation-settings] input[name="conversationTyping"]');
    await conversationMenu(alice.page, "[data-conversation-settings-open]");
    await conversationTypingBox.uncheck();
    // Enabled again once the worker answered; reopening reads the saved value back.
    await waitFor(async () => !(await conversationTypingBox.isDisabled()), "conversation setting saved", 30000);
    const conversationError = await alice.page.getByRole("dialog").locator("[role=alert]").allInnerTexts();
    await closeDialog(alice.page);
    await conversationMenu(alice.page, "[data-conversation-settings-open]");
    const typingSaved = !(await conversationTypingBox.isChecked());
    await audit(alice.page, "conversation settings");
    await closeDialog(alice.page);
    check("a conversation setting is saved by the worker", typingSaved && conversationError.length === 0, conversationError.join(" | "));
    check("Maximum lists what it changes before it is applied, and turns typing off", changes.length === 7 && typingOff, changes.join(" | "));

    await alice.page.reload();
    await conversation(alice.page, "Bob").click({ timeout: 120000 });
    await openSettings(alice.page, "privacy");
    await privacy.locator('[data-profile] [data-value="maximum"][aria-checked="true"]').waitFor({ timeout: 30000 });
    await openSubject(alice.page, "friend");
    const kept = { receipts: await privacy.locator('input[name="readReceipts"]').isChecked(), cache: "" };
    await openSettings(alice.page, "devices");
    await openSubject(alice.page, "kept");
    kept.cache = await alice.page.locator("[data-media-limit] input:not([disabled])").getAttribute("aria-valuetext");
    await openSettings(alice.page, "privacy");
    await openSubject(alice.page, "level");
    // Back to Standard: Maximum delays every message by 2 to 20 s.
    await privacy.locator('[data-profile] [data-value="standard"]').click();
    await privacy.locator('[data-profile] [data-value="standard"][aria-checked="true"]').waitFor({ timeout: 30000 });
    await leaveSettings(alice.page);
    await conversationMenu(alice.page, "[data-conversation-settings-open]");
    const conversationTyping = await alice.page.locator('[data-conversation-settings] input[name="conversationTyping"]').isChecked();
    await closeDialog(alice.page);
    check(
      "after a reload the profile, a switch changed after it, this device's cache size and the conversation setting are kept",
      kept.receipts && kept.cache === "2 GB" && !conversationTyping,
      JSON.stringify({ ...kept, conversationTyping })
    );
  }

  // The default public channel: read anonymously, read-only, moderator posts verified.
  if (!REMOTE) {
    await alice.page.getByRole("button", { name: "Kêr", exact: true }).click();
    await alice.page.locator("[data-channel-entry]").click();
    await alice.page.locator("[data-channel]").waitFor({ timeout: 30000 });
    const notice = await alice.page.locator("[data-channel-public-notice]").innerText();
    const readOnly = await alice.page.locator("[data-channel-readonly]").innerText();
    check(
      "the channel says it is public (readable by the operator too) and that only moderators post",
      /Anyone can read it, including the server operator/.test(notice) && readOnly === "Only moderators post here." && (await alice.page.locator('[data-channel] textarea').count()) === 0,
      notice
    );
    await runTool(["post", "--dir", channelDir, ...channelRpc, "--seq", "1", "--text", "First announcement from the team"]);
    const post = alice.page.locator("[data-channel-post]", { hasText: "First announcement from the team" });
    await post.waitFor({ timeout: 120000 });
    check(
      "a moderator post appended through the Poste appears with its author, the moderator badge and the verified mark",
      (await post.locator(".bubble__author-name").innerText()) === "QxChat team" && (await post.locator("[data-moderator-badge]").count()) === 1 && (await post.locator("[data-post-verified]").count()) === 1
    );
    const diag = await alice.page.evaluate(() => window.__qxp2Diagnostics?.());
    const channelDiag = diag?.core?.channel;
    check("no channel entry or update refused", channelDiag && channelDiag.rejectedEntries === 0 && channelDiag.refusedUpdates === 0 && channelDiag.splitViews === 0, JSON.stringify(channelDiag));
    check("the channel's reader connection opened at the first try", diag?.loop?.channelConnectErrors === 0, JSON.stringify(diag?.loop));
    // The screen left and came back: the new reader connection gets posts
    // live too (a feed wait used to close it, unseen, once it woke).
    await alice.page.getByRole("button", { name: /^Chats/ }).first().click();
    await conversation(alice.page, "Bob").click();
    await alice.page.getByRole("button", { name: "Kêr", exact: true }).click();
    await alice.page.locator("[data-channel-entry]").click();
    await alice.page.locator("[data-channel]").waitFor({ timeout: 30000 });
    await runTool(["post", "--dir", channelDir, ...channelRpc, "--seq", "2", "--text", "Second announcement from the team"]);
    const again = await alice.page
      .locator("[data-channel-post]", { hasText: "Second announcement from the team" })
      .waitFor({ timeout: 30000 })
      .then(() => true, () => false);
    const reopened = await alice.page.evaluate(() => window.__qxp2Diagnostics?.());
    check("a post reaches the channel opened again", again, JSON.stringify({ channel: reopened?.core?.channel, loop: reopened?.loop }));
    await alice.page.getByRole("button", { name: /^Chats/ }).first().click();
    await conversation(alice.page, "Bob").click();
  }
  await conversation(bob.page, "Alice").click();

  // Many messages both ways through network cuts and a Poste
  // restart, without reloading either page; a message is "in the signed
  // feed" only once the feed proved it, never while the network is cut.
  {
    const perSide = Math.max(10, Math.floor(MESSAGES / 2));
    const quarter = Math.floor(perSide / 4);
    const a2b = (i) => `a2b-${String(i).padStart(3, "0")}`;
    const b2a = (i) => `b2a-${String(i).padStart(3, "0")}`;
    // Enter queues the message and frees the field at once; the range is
    // written once each of its messages shows in the sender's own feed.
    const sendRange = async (page, label, from, to) => {
      const box = page.locator('textarea[name="message"]');
      for (let i = from; i <= to; i++) {
        await box.fill(label(i));
        await box.press("Enter");
        await waitFor(async () => (await box.inputValue()) === "", `composer cleared after ${label(i)}`, 120000);
      }
      const want = Array.from({ length: to - from + 1 }, (_, i) => label(from + i));
      await waitFor(async () => {
        const own = (await feedMessages(page)).filter((m) => m.own).map((m) => m.text);
        return want.every((t) => own.includes(t));
      }, `${label(from)}..${label(to)} in the sender's feed`, 120000);
    };
    const both = (from, to) => Promise.all([sendRange(alice.page, a2b, from, to), sendRange(bob.page, b2a, from, to)]);
    const started = Date.now();

    await both(1, quarter);

    // Network cut: every connection to the planes dropped, new ones refused.
    // The cut lasts at least CUT_MS and until the statuses below are read:
    // on a slow machine writing a quarter of the messages takes longer.
    const CUT_MS = 20000;
    const cutAt = Date.now();
    if (relay) relay.cut(Number.POSITIVE_INFINITY);
    else await Promise.all([alice.context.setOffline(true), bob.context.setOffline(true)]);
    await both(quarter + 1, 2 * quarter);
    const during = await feedMessages(alice.page);
    const cutOwn = during.filter((m) => m.own && m.text >= a2b(quarter + 1) && m.text <= a2b(2 * quarter));
    check("messages written during a network cut are kept, not shown as in the signed feed", cutOwn.length === quarter && cutOwn.every((m) => m.status !== "included"), cutOwn.map((m) => m.status).join(","));
    if (!relay) await Promise.all([alice.context.setOffline(false), bob.context.setOffline(false)]);
    else {
      await alice.page.waitForTimeout(Math.max(0, CUT_MS - (Date.now() - cutAt)));
      relay.restore();
    }

    const deliveredUpTo = async (n) => {
      const [a, b] = await Promise.all([feedMessages(alice.page), feedMessages(bob.page)]);
      const ownDone = (list, label) => Array.from({ length: n }, (_, i) => label(i + 1)).every((t) => list.some((m) => m.own && m.text === t && m.status === "included"));
      const got = (list, label) => Array.from({ length: n }, (_, i) => label(i + 1)).every((t) => list.some((m) => !m.own && m.text === t));
      return ownDone(a, a2b) && ownDone(b, b2a) && got(a, b2a) && got(b, a2b);
    };
    await waitFor(() => deliveredUpTo(2 * quarter), "messages of the cut delivered after it", 300000);
    check("after the cut, the messages written during it are delivered and confirmed by the signed feed", true);

    // Poste restart while both are sending.
    let restartDetail = "";
    const restart = (async () => {
      await alice.page.waitForTimeout(1500);
      if (!REMOTE) await restartPlanes();
      else if (RESTART_CMD) {
        const code = await new Promise((resolve) => spawn("sh", ["-c", RESTART_CMD], { stdio: "ignore" }).on("exit", resolve));
        restartDetail = `${RESTART_CMD}: exit ${code}`;
        if (code !== 0) throw new Error(restartDetail);
      } else throw new Error("remote mode needs QXP_E2E_RESTART_CMD for the Poste restart");
    })();
    await Promise.all([both(2 * quarter + 1, 3 * quarter), restart]);
    check("Poste restarted while both clients were sending", true, restartDetail);
    await both(3 * quarter + 1, perSide);

    // Every message arrives exactly once, in order, and every own message
    // ends up confirmed by the signed feed.
    const complete = async (page, own, other) => {
      const list = await feedMessages(page);
      const mine = list.filter((m) => m.own && m.text.startsWith(own));
      const theirs = list.filter((m) => !m.own && m.text.startsWith(other)).map((m) => m.text);
      return mine.length === perSide && mine.every((m) => m.status === "included") && theirs.length === perSide ? { list, theirs } : null;
    };
    // On a timeout, say which messages are missing or not confirmed.
    const missing = async (page, own, other) => {
      const list = await feedMessages(page);
      const mine = list.filter((m) => m.own && m.text.startsWith(own));
      const theirs = new Set(list.filter((m) => !m.own && m.text.startsWith(other)).map((m) => m.text));
      const label = (prefix, i) => `${prefix}${String(i).padStart(3, "0")}`;
      const absent = Array.from({ length: perSide }, (_, i) => label(other, i + 1)).filter((t) => !theirs.has(t));
      const unconfirmed = mine.filter((m) => m.status !== "included").map((m) => `${m.text}:${m.status}`);
      return `own ${mine.length}/${perSide}, unconfirmed [${unconfirmed.slice(0, 20).join(" ")}], missing from the other side [${absent.slice(0, 20).join(" ")}]`;
    };
    const finished = (page, own, other, who) =>
      waitFor(() => complete(page, own, other), `${who}: all messages delivered and confirmed`, 600000).catch(async (error) => {
        throw new Error(`${error.message} (${await missing(page, own, other)})`);
      });
    const [aliceDone, bobDone] = await Promise.all([finished(alice.page, "a2b-", "b2a-", "Alice"), finished(bob.page, "b2a-", "a2b-", "Bob")]);
    const expected = (label) => Array.from({ length: perSide }, (_, i) => label(i + 1));
    check(
      `${2 * perSide} messages both ways through a network cut and a Poste restart: each delivered once, in order`,
      sameList(aliceDone.theirs, expected(b2a)) && sameList(bobDone.theirs, expected(a2b)),
      `${Math.round((Date.now() - started) / 1000)} s`
    );
    check("every own message reached \"in the signed feed\" on both sides", true);
    // Nothing was dropped on the way in (core diagnostics, counters only):
    // no wrong key, no MLS refusal, no label of the wrong slot, no counter
    // gap given up, no epoch key expired before its message, no item
    // dropped while waiting for its inclusion proof or for good, no
    // content type left unread.
    const drops = await Promise.all([alice.page, bob.page].map(async (page) => (await page.evaluate(() => window.__qxp2Diagnostics?.()))?.core?.drops ?? null));
    check(
      "no message dropped by either client (wrongKey, mlsRefused, wrongSlot, counterGapsDropped, epochKeysExpired, proofMissing, pendingOverflow, itemsDropped, unsupported, malformed all 0)",
      drops.every(
        (d) =>
          d &&
          d.wrongKey === 0 &&
          d.mlsRefused === 0 &&
          d.wrongSlot === 0 &&
          d.counterGapsDropped === 0 &&
          d.epochKeysExpired === 0 &&
          d.proofMissing === 0 &&
          d.pendingOverflow === 0 &&
          (d.itemsDropped ?? 0) === 0 &&
          d.unsupported === 0 &&
          d.malformed === 0
      ),
      JSON.stringify(drops)
    );

    // Messages left the core state for pages of 200: a conversation of more
    // than 200 messages spans two pages. Make sure this one does, reload,
    // and find every message again from the encrypted vault.
    const shown = (await feedMessages(alice.page)).length;
    if (shown <= 200) {
      const fill = (i) => `fill-${String(i).padStart(3, "0")}`;
      await sendRange(alice.page, fill, 1, 201 - shown);
      await waitFor(async () => (await feedMessages(alice.page)).filter((m) => m.own && m.text.startsWith("fill-")).every((m) => m.status === "included"), "filler messages confirmed", 300000);
    }
    const total = (await feedMessages(alice.page)).length;
    const pagesBefore = await vaultPages(alice.page);
    check(
      "a conversation of more than 200 messages is stored as two pages (index 0 and 1)",
      total > 200 && pagesBefore.some((p) => p.index === 0) && pagesBefore.some((p) => p.index === 1),
      `${total} messages, pages ${pagesBefore.map((p) => p.index).join(",")}`
    );
    const pageText = pagesBefore.map((p) => Buffer.from(p.bytes));
    check("no plaintext message in the stored pages", pageText.length > 0 && pageText.every((b) => !b.includes("a2b-001") && !b.includes("b2a-001") && !b.includes("hi Alice")));

    await alice.page.reload();
    await conversation(alice.page, "Bob").click({ timeout: 120000 });
    await alice.page.locator(".feed article.msg").first().waitFor({ timeout: 120000 });
    const firstPage = (await feedMessages(alice.page)).length;
    check("after the reload the conversation opens on its newest 200 messages, older ones on demand", firstPage === 200 && (await alice.page.locator("[data-older-messages]").count()) === 1, `${firstPage} shown`);
    const allLoaded = await loadAllOlder(alice.page);
    const reloaded = await feedMessages(alice.page);
    const burstAfter = (prefix) => reloaded.filter((m) => m.text.startsWith(prefix)).map((m) => m.text);
    check(
      `after a reload all ${2 * perSide} burst messages are back from the vault, once each and in order`,
      allLoaded && sameList(burstAfter("a2b-"), expected(a2b)) && sameList(burstAfter("b2a-"), expected(b2a)) && reloaded.length === total,
      `${reloaded.length}/${total} shown, a2b ${burstAfter("a2b-").length}, b2a ${burstAfter("b2a-").length}`
    );
    check("the page boundary is crossed: the first message of the conversation is back too", reloaded[0]?.text === "hello from Alice <b>not html</b>", reloaded[0]?.text ?? "none");
  }

  // The browser hides the Poste's pings: a network change reopens the feed
  // at once instead of after 16 minutes of silence, and it still delivers.
  const loopOf = async (page) => (await page.evaluate(() => window.__qxp2Diagnostics?.()))?.loop;
  const before = await loopOf(bob.page);
  await bob.context.setOffline(true);
  await bob.context.setOffline(false);
  const after = await waitFor(async () => {
    const loop = await loopOf(bob.page);
    return loop && loop.pageReconnects >= before.pageReconnects + 1 && loop.connects > before.connects ? loop : null;
  }, "feed reopened after offline/online", 60000).catch(() => null);
  check(
    "going offline and back online reopens the feed at once",
    Boolean(after),
    `pageReconnects ${before?.pageReconnects} -> ${after?.pageReconnects}, connects ${before?.connects} -> ${after?.connects}`
  );
  await conversation(alice.page, "Bob").click();
  await alice.page.locator('textarea[name="message"]').fill("after the network change");
  await alice.page.keyboard.press("Enter");
  await conversation(bob.page, "Alice").click();
  await bob.page.locator(".feed article.msg", { hasText: "after the network change" }).waitFor({ timeout: 120000 });
  check("a message sent after the network change arrives", true);

  // NOT: notifications while the page is hidden, never with web push. With
  // the permission granted and the device switch on, a hidden page shows
  // exactly one notification per message, "QxChat" / "New message" in the
  // user's language; a muted conversation shows none.
  {
    await conversation(alice.page, "Bob").click();
    await bob.context.grantPermissions(["notifications"], { origin: new URL(APP_URL).origin });
    await bob.page.addInitScript(() => {
      const Real = window.Notification;
      window.__notifications = [];
      window.Notification = new Proxy(Real, {
        construct(target, args) {
          window.__notifications.push({ title: String(args[0]), body: String(args[1]?.body ?? ""), tag: String(args[1]?.tag ?? ""), silent: args[1]?.silent === true });
          return Reflect.construct(target, args);
        },
        get(target, key) {
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        }
      });
      // Event types the worker pushed, to tell a silent core from a silent page.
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
    });
    await bob.page.reload();
    await openSettings(bob.page, "notifications");
    await bob.page.locator('[data-device-notifications] [data-value="new"]').click();
    // Saved once the choice is enabled again (it is disabled while the worker writes).
    await notifySaved(bob.page, "new");
    await leaveSettings(bob.page);
    await bob.page.reload();
    await openSettings(bob.page, "notifications");
    check("the device notification switch is saved in the account state", (await bob.page.locator('[data-device-notifications] [data-value="new"]').getAttribute("aria-checked", { timeout: 30000 })) === "true");
    // The switch must never look saved before it is: flip it and reload at
    // once, 20 times; every reload shows the last value set.
    {
      const lost = [];
      for (let i = 0; i < 20; i++) {
        const want = i % 2 === 1;
        const value = want ? "new" : "none";
        await bob.page.locator(`[data-device-notifications] [data-value="${value}"]`).click();
        await notifySaved(bob.page, value);
        await bob.page.reload();
        await openSettings(bob.page, "notifications");
        const shown = (await bob.page.locator('[data-device-notifications] [data-value="new"]').getAttribute("aria-checked", { timeout: 30000 })) === "true";
        if (shown !== want) lost.push(`reload ${i + 1}: set ${want}, shown ${shown}`);
      }
      check("the device notification switch survives 20 reloads right after it is set", lost.length === 0, lost.join("; "));
    }
    await audit(bob.page, "settings, notifications on");
    await leaveSettings(bob.page);
    const NEW_MESSAGE = { en: "New message", fr: "Nouveau message", es: "Mensaje nuevo", ru: "Новое сообщение", pl: "Nowa wiadomość" };
    const shown = [];
    for (const [lang, body] of Object.entries(NEW_MESSAGE)) {
      await bob.page.evaluate((l) => localStorage.setItem("qxchat2:locale", l), lang);
      await bob.page.reload();
      await bob.page.locator('textarea[name="message"], [role="option"]').first().waitFor({ timeout: 120000 });
      await bob.page.evaluate(() => window.__setHidden(true));
      await alice.page.locator('textarea[name="message"]').fill(`notify ${lang}`);
      await alice.page.keyboard.press("Enter");
      await bob.page.waitForFunction(() => window.__notifications.length > 0, null, { timeout: 60000 }).catch(() => undefined);
      await bob.page.waitForTimeout(3000);
      shown.push({ lang, list: await bob.page.evaluate(() => window.__notifications) });
      const list = shown[shown.length - 1].list;
      check(`hidden page: exactly one notification "QxChat" / "${body}" (${lang})`, list.length === 1 && list[0].title === "QxChat" && list[0].body === body, `${JSON.stringify(list)} events=${await bob.page.evaluate(() => window.__events.join(","))}`);
    }
    check("notifications never carry the message text or the contact's name", shown.every((s) => s.list.every((n) => !n.body.includes("notify") && !n.title.includes("Alice"))));
    await bob.page.evaluate(() => localStorage.setItem("qxchat2:locale", "en"));
    await bob.page.reload();
    await conversation(bob.page, "Alice").click();
    await bob.page.evaluate(() => {
      window.__notifications = [];
      window.__setHidden(true);
    });
    await alice.page.locator('textarea[name="message"]').fill("silent notification from Alice");
    await alice.page.getByRole("button", { name: "Send silently", exact: true }).click();
    await bob.page.locator(".feed").getByText("silent notification from Alice", { exact: true }).waitFor({ timeout: 120000 });
    const silentShown = await waitFor(async () => {
      const list = await bob.page.evaluate(() => window.__notifications);
      return list.length === 1 ? list : null;
    }, "Bob's notification for the silent message");
    await bob.page.evaluate(() => {
      window.__notifications = [];
    });
    await alice.page.locator('textarea[name="message"]').fill("normal notification from Alice");
    await alice.page.getByRole("button", { name: "Send", exact: true }).click();
    await bob.page.locator(".feed").getByText("normal notification from Alice", { exact: true }).waitFor({ timeout: 120000 });
    const normalShown = await waitFor(async () => {
      const list = await bob.page.evaluate(() => window.__notifications);
      return list.length === 1 ? list : null;
    }, "Bob's notification for the normal message");
    check(
      "Bob's Notification.silent is true only for Alice's silent send",
      silentShown[0]?.silent === true && normalShown[0]?.silent === false,
      `silent=${JSON.stringify(silentShown)} normal=${JSON.stringify(normalShown)}`
    );
    await bob.page.evaluate(() => {
      window.__notifications = [];
      window.__setHidden(false);
    });
    await conversationMenu(bob.page, "[data-conversation-settings-open]");
    await bob.page.getByRole("button", { name: "Mute notifications" }).click();
    await bob.page.getByRole("menuitemradio", { name: "For 1 hour" }).click();
    await bob.page.locator("[data-muted-until]").getByText("Muted until").waitFor();
    await audit(bob.page, "conversation settings, muted");
    await closeDialog(bob.page);
    await bob.page.evaluate(() => window.__setHidden(true));
    await alice.page.locator('textarea[name="message"]').fill("while muted");
    await alice.page.keyboard.press("Enter");
    await bob.page.locator(".feed").getByText("while muted").waitFor({ timeout: 120000 });
    await bob.page.waitForTimeout(3000);
    const muted = await bob.page.evaluate(() => window.__notifications);
    check("a muted conversation shows no notification", muted.length === 0, JSON.stringify(muted));
    await bob.page.evaluate(() => window.__setHidden(false));
  }

  // CON: Alice blocks Carol. What Carol sends meanwhile is dropped unseen;
  // after the unblock, new messages arrive. Removing Frank is local.
  await conversation(alice.page, "Carol").click();
  await conversationMenu(alice.page, "Block");
  await alice.page.locator("[data-contact-blocked]").waitFor({ timeout: 30000 });
  check(
    "a blocked contact cannot be written to: the composer gives way to the unblock card",
    (await alice.page.locator('textarea[name="message"]').count()) === 0 && (await alice.page.getByRole("status").getByRole("button", { name: "Unblock", exact: true }).isVisible())
  );
  await conversation(carol.page, "Alice").click();
  await carol.page.locator('textarea[name="message"]').fill("written while blocked");
  await carol.page.keyboard.press("Enter");
  // Carol scanned the code of another conversation earlier: her numbers with Alice differ, so the app asks before it sends.
  const unmatched = carol.page.getByRole("alertdialog").locator("[data-key-continue]");
  await unmatched.waitFor({ timeout: 30000 });
  check("after a check that failed, nothing leaves before the person says to continue", (await carol.page.locator(".feed article.msg", { hasText: "written while blocked" }).getByText("in the signed feed").count()) === 0);
  await unmatched.click();
  await carol.page.locator(".feed article.msg", { hasText: "written while blocked" }).getByText("in the signed feed").waitFor({ timeout: 120000 });
  const blockedAt = await feedSize(carol.page);
  await waitFor(async () => (await feedSize(alice.page)) >= blockedAt, "Alice's feed past the blocked message", 120000);
  await alice.page.getByRole("status").getByRole("button", { name: "Unblock", exact: true }).click();
  await carol.page.locator('textarea[name="message"]').fill("written after the unblock");
  await carol.page.keyboard.press("Enter");
  await carol.page.locator(".feed article.msg", { hasText: "written after the unblock" }).getByText("in the signed feed").waitFor({ timeout: 120000 });
  await alice.page.locator(".feed").getByText("written after the unblock").waitFor({ timeout: 120000 });
  check("a message sent while blocked is dropped unseen; after the unblock messages arrive", (await alice.page.locator(".feed").getByText("written while blocked").count()) === 0);
  await conversation(alice.page, "Frank").click();
  await conversationMenu(alice.page, "Remove");
  await alice.page.getByRole("button", { name: "Remove the contact" }).click();
  await waitFor(async () => (await conversation(alice.page, "Frank").count()) === 0, "Frank removed", 30000);
  check("a removed contact and its conversation are gone from this device", (await conversation(alice.page, "Bob").count()) === 1);

  // A second tab of the same profile must not run a second client.
  const second = await alice.context.newPage();
  await second.goto(`${APP_URL}#/`);
  await second.getByText("already open in another tab").waitFor({ timeout: 30000 });
  check("a second tab is refused while the first one runs", (await second.locator('textarea[name="message"]').count()) === 0);
  await second.close();

  // Reload: the state comes back from the encrypted vault.
  await alice.page.reload();
  await conversation(alice.page, "Bob").waitFor({ timeout: 120000 });
  await conversation(alice.page, "Bob").click();
  await loadAllOlder(alice.page);
  // The oldest messages may sit above the shown window: read the whole conversation.
  await waitFor(async () => (await feedMessages(alice.page)).some((m) => m.text === "hi Alice"), "\"hi Alice\" back in the conversation", 60000);
  check("state restored from the vault after reload", true);

  const vault = await vaultRecord(alice.page);
  const blob = Buffer.from(vault.bytes);
  check("vault holds a sealed state in the current format (1)", blob.length > 1000 && blob[0] === 1);
  check("no plaintext message or login in the vault", !blob.includes("hi Alice") && !blob.includes(`alice${suffix}`));
  check("vault key is a non-extractable AES-GCM device key", vault.mode === "device" && vault.extractable === false && vault.algorithm === "AES-GCM");

  // VLT: protect the vault with a passphrase, reload, unlock; a second
  // account in the same browser has its own vault and sees nothing.
  const VAULT_PASS = "four unrelated words, Alice 2026";
  await openSettings(alice.page, "privacy", "Settings", "lock");
  await alice.page.locator('[data-vault-edit="passphrase"]').click();
  await alice.page.locator('input[name="vaultPassphrase"]').fill(VAULT_PASS);
  await alice.page.locator('input[name="vaultPassphraseConfirm"]').fill(VAULT_PASS);
  await alice.page.getByRole("button", { name: "Save the passphrase" }).click();
  await alice.page.locator("[data-auto-lock]").waitFor({ timeout: 60000 });
  await leaveSettings(alice.page);
  const sealedSlot = await vaultRecord(alice.page);
  check("the vault key is now wrapped by the passphrase (no device key left)", sealedSlot.mode === "sealed" && sameList(sealedSlot.wraps, ["passphrase"]) && sealedSlot.algorithm === undefined);
  const sealedBlob = Buffer.from(sealedSlot.bytes);
  const sealedPages = (await vaultPages(alice.page)).map((p) => Buffer.from(p.bytes));
  check(
    "the passphrase-protected vault holds no plaintext",
    sealedBlob[0] === 1 &&
      !sealedBlob.includes(`alice${suffix}`) &&
      !sealedBlob.includes(VAULT_PASS) &&
      sealedPages.length > 1 &&
      sealedPages.every((b) => !b.includes("b2a-001") && !b.includes(VAULT_PASS))
  );
  await alice.page.reload();
  await alice.page.getByRole("heading", { name: "QxChat is locked" }).waitFor({ timeout: 60000 });
  check("after a reload the account stays closed until the passphrase is given", (await alice.page.getByRole("option").count()) === 0);
  await audit(alice.page, "lock screen");
  await alice.page.locator('input[name="unlockPassphrase"]').fill("not the passphrase, sorry");
  await alice.page.getByRole("button", { name: "Open", exact: true }).click();
  await alice.page.getByRole("heading", { name: "Wrong passphrase" }).waitFor({ timeout: 60000 });
  await audit(alice.page, "lock screen, wrong passphrase");
  await alice.page.locator('input[name="unlockPassphrase"]').fill(VAULT_PASS);
  await alice.page.getByRole("button", { name: "Open", exact: true }).click();
  await conversation(alice.page, "Bob").click({ timeout: 120000 });
  await alice.page.locator(".feed").getByText(`b2a-${String(Math.max(10, Math.floor(MESSAGES / 2))).padStart(3, "0")}`).waitFor({ timeout: 60000 });
  check("reloaded from the passphrase-protected vault: every conversation and message back", true);
  await alice.page.locator('textarea[name="message"]').fill("after unlocking");
  await alice.page.keyboard.press("Enter");
  await bob.page.locator(".feed").getByText("after unlocking").waitFor({ timeout: 120000 });
  check("the unlocked account sends again", true);

  await openSettings(alice.page, "profile");
  await alice.page.locator("[data-other-accounts]").click();
  await alice.page.getByRole("button", { name: "Add another account" }).click();
  await register(alice.page, `alicework${suffix}`, "alice second account", "Alice at work");
  check("a second account in the same browser starts without any conversation", (await alice.page.getByRole("option").count()) === 0);
  const twoAccounts = await vaultRecord(alice.page);
  check("each account has its own vault entry and device key", twoAccounts.accounts === 2 && twoAccounts.id !== sealedSlot.id && twoAccounts.mode === "device");
  await openSettings(alice.page, "profile");
  await alice.page.locator("[data-other-accounts]").click();
  await alice.page.getByRole("button", { name: /Locked account/ }).click();
  await alice.page.getByRole("heading", { name: "QxChat is locked" }).waitFor({ timeout: 60000 });
  await alice.page.locator('input[name="unlockPassphrase"]').fill(VAULT_PASS);
  await alice.page.getByRole("button", { name: "Open", exact: true }).click();
  await conversation(alice.page, "Bob").click({ timeout: 120000 });
  await alice.page.locator(".feed").getByText("after unlocking").waitFor({ timeout: 60000 });
  check("switching back to the first account needs its passphrase and finds its conversations", true);

  // REC / ACC: forgotten password on a fresh device, password change,
  // account deletion.
  const grace = await openProfile("grace", problems);
  const graceLogin = `grace${suffix}`;
  const graceWords = await register(grace.page, graceLogin, "grace first password", "Grace");

  // A short code, read aloud: shown big with a 10-minute countdown,
  // typed back (any case, no dash) once; a malformed code is refused on the
  // device, a used one by the server.
  await grace.page.getByRole("button", { name: "New chat" }).click();
  await grace.page.getByRole("menuitem", { name: "Add someone" }).click();
  await grace.page.locator("[data-add-code]").click();
  await grace.page.getByRole("button", { name: "New short code" }).click();
  const shortCode = await grace.page.locator("[data-invite-code]").innerText({ timeout: 120000 });
  await audit(grace.page, "invite dialog, short code");
  const seconds = Number(await grace.page.locator("[data-invite-countdown]").getAttribute("data-seconds"));
  check("a short invite code is shown as XXXX-XXXX with a countdown of about 10 minutes", /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/.test(shortCode) && seconds > 540 && seconds <= 660, `${seconds} s`);
  await grace.page.waitForTimeout(2200);
  const later = Number(await grace.page.locator("[data-invite-countdown]").getAttribute("data-seconds"));
  check("the countdown runs", later < seconds, `${seconds} -> ${later}`);
  await bob.page.getByRole("button", { name: "New chat" }).click();
  await bob.page.getByRole("menuitem", { name: "Add someone" }).click();
  await bob.page.locator("[data-add-code]").click();
  const codeInput = bob.page.locator('input[name="inviteCode"]');
  await codeInput.fill("ABCD-12");
  await bob.page.getByRole("button", { name: "Use the code" }).click();
  const malformed = await bob.page.locator("[data-invite-code-error]").innerText({ timeout: 30000 });
  check("a malformed code is refused with its own message", /not a valid code/.test(malformed), malformed);
  await audit(bob.page, "invite dialog, code refused");
  await codeInput.fill(shortCode.replace("-", "").toLowerCase());
  await bob.page.getByRole("button", { name: "Use the code" }).click();
  const spinner = await bob.page.locator("[data-invite-code-checking]").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false);
  await conversation(bob.page, "Grace|\\(no name\\)").first().waitFor({ timeout: 120000 });
  await conversation(grace.page, "Bob").waitFor({ timeout: 120000 });
  check("contact established with a typed short code (lower case, no dash); a spinner showed while it was checked", spinner);
  await bob.page.getByRole("button", { name: "New chat" }).click();
  await bob.page.getByRole("menuitem", { name: "Add someone" }).click();
  await bob.page.locator("[data-add-code]").click();
  await bob.page.locator('input[name="inviteCode"]').fill(shortCode);
  await bob.page.getByRole("button", { name: "Use the code" }).click();
  const used = await bob.page.locator("[data-invite-code-error]").innerText({ timeout: 120000 });
  check("a short code works once: a second use is refused (unknown, used or expired)", /unknown, already used or expired/.test(used), used);
  await closeDialog(bob.page);
  await closeDialog(grace.page);

  // Backups are on once the recovery words are saved; "back up now".
  await openSettings(grace.page, "devices", "Settings", "words");
  const backupOn = await grace.page.locator("[data-backup-status]").getAttribute("data-enabled");
  await leaveSettings(grace.page);
  const firstVersion = await backupNow(grace.page, { audited: true });
  check("account backups are on after the recovery setup, and a backup is written on request", backupOn === "true" && firstVersion >= 1, `on=${backupOn} version=${firstVersion}`);
  await grace.context.close();
  const graceNew = await openProfile("grace-new", problems);
  await openRecovery(graceNew.page);
  await graceNew.page.locator('input[name="login"]').fill(graceLogin);
  await graceNew.page.locator('textarea[name="recoveryWords"]').fill([...graceWords.slice(0, 23), "qxchat"].join(" "));
  await graceNew.page.getByText("One of the words is wrong").waitFor({ timeout: 30000 });
  await audit(graceNew.page, "onboarding: recovery refused");
  check("a mistyped recovery phrase is refused on the device, before any request", true);
  await graceNew.page.locator('textarea[name="recoveryWords"]').fill(`  ${graceWords.join("   ").toUpperCase()} `);
  await newPassword(graceNew.page, "grace second password");
  await graceNew.page.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
  check("recovered on a fresh device with the 24 words (any case and spacing) and a new password", (await graceNew.page.locator("[data-recovery-setup]").count()) === 0);
  // The backup comes back on the new device; a first read cannot prove it
  // is the newest version, and the page says so calmly.
  const restoredNotice = graceNew.page.locator("[data-restore-notice] [data-backup-restored]");
  await restoredNotice.waitFor({ timeout: 120000 });
  const freshness = await restoredNotice.getAttribute("data-freshness");
  // A first read is "unverifiable"; a core that finds the backup in the key log says "logged". Each has its notice.
  const notice = freshness === "logged" ? "[data-backup-logged]" : "[data-backup-unverifiable]";
  const freshnessText = await graceNew.page.locator(notice).innerText();
  const restoredContacts = await graceNew.page.locator("[data-backup-contacts] li").allInnerTexts();
  check(
    "the backup is restored on the new device: contacts to reconnect, same identity, freshness unverifiable or logged with its notice",
    ((freshness === "unverifiable" && /server may have served an older backup/.test(freshnessText)) || (freshness === "logged" && /could still hide a newer one/.test(freshnessText))) && restoredContacts.some((c) => c.startsWith("Bob")) && (await graceNew.page.getByText("Your safety numbers are the same as before.").count()) === 1,
    `${freshness} / ${restoredContacts.join(",")}`
  );
  await audit(graceNew.page, "backup restored notice");
  await graceNew.page.locator("[data-restore-notice]").getByRole("button", { name: "OK" }).click();

  // The operator serves an older backup: this device saw a newer version,
  // so nothing is restored and the backup-rollback alarm is raised.
  if (!REMOTE) {
    await psql("CREATE TABLE public.saved_backups AS SELECT * FROM poste.backups; CREATE TABLE public.saved_parts AS SELECT * FROM poste.backup_parts;", dbUrl());
    const newer = await backupNow(graceNew.page);
    await psql(
      `BEGIN;
       CREATE TEMP TABLE rolled AS SELECT b.id FROM poste.backups b JOIN public.saved_backups s USING (id) WHERE b.version <> s.version;
       DELETE FROM poste.backup_parts WHERE id IN (SELECT id FROM rolled);
       INSERT INTO poste.backup_parts SELECT * FROM public.saved_parts WHERE id IN (SELECT id FROM rolled);
       UPDATE poste.backups b SET version = s.version, parts = s.parts FROM public.saved_backups s WHERE b.id = s.id AND b.id IN (SELECT id FROM rolled);
       COMMIT;`,
      dbUrl()
    );
    await openSettings(graceNew.page, "devices", "Settings", "words");
    await graceNew.page.locator("[data-backup-restore-open]").click();
    await graceNew.page.locator('textarea[name="backupWords"]').fill(graceWords.join(" "));
    await graceNew.page.getByRole("button", { name: "Restore the backup" }).click();
    const rollback = await graceNew.page.locator('[data-backup-sheet] [data-backup-problem="rollback"]').innerText({ timeout: 120000 });
    await audit(graceNew.page, "settings, backup refused");
    await leaveSettings(graceNew.page);
    const alarm = await graceNew.page.locator("[data-alarms]").filter({ hasText: "older one" }).innerText({ timeout: 60000 });
    check(
      "an older backup served after a newer one is refused (rollback) with the backup-rollback alarm",
      newer > firstVersion && /already seen a newer backup/.test(rollback) && /server served an older one/.test(alarm),
      `v${newer} / ${rollback.slice(0, 60)} / ${alarm.slice(0, 60)}`
    );
    await audit(graceNew.page, "backup rollback alarm");
    await graceNew.page.locator("[data-alarms]").filter({ hasText: "older one" }).getByRole("button", { name: "Dismiss" }).click();
  }
  await openSettings(graceNew.page, "profile");
  await graceNew.page.locator("[data-settings-password]").click();
  await graceNew.page.locator('input[name="currentPassword"]').fill("grace second password");
  await graceNew.page.locator('input[name="newPassword"]').fill("grace third password");
  await graceNew.page.locator('input[name="newPasswordAgain"]').fill("grace third password");
  await graceNew.page.getByRole("button", { name: "Change the password" }).click();
  await graceNew.page.locator("[data-password-changed]").waitFor({ timeout: 120000 });
  await graceNew.page.keyboard.press("Escape");
  await leaveSettings(graceNew.page);
  const graceCheck = await openProfile("grace-check", problems);
  const oldRefused = await loginAs(graceCheck.page, graceLogin, "grace first password");
  const midRefused = await loginAs(graceCheck.page, graceLogin, "grace second password");
  const changedOk = await loginAs(graceCheck.page, graceLogin, "grace third password");
  check("after recovery and a password change only the newest password logs in", oldRefused !== "inbox" && midRefused !== "inbox" && changedOk === "inbox", `${oldRefused} / ${midRefused} / ${changedOk}`);
  await graceCheck.context.close();
  await openSettings(graceNew.page, "profile");
  await graceNew.page.locator("[data-settings-delete]").click();
  await graceNew.page.locator('input[name="deletePassword"]').fill("grace third password");
  await graceNew.page.locator('input[name="confirmDelete"]').check();
  await graceNew.page.getByRole("button", { name: "Delete my account" }).click();
  await graceNew.page.getByRole("button", { name: "Create an account" }).waitFor({ timeout: 120000 });
  const graceGone = await openProfile("grace-gone", problems);
  const deletedRefused = await loginAs(graceGone.page, graceLogin, "grace third password");
  check("a deleted account no longer logs in, and this device kept nothing of it", deletedRefused !== "inbox" && (await vaultRecord(graceNew.page)).accounts === 0, deletedRefused);
  await graceGone.context.close();
  await graceNew.context.close();

  // Log out: this device's keys and conversations are erased.
  await openSettings(carol.page, "profile");
  await carol.page.locator("[data-settings-logout]").click();
  await audit(carol.page, "logout confirmation");
  await carol.page.getByRole("button", { name: "Erase and log out" }).click();
  await carol.page.getByRole("button", { name: "Create an account" }).waitFor({ timeout: 60000 });
  check("logout returns to onboarding with no conversation left", (await carol.page.getByRole("option").count()) === 0);

  // VIA: the operator signs configuration 2 and the planes announce it; a
  // client on configuration 1 offers to reload, then runs on 2; a replay of
  // configuration 1 is refused.
  if (!REMOTE) {
    check("clients run on the signed configuration 1", (await configSeqShown(bob.page)) === 1);
    await signConfig(2);
    writeFileSync(join(work, "planes.toml"), `${readFileSync(join(work, "planes.toml"), "utf8")}\nsigned_config = "${join(work, "signed-2.bin")}"\n`);
    await restartPlanes();
    await bob.page.locator("[data-config-outdated]").waitFor({ timeout: 120000 });
    check("a plane announcing a newer signed configuration makes the page offer a reload", true);
    await audit(bob.page, "configuration outdated");
    await serveSigned(2);
    await bob.page.reload();
    await conversation(bob.page, "Alice").waitFor({ timeout: 120000 });
    check("after the reload the client runs on configuration 2", (await configSeqShown(bob.page)) === 2);
    // Carol logged out: her browser holds no account, only the floor.
    await carol.page.reload();
    await carol.page.getByRole("button", { name: "Create an account" }).waitFor({ timeout: 120000 });
    await serveSigned(1);
    await bob.page.reload();
    const refusal = await bob.page.locator("[data-start-error]").innerText({ timeout: 120000 });
    check("a replayed older signed configuration is refused: the app does not connect", /older configuration/.test(refusal), refusal);
    await audit(bob.page, "start refused");
    await carol.page.reload();
    const emptyRefusal = await carol.page.locator("[data-start-error]").innerText({ timeout: 120000 });
    check("the replay is refused in a browser without any account too (browser-wide floor)", /older configuration/.test(emptyRefusal), emptyRefusal);
    await serveSigned(2);
    await bob.page.reload();
    await conversation(bob.page, "Alice").waitFor({ timeout: 120000 });
  }

  // Keyboard only: Kim registers, invites Bob, writes to him and opens the
  // settings with Tab, Shift+Tab, the arrow keys, Space, Enter and Escape.
  {
    kim = await openProfile("kim", problems);
    const k = kim.page;
    const stops = [];
    const go = async (reached, options) => {
      const trail = await tabTo(k, reached, options);
      stops.push(...trail);
      return trail.at(-1);
    };
    const press = (key) => k.keyboard.press(key);
    const type = (text) => k.keyboard.type(text);
    await k.getByRole("button", { name: TEXT.en.register }).waitFor({ timeout: 60000 });
    await go((f) => f.label === TEXT.en.register);
    await press("Enter");
    await k.locator('[data-arrival="invitation"]').waitFor();
    await go((f) => f.label === "I don't have one");
    await press("Enter");
    await k.locator('input[name="login"]').waitFor();
    check("keyboard: opening a page puts the focus in its first field", (await focused(k)).name === "login", JSON.stringify(await focused(k)));
    const password = "kim keyboard password";
    await type(`kim${suffix}`);
    await go((f) => f.name === "displayName");
    await type("Kim");
    await press("Enter");
    await k.locator('input[name="password"]').waitFor();
    await k.locator('input[name="login"]').waitFor({ state: "detached" });
    await type(password);
    await go((f) => f.name === "confirm");
    await type(password);
    await press("Enter");
    await k.locator("[data-arrival-submit]").waitFor();
    await k.locator('input[name="password"]').waitFor({ state: "detached" });
    await go((f) => f.label === "Continue without");
    await press("Enter");
    await k.locator("[data-recovery-words]").waitFor({ timeout: 120000 });
    const words = await k.locator("[data-recovery-words] li code").allInnerTexts();
    await go((f) => f.label === "I wrote them down");
    await press("Enter");
    await k.locator("input[data-recovery-position]").first().waitFor();
    for (const input of await k.locator("input[data-recovery-position]").all()) {
      const position = Number(await input.getAttribute("data-recovery-position"));
      const name = await input.getAttribute("name");
      if ((await focused(k)).name !== name) await go((f) => f.name === name);
      await type(words[position]);
    }
    await press("Enter");
    const invite = k.getByRole("button", { name: TEXT.en.invite });
    await invite.waitFor({ timeout: 120000 });
    check("keyboard: registration and the recovery words are done with Tab and Enter alone", true);

    await go((f) => f.label === TEXT.en.invite);
    await press("Enter");
    // The new-chat menu takes the focus on its first entry, "Add someone".
    await k.getByRole("menuitem", { name: "Add someone" }).waitFor();
    check("keyboard: the new-chat menu opens on Add someone", (await focused(k)).label === "Add someone", (await focused(k)).label);
    await press("Enter");
    await k.getByRole("dialog").waitFor();
    const inside = [];
    for (let i = 0; i < 12; i++) {
      await press("Tab");
      inside.push(await focused(k));
    }
    for (let i = 0; i < 12; i++) {
      await press("Shift+Tab");
      inside.push(await focused(k));
    }
    check(
      "keyboard: Tab and Shift+Tab stay inside an open dialog",
      inside.every((f) => f.inDialog),
      inside.filter((f) => !f.inDialog).map((f) => f.label || f.tag).join(" > ")
    );
    stops.push(...inside);
    await go((f) => f.tag === "button" && (f.label ?? "").startsWith("Show my code") && f.inDialog);
    await press("Enter");
    const linkInput = k.locator("input[data-invite-link]");
    const kimLink = await waitFor(async () => (await linkInput.count()) && linkInput.inputValue(), "keyboard invitation link");
    await press("Escape");
    await k.getByRole("dialog").waitFor({ state: "hidden", timeout: 10000 });
    const back = await focused(k);
    check("keyboard: Escape closes the dialog and gives the focus back to the button that opened it", back.label === TEXT.en.invite, back.label || back.tag);

    await bob.page.goto(kimLink);
    await bob.page.getByRole("dialog").getByRole("button", { name: "Accept" }).click();
    await conversation(k, "Bob").waitFor({ timeout: 120000 });
    await go((f) => f.role === "option");
    await press("Enter");
    await k.locator(".conversation-header").getByText("Bob").waitFor({ timeout: 30000 });
    await go((f) => f.name === "message");
    await type("written with the keyboard only");
    await press("Enter");
    await conversation(bob.page, "Kim|\\(no name\\)").first().click({ timeout: 120000 });
    await bob.page.locator(".feed").getByText("written with the keyboard only").waitFor({ timeout: 120000 });
    const before = await go((f) => f.name !== "message", { back: true, max: 1 });
    const again = await go((f) => f.name === "message", { max: 1 });
    check(
      "keyboard: a conversation opens with Enter, a message goes with Enter, Shift+Tab and Tab step back and forth around the composer",
      !before.body && again.name === "message",
      before.label || before.tag
    );

    await go((f) => f.label === TEXT.en.settings, { back: true, max: 40 });
    await press("Enter");
    await k.locator("[data-settings-home]").waitFor();
    const section = await go((f) => f.label === "Appearance", { max: 60 });
    await press("Enter");
    const opened = await k.locator('[data-settings-page="appearance"]').waitFor({ timeout: 10000 }).then(() => true, () => false);
    check(
      "keyboard: Settings opens with Enter, Tab reaches a section and Enter opens it",
      section?.label === "Appearance" && opened,
      `${section?.label || section?.tag}`
    );
    const hidden = new Set(stops.filter((f) => !f.shown && !f.body).map((f) => `${f.tag}${f.role ? `[${f.role}]` : ""} "${f.label}"`));
    check(`keyboard: every one of the ${stops.length} focus stops shows a visible focus indicator`, hidden.size === 0, [...hidden].join(", "));
  }

  // The worker runs the core's background work (token refills, queued
  // deposits, gossip proofs) at the ticks where the core has some; a
  // failed run is retried at the core's backoff deadline.
  const loop = await waitFor(async () => {
    const diag = await bob.page.evaluate(() => window.__qxp2Diagnostics?.());
    return diag?.loop?.maintenance > diag?.loop?.maintenanceErrors ? diag.loop : null;
  }, "maintenance ticks", 60000).catch(() => null);
  check("the worker calls maintenance() when the core has work and it succeeds", Boolean(loop) && loop.maintenance > loop.maintenanceErrors, JSON.stringify(loop));

  // A peer rotation is persistent core state, not a one-shot page event.
  {
    await conversation(alice.page, "Bob").click();
    await conversationMenu(alice.page, "[data-conversation-settings-open]");
    const rotation = alice.page.getByRole("dialog", { name: "Conversation with Bob" }).locator("[data-rotate-key]");
    await rotation.getByRole("button", { name: "Change my contact key" }).click();
    await rotation.getByRole("button", { name: "Change key", exact: true }).click();
    await rotation.locator("[data-rotate-sent]").waitFor({ timeout: 30000 });
    await closeDialog(alice.page);
    await conversation(bob.page, "Alice").click();
    await bob.page.locator('[data-key-changed="peer"]').waitFor({ timeout: 120000 });
    check("a peer key change shows its security alert", (await bob.page.locator(".feed").innerText()).includes("Alice's safety key changed"));
    await bob.page.reload();
    await conversation(bob.page, "Alice").click({ timeout: 120000 });
    await bob.page.locator('[data-key-changed="peer"]').waitFor({ timeout: 120000 });
    check("the peer key-change alert survives a reload from the encrypted core state", (await bob.page.locator(".feed").innerText()).includes("Alice's safety key changed"));
  }

  const sampled = { frames: 0, animations: 0 };
  for (const { page } of pages) {
    if (page.isClosed()) continue;
    const m = await page.evaluate(() => ({ frames: window.__qxpMotion?.frames ?? 0, animations: window.__qxpMotion?.animationsSeen ?? 0 })).catch(() => ({ frames: 0, animations: 0 }));
    sampled.frames += m.frames;
    sampled.animations += m.animations;
  }
  check(
    "no animation conflict in any flow: one animation per property, no style write over a running animation, interrupted animations retarget",
    motionViolations.length === 0 && sampled.animations > 0,
    `${sampled.frames} frames and ${sampled.animations} animations sampled in the open pages; ${motionViolations.slice(0, 10).map((v) => `${v.who} [${v.kind}] ${v.detail} (${v.step})`).join(" | ")}`
  );

  for (const { page } of [alice, bob, carol, kim]) {
    const violations = await page.evaluate(() => window.__cspViolations || []);
    for (const v of violations) problems.push(`csp: ${v}`);
  }
  check("no CSP or Trusted Types violation (enforced), page error or console error", problems.length === 0, problems.join(" | "));
} catch (error) {
  check("scenario completed", false, error instanceof Error ? error.message.split("\n").slice(0, 12).join(" | ") : String(error));
  for (const { name, page } of pages) {
    const text = await page.locator("body").innerText().catch(() => "(no view)");
    const diag = await page.evaluate(() => window.__qxp2Diagnostics?.()).catch((e) => String(e));
    console.log(`--- ${name} view:\n${text.slice(0, 800)}\n--- ${name} diagnostics: ${JSON.stringify(diag)}`);
  }
  console.log(`--- planes log (tail):\n${planesLog.split("\n").slice(-15).join("\n")}`);
} finally {
  await cleanup();
}

// Counted whether or not the scenario completed: a leak before a failure is still a leak.
const seen = watched.reduce((sum, w) => ({ requests: sum.requests + w.requests, websockets: sum.websockets + w.websockets }), { requests: 0, websockets: 0 });
check(
  `no page or worker contacted a host other than the server under test (${allowedHosts.join(", ")})`,
  foreignRequests.length === 0 && seen.requests > 0,
  `${seen.requests} requests and ${seen.websockets} WebSockets seen in ${watched.length} profiles; foreign: ${describeForeign(foreignRequests)}`
);

const blocking = a11y.violations.filter((v) => BLOCKING.has(v.impact));
const recorded = a11y.violations.filter((v) => !BLOCKING.has(v.impact));
check(
  `axe-core ${AXE_VERSION}: no serious or critical WCAG 2.2 A/AA violation on ${a11y.screens.length} screens, each in light and dark at phone and desktop size (${a11y.audits} audits)`,
  a11y.screens.length > 0 && blocking.length === 0,
  summarize(blocking).join(" | ")
);
check("axe-core made no request while it ran", a11y.audits > 0 && a11y.requests.length === 0, `${a11y.requests.length} requests ${a11y.requests.join(" | ")}`.trim());
for (const line of summarize(recorded)) console.log(`     recorded: ${line}`);
const smallTargets = new Map(a11y.smallTargets.map((t) => [`${t.control} "${t.name}"`, t.size]));
console.log(`     recorded: ${smallTargets.size} distinct controls under 48 px at phone width with a mouse pointer (touch screens get 48 px)${smallTargets.size ? `: ${[...smallTargets].slice(0, 12).map(([k, v]) => `${k} ${v}`).join(", ")}` : ""}`);
if (process.env.QXP_E2E_A11Y_REPORT) writeFileSync(process.env.QXP_E2E_A11Y_REPORT, JSON.stringify(a11y, null, 1));

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
