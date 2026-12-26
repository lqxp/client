#!/usr/bin/env node
/**
 * End-to-end test of 1:1 calls in the web client against the real server:
 * `qxp serve` with its Studio and media relay (Pons), a coturn TURN server
 * in a container (host network, 127.0.0.1 only), real PostgreSQL, and
 * headless browsers with fake media devices.
 *
 *   QXP_BIN=/path/to/qxp QXP_TEST_POSTGRES_URL=postgres://… \
 *   CHROMIUM=…/chrome node scripts/e2e-calls.mjs     (after `bun run build`)
 *
 * Alice calls Bob (video), Bob answers, frames flow both ways, Alice hangs
 * up; then a declined call and a call nobody answers (missed). The worker's
 * encoded transforms are watched from inside the worker: every frame Bob
 * receives (what Pons forwarded) must be one of the ciphertexts Alice's
 * transform produced and none of her plaintext frames, and every frame Bob
 * decrypts must be one of Alice's plaintext frames. The offer sent to the
 * relay must follow the SDP policy, every ICE candidate must be a relay
 * one, no page may ask any host but the server under test, and axe must
 * find no serious or critical WCAG issue on the call screens.
 *
 * The Calls destination then lists each side's calls (call history):
 * missed marked, call back, delete one, clear all.
 *
 * A docked call ends at once with a hang-up on either side or a lost media
 * path (the TURN server frozen), and its bar leaves.
 *
 * The caller goes through the pre-join screen (camera preview), the callee
 * answers from the ringing sheet; on the stage, the timer runs, the other
 * member's mute shows, the self view moves with the arrow keys and the
 * call docks beside the conversation. A voice call shows the
 * avatars instead of video tiles. A muted microphone sends no audio packet.
 *
 * The self view of a 1:1 call is small and beside the other person; hidden
 * or moved to another corner, it is the same after the page is reloaded
 * (the choice is in the vault). The call header shows the verification
 * state of the other member.
 *
 * Three members of a group then hold a video call: each decodes the two
 * others' video, the speaker view puts one member large, and a shared
 * screen (frame rate and quality chosen first) shows large to the others
 * until it is stopped.
 *
 * QXP_E2E_DIST=<dir> serves another build than dist/.
 *
 * QXP_E2E_CALL_SCREENS=<dir> saves screenshots of each call screen there,
 * desktop (1440x900) and phone (390x844), light and dark.
 *
 * QXP_E2E_FIREFOX=1 runs the call with Alice in Firefox as well
 * (`media.navigator.streams.fake`); Firefox without `RTCRtpScriptTransform`
 * fails the run.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize, extname } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium, firefox } from "playwright";
import { describeForeign, guardForeignRequests, hostsOf } from "./foreign-requests.mjs";
import { launchTracked, screenHelpers, screenMetrics, screenSuite, TEXT_PAGE, TEXT_TITLE } from "./e2e-screen.mjs";
import { saveWords, signUp } from "./e2e-arrival.mjs";

const BIN = process.env.QXP_BIN;
const PG = process.env.QXP_TEST_POSTGRES_URL;
const PODMAN = process.env.QXP_PODMAN || "podman";
const COTURN_IMAGE = process.env.QXP_COTURN_IMAGE || "mirror.gcr.io/coturn/coturn:4.7.0";
const WITH_FIREFOX = process.env.QXP_E2E_FIREFOX === "1";
/** "screen": only the screen sharing checks (e2e-screen.mjs). */
const ONLY = process.env.QXP_E2E_ONLY || "";
const METRICS = process.env.QXP_E2E_SCREEN_METRICS || "";
const SCREENS = process.env.QXP_E2E_CALL_SCREENS || "";
const DIST = process.env.QXP_E2E_DIST ? `${process.env.QXP_E2E_DIST.replace(/\/+$/, "")}/` : new URL("../dist/", import.meta.url).pathname;
if (!BIN || !existsSync(BIN)) fail("QXP_BIN must point to the qxp binary");
if (!PG) fail("QXP_TEST_POSTGRES_URL must be set (real PostgreSQL required)");
if (!existsSync(join(DIST, "index.html"))) fail("dist/ missing: run `bun run build` first");
const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

function fail(message) {
  console.error(`e2e-calls: ${message}`);
  process.exit(1);
}

const checks = [];
function check(name, ok, detail = "") {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}${process.env.QXP_E2E_TIMES === "1" ? ` [${new Date().toISOString()}]` : ""}`);
}

const tag = randomBytes(4).toString("hex");
const DB = `e2ecall_${tag}`;
const ROLE_PREFIX = `e2ecall${tag}`;
const PLANES = ["guichet", "poste", "vitrine"];
const work = mkdtempSync(join(tmpdir(), "qxp2-calls-"));
// QXP_E2E_PORT fixes the ports (a network shaper must know the TURN port, PORT + 1600).
const PORT = Number(process.env.QXP_E2E_PORT) || 19200 + Math.floor(Math.random() * 300);
const VITRINE_PORT = PORT + 400;
const WEB_PORT = PORT + 800;
const PONS_PORT = PORT + 1200;
const TURN_PORT = PORT + 1600;
/** coturn relays from this range to Pons (loopback only). */
const RELAY_PORTS = [PORT + 2000, PORT + 2099];
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const APP_URL = `${WEB_ORIGIN}/`;

let planes = null;
let planesLog = "";
/** Pages whose worker counters are printed when a check failed. */
const diagPages = [];
let coturn = null;
let web = null;
const browsers = [];

async function cleanup() {
  for (const b of browsers) await b.close().catch(() => {});
  web?.close();
  planes?.kill("SIGTERM");
  if (coturn) spawnSync(PODMAN, ["rm", "-f", coturn], { stdio: "ignore" });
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
    if (path === "/e2e-text") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(TEXT_PAGE);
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

/** coturn, relay-only, on loopback: the browsers' only way to Pons. */
function startCoturn(secret) {
  const name = `qxp-e2e-turn-${tag}`;
  const args = [
    "run", "-d", "--rm", "--name", name, "--network", "host", COTURN_IMAGE,
    "-n", "--listening-ip=127.0.0.1", "--relay-ip=127.0.0.1", `--listening-port=${TURN_PORT}`,
    `--min-port=${RELAY_PORTS[0]}`, `--max-port=${RELAY_PORTS[1]}`, "--use-auth-secret", `--static-auth-secret=${secret}`,
    "--realm=qxp.e2e", "--allow-loopback-peers", "--no-tls", "--no-dtls", "--no-tcp-relay", "--no-cli", "--fingerprint",
    // No log at all: coturn writes peer addresses in its log lines.
    "--no-stdout-log", "--log-file=/dev/null"
  ];
  const started = spawnSync(PODMAN, args, { encoding: "utf8" });
  if (started.status !== 0) throw new Error(`coturn: ${started.stderr}`);
  coturn = name;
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
  const secret = randomBytes(32).toString("hex");
  writeFileSync(join(work, "turn-secret"), secret);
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
      "",
      "[media]",
      `udp_listen = "127.0.0.1:${PONS_PORT}"`,
      `public_addr = "127.0.0.1:${PONS_PORT}"`,
      `turn_urls = ["turn:127.0.0.1:${TURN_PORT}?transport=udp"]`,
      `turn_secret_file = "${join(work, "turn-secret")}"`
    ].join("\n")
  );
  startCoturn(secret);
  planes = spawn(BIN, ["serve", "--config", join(work, "planes.toml"), "--listen", `127.0.0.1:${PORT}`, "--vitrine-listen", `127.0.0.1:${VITRINE_PORT}`], {
    stdio: ["ignore", "pipe", "pipe"],
    cwd: work,
    env: { ...process.env, RUST_LOG: "info" }
  });
  const append = (d) => (planesLog += d);
  planes.stdout.on("data", append);
  planes.stderr.on("data", append);
  await waitFor(() => planesLog.includes("planes listening"), "planes start", 300000);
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

/**
 * Runs in every page before the app: records the ICE servers and
 * candidates of each peer connection, and the offers the page hands to
 * the worker for the relay.
 */
function pageProbe() {
  const record = { iceServers: [], candidates: [], offers: [], connections: [], displays: [], displayStreams: [], screenTiers: [] };
  const devices = navigator.mediaDevices;
  if (devices?.getDisplayMedia) {
    const native = devices.getDisplayMedia.bind(devices);
    devices.getDisplayMedia = async (constraints) => {
      record.displays.push(constraints);
      const stream = await native(constraints);
      record.displayStreams.push(stream);
      return stream;
    };
  }
  Object.defineProperty(window, "__callProbe", { value: record });
  const Native = window.RTCPeerConnection;
  if (Native) {
    window.RTCPeerConnection = class extends Native {
      constructor(config, ...rest) {
        super(config, ...rest);
        record.iceServers.push(...(config?.iceServers ?? []).flatMap((s) => [s.urls].flat()));
        record.connections.push(this);
        this.addEventListener("icecandidate", (e) => {
          if (e.candidate?.candidate) record.candidates.push(e.candidate.candidate);
        });
      }
    };
  }
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (message, ...rest) {
    if (message && message.op === "calls.offer") record.offers.push(message.sdp);
    if (message && message.op === "calls.setScreenTier") record.screenTiers.push({ tier: message.tier, fps: message.fps, at: Date.now() });
    return post.call(this, message, ...rest);
  };
}

/**
 * Runs in the qxp.2 worker: wraps the transforms the worker builds for
 * each sender and receiver and keeps a hash of every frame going in and
 * out, by side (send: plaintext in, ciphertext out; recv: the reverse).
 */
function workerProbe() {
  const MAX = 20000;
  const fnv = (buffer) => {
    const bytes = new Uint8Array(buffer);
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193) >>> 0;
    return `${bytes.length}:${h.toString(16)}`;
  };
  const sides = { send: { in: new Set(), out: new Set() }, recv: { in: new Set(), out: new Set() } };
  // Our shared screen's line alone (send side), and how many of its frames went in and out.
  const screen = { in: new Set(), out: new Set(), framesIn: 0, framesOut: 0 };
  const add = (set, buffer) => {
    if (set.size < MAX) set.add(fnv(buffer));
  };
  self.__frameProbe = () => ({
    ...Object.fromEntries(Object.entries(sides).map(([k, v]) => [k, { in: [...v.in], out: [...v.out] }])),
    screen: { in: [...screen.in], out: [...screen.out], framesIn: screen.framesIn, framesOut: screen.framesOut }
  });
  let options = null;
  const handler = self.onrtctransform;
  self.onrtctransform = (event) => {
    options = event.transformer.options ?? null;
    try {
      handler.call(self, event);
    } finally {
      options = null;
    }
  };
  const Native = self.TransformStream;
  self.TransformStream = class extends Native {
    constructor(transformer, ...rest) {
      const s = options && sides[options.side];
      const isScreen = options?.side === "send" && options.media === "screen";
      if (!s || !transformer?.transform) {
        super(transformer, ...rest);
        return;
      }
      super(
        {
          transform(frame, controller) {
            add(s.in, frame.data);
            if (isScreen) {
              screen.framesIn++;
              add(screen.in, frame.data);
            }
            return transformer.transform(frame, {
              enqueue(out) {
                add(s.out, out.data);
                if (isScreen) {
                  screen.framesOut++;
                  add(screen.out, out.data);
                }
                controller.enqueue(out);
              },
              error: (e) => controller.error(e),
              terminate: () => controller.terminate(),
              get desiredSize() {
                return controller.desiredSize;
              }
            });
          }
        },
        ...rest
      );
    }
  };
}

async function qxpWorker(page) {
  return waitFor(() => page.workers().find((w) => w.url().includes("qxp2.worker") && probed.has(w)), "the qxp.2 worker", 60000);
}

async function openProfile(browser, name, problems, allowedHosts, foreign) {
  const isChromium = browser.browserType().name() === "chromium";
  const context = await browser.newContext({ locale: "en-US", ...(isChromium ? { permissions: ["camera", "microphone"] } : {}) });
  await guardForeignRequests(context, allowedHosts, name, foreign);
  await context.addInitScript(pageProbe);
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) problems.push(`${name} console: ${m.text()}`);
    if (process.env.QXP_E2E_TIMES === "1" && m.type() === "warning") console.log(`console ${name} [${new Date().toISOString()}]: ${m.text()}`);
  });
  await page.goto(`${APP_URL}#/`);
  await probeWorker(page);
  return page;
}

/** Installs the frame probe in the page's qxp.2 worker (again after a reload: a new worker). */
async function probeWorker(page) {
  const worker = await waitFor(() => page.workers().find((w) => w.url().includes("qxp2.worker") && !probed.has(w)), "a new qxp.2 worker", 60000);
  await waitFor(() => worker.evaluate(() => typeof self.onrtctransform === "function"), "the worker's transform handler", 60000);
  await worker.evaluate(workerProbe);
  probed.add(worker);
}
const probed = new WeakSet();

async function register(page, login, password, name) {
  await signUp(page, login, password, name);
  await saveWords(page);
  await page.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });
}

async function connectContacts(alice, bob, bobName, aliceName) {
  await alice.getByRole("button", { name: "New chat" }).click();
  // QXP_E2E_DIST may be a build from before "Add someone" (its sheet opened at once).
  const add = alice.getByRole("menuitem", { name: "Add someone" });
  if (await add.isVisible({ timeout: 2000 }).catch(() => false)) {
    await add.click();
    await alice.locator("[data-add-show]").click();
  } else await alice.getByRole("button", { name: "New invitation link" }).click();
  const input = alice.locator("input[data-invite-link]");
  const link = await waitFor(async () => (await input.count()) && input.inputValue(), "invitation link");
  await alice.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await bob.goto(link);
  await bob.getByRole("dialog").getByRole("button", { name: "Accept" }).click();
  await alice.getByRole("option", { name: new RegExp(bobName) }).click({ timeout: 120000 });
  await bob.getByRole("option", { name: new RegExp(`${aliceName}|\\(no name\\)`) }).first().click({ timeout: 120000 });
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
      return results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(" ")) }));
    },
    selector
  );
  for (const v of found) violations.push({ screen, ...v });
}

function policyProblems(sdp) {
  const lines = sdp.split(/\r\n/);
  const problems = [];
  if (lines.some((l) => l.startsWith("a=extmap:") && l.includes("audio-level"))) problems.push("audio level extension");
  const candidates = lines.filter((l) => l.startsWith("a=candidate:"));
  if (!candidates.length) problems.push("no candidate");
  if (candidates.some((l) => l.split(" ")[7] !== "relay")) problems.push("non-relay candidate");
  const opus = lines.map((l) => /^a=rtpmap:(\d+) opus\//i.exec(l)?.[1]).filter(Boolean);
  if (!opus.length) problems.push("no opus");
  for (const pt of opus) {
    const fmtp = lines.find((l) => l.startsWith(`a=fmtp:${pt} `)) ?? "";
    if (!/[ ;]cbr=1(;|$)/.test(fmtp) || !/[ ;]usedtx=1(;|$)/.test(fmtp)) problems.push(`opus ${pt}: ${fmtp}`);
  }
  return problems;
}

/** Candidate types of every candidate a page gathered, and of the local candidates in getStats. */
async function candidateTypes(page) {
  return page.evaluate(async () => {
    const p = window.__callProbe;
    const gathered = p.candidates.map((c) => c.split(" ")[7]);
    const stats = [];
    for (const pc of p.connections) {
      (await pc.getStats()).forEach((s) => {
        if (s.type === "local-candidate") stats.push(s.candidateType);
      });
    }
    return { gathered, stats, iceServers: p.iceServers, offers: p.offers };
  });
}

/** Seconds of decoded remote video and audio at `page`. */
async function playing(page) {
  return page.evaluate(() => {
    const video = document.querySelector("[data-call-remote-video]");
    const audio = document.querySelector("[data-call-remote-audio]");
    return { videoWidth: video?.videoWidth ?? 0, videoTime: video?.currentTime ?? 0, audioTime: audio?.currentTime ?? 0 };
  });
}

/** Audio packets `page` has sent to the relay so far, retained when Firefox resets the stats of a removed track. */
async function audioPacketsSent(page) {
  return page.evaluate(async () => {
    let sent = 0;
    for (const pc of window.__callProbe.connections) {
      (await pc.getStats()).forEach((s) => {
        if (s.type === "outbound-rtp" && s.kind === "audio") sent += s.packetsSent;
      });
    }
    const probe = window.__callProbe;
    probe.audioSentMax = Math.max(probe.audioSentMax ?? 0, sent);
    return probe.audioSentMax;
  });
}

/** Replaces the audible fake microphone by a live, silent audio track without muting the call. */
async function silenceOpenMicrophone(page) {
  await page.evaluate(async () => {
    const sender = window.__callProbe.connections.flatMap((pc) => pc.getSenders()).find((s) => s.track?.kind === "audio");
    if (!sender) throw new Error("no sending audio track");
    const context = new AudioContext();
    await context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    gain.gain.value = 0;
    const destination = context.createMediaStreamDestination();
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    const track = destination.stream.getAudioTracks()[0];
    if (!track) throw new Error("no silent audio track");
    await sender.replaceTrack(track);
    window.__dtxSilence = { context, oscillator, track };
  });
}

/** Negotiated SDP, source track and outbound counters for the DTX check. */
async function audioDtxDetails(page) {
  return page.evaluate(async () => {
    return await Promise.all(window.__callProbe.connections.map(async (pc) => {
      const stats = [];
      (await pc.getStats()).forEach((s) => {
        if (s.type === "outbound-rtp" && s.kind === "audio") stats.push({ packetsSent: s.packetsSent, bytesSent: s.bytesSent, framesEncoded: s.framesEncoded, totalSamplesDuration: s.totalSamplesDuration });
      });
      const fmtp = (sdp) => sdp?.split(/\r\n|\n/).filter((l) => l.startsWith("a=fmtp:") && l.includes("usedtx="));
      return {
        local: fmtp(pc.localDescription?.sdp), remote: fmtp(pc.remoteDescription?.sdp), stats,
        tracks: pc.getSenders().filter((s) => s.track?.kind === "audio").map((s) => ({ enabled: s.track.enabled, muted: s.track.muted, readyState: s.track.readyState, label: s.track.label }))
      };
    }));
  });
}

/** Remote camera tiles of `page` that decode: a picture, and its clock moving. */
async function decodingTiles(page) {
  const read = () => page.evaluate(() => [...document.querySelectorAll("[data-call-remote-video]")].map((v) => ({ width: v.videoWidth, time: v.currentTime })));
  const before = await read();
  await page.waitForTimeout(1500);
  const after = await read();
  return after.filter((v, i) => v.width > 0 && v.time > (before[i]?.time ?? Infinity)).length;
}

/** Connection state and RTP counters of a page's peer connections (failure details). */
async function rtpStats(page) {
  return page.evaluate(async () => {
    const out = [];
    for (const pc of window.__callProbe.connections) {
      const rows = [pc.connectionState, pc.iceConnectionState];
      (await pc.getStats()).forEach((s) => {
        if (s.type === "outbound-rtp") rows.push(`out ${s.kind} pkts=${s.packetsSent} frames=${s.framesEncoded ?? "-"}`);
        if (s.type === "inbound-rtp") rows.push(`in ${s.kind} pkts=${s.packetsReceived} frames=${s.framesDecoded ?? "-"}`);
        if (s.type === "transport") rows.push(`dtls=${s.dtlsState}`);
      });
      out.push(rows.join(" "));
    }
    return out;
  });
}

const VIEWPORTS = [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }]
];

/** Screenshots of what `page` shows now, at both sizes and in both themes; the page gets its size back. */
async function shoot(page, name) {
  if (!SCREENS) return;
  mkdirSync(SCREENS, { recursive: true });
  // Springs (sheets) move on animation frames, which a page behind another one does not get.
  await page.bringToFront();
  const size = page.viewportSize();
  for (const [device, viewport] of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForFunction((s) => document.documentElement.dataset.theme === s, scheme);
      // Let the springs settle.
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(SCREENS, `${name}-${device}-${scheme}.png`) });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (size) await page.setViewportSize(size);
}

/** Closes an ended call if it is still shown (it closes itself after a few seconds). */
/** Faces glide to their places: measured once they have arrived. */
const arrived = (page) =>
  page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))).then(() => undefined));

async function closeEnded(page) {
  const close = page.locator("[data-call-close]");
  if (await close.count()) await close.click().catch(() => {});
  await page.locator("[data-call-phase]").waitFor({ state: "detached", timeout: 30000 });
}

/** Alice starts a call from the conversation header and goes through the pre-join screen (video only). */
async function startCall(alice, kind, { notice, dontShowAgain = false, violations = null, screens = "" }) {
  await alice.locator(`[data-call-start="${kind}"]`).click();
  if (notice) {
    await alice.getByRole("dialog").getByText("During a call, the QxChat server sees your IP address.").waitFor({ timeout: 30000 });
    if (violations) await axeOn(alice, "[role=dialog]", "call IP notice", violations);
    if (dontShowAgain) await alice.getByRole("dialog").getByRole("checkbox", { name: "Don't show again on this device" }).check();
    await alice.locator("[data-call-confirm]").click();
  }
  // A voice call to one person starts at once.
  if (kind === "voice") return;
  await alice.locator('[data-call-phase="prejoin"]').waitFor({ timeout: 30000 });
  await alice.locator("[data-call-join]:not([disabled])").waitFor({ timeout: 30000 });
  if (violations) await axeOn(alice, '[data-call-phase="prejoin"]', `pre-join (${kind})`, violations);
  if (screens) await shoot(alice, screens);
  await alice.locator("[data-call-join]").click();
}

/** One call scenario between two pages. */
async function callScenario(label, alice, bob, names, violations) {
  const status = (page) => page.locator("[data-call-status], [data-call-ended]");
  const shots = label === "Chromium";
  // Alice places a video call: the IP notice comes first, then the pre-join screen with her camera.
  await alice.locator('[data-call-start="video"]').click();
  await alice.getByRole("dialog").getByText("During a call, the QxChat server sees your IP address.").waitFor({ timeout: 30000 });
  await axeOn(alice, "[role=dialog]", "call IP notice", violations);
  await alice.locator("[data-call-confirm]").click();
  await alice.locator('[data-call-phase="prejoin"]').waitFor({ timeout: 30000 });
  const preview = await waitFor(() => alice.evaluate(() => document.querySelector('[data-call-phase="prejoin"] video')?.videoWidth || 0), "the camera preview", 30000).catch(() => 0);
  check(`${label}: the pre-join screen shows the camera preview`, preview > 0, `videoWidth ${preview}`);
  check(`${label}: the pre-join screen explains speech timing and mute`, (await alice.locator("[data-call-dtx]").count()) === 1);
  await axeOn(alice, '[data-call-phase="prejoin"]', "pre-join (video)", violations);
  if (shots) await shoot(alice, "prejoin-video");
  await alice.locator("[data-call-join]").click();
  await alice.locator('[data-call-phase="outgoing"]').waitFor({ timeout: 60000 });
  await axeOn(alice, "[data-call-phase]", "outgoing call", violations);
  await bob.locator('[data-call-phase="incoming"]').waitFor({ timeout: 60000 });
  check(`${label}: Bob's device rings with Alice's name`, (await status(bob).innerText()).includes(`${names.alice} is calling with video`));
  check(`${label}: the ringing sheet explains speech timing and mute before Bob answers`, await bob.locator('[data-call-phase="incoming"] [data-call-dtx]').isVisible());
  await axeOn(bob, "[data-call-phase]", "incoming call", violations);
  // Somebody typing must not answer with their next Space or Enter: the focus moves only on F6.
  const answering = () => bob.evaluate(() => document.activeElement?.getAttribute("data-call-accept") === "video");
  const taken = await answering();
  await bob.keyboard.press("F6");
  check(`${label}: the ringing sheet leaves the focus where it is, and F6 goes to its answer button`, !taken && (await answering()));
  if (shots) {
    await shoot(alice, "outgoing-video");
    await shoot(bob, "incoming-video");
  }
  await bob.locator('[data-call-accept="video"]').click();
  await alice.locator('[data-call-phase="active"]').waitFor({ timeout: 90000 });
  await bob.locator('[data-call-phase="active"]').waitFor({ timeout: 90000 });
  await alice.locator("[data-call-verified]").waitFor({ timeout: 30000 });
  await bob.locator("[data-call-verified]").waitFor({ timeout: 30000 });
  check(`${label}: both sides see the call active and the other member verified`, true);

  const media = await waitFor(
    async () => {
      const [a, b] = await Promise.all([playing(alice), playing(bob)]);
      return a.videoWidth > 0 && b.videoWidth > 0 && a.audioTime > 2 && b.audioTime > 2 ? { a, b } : null;
    },
    "remote video and audio playing on both sides",
    60000
  ).catch(async () => ({ a: await playing(alice), b: await playing(bob), failed: true, alice: await rtpStats(alice), bob: await rtpStats(bob) }));
  check(`${label}: remote video and audio decode on both sides`, !media.failed, JSON.stringify(media));
  await axeOn(bob, "[data-call-phase]", "call in progress", violations);
  const timer = await bob.getByRole("timer").innerText();
  check(`${label}: the call timer runs`, /^\d+:\d\d$/.test(timer), timer);
  if (shots) await shoot(bob, "active-video");

  // The self view is a tile of the grid: it never covers the other member.
  const overlap = await alice.evaluate(() => {
    const [a, b] = [...document.querySelectorAll("[data-call-tile]")].map((tile) => tile.getBoundingClientRect());
    return a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : -1;
  });
  check(`${label}: the self view covers no one`, overlap === 0, `overlap ${overlap} px²`);
  const sizes = await alice.evaluate(() => {
    const area = (el) => (el ? el.getBoundingClientRect().width * el.getBoundingClientRect().height : 0);
    return { self: area(document.querySelector("[data-call-self]")), other: area(document.querySelector('[data-call-tile="peer"]')) };
  });
  check(`${label}: the self view is small beside the other member`, sizes.self > 0 && sizes.self * 4 < sizes.other, JSON.stringify(sizes));
  const trust = await alice.locator("[data-call-trust]").getAttribute("data-call-trust").catch(() => null);
  check(`${label}: the header shows the lock and the verification state (checked automatically: nobody compared keys)`, trust === "auto" && (await alice.locator("[data-call-verified]").count()) === 1, String(trust));

  // The fake microphone is an audible tone. Replace it with digital silence while the call stays unmuted.
  await silenceOpenMicrophone(alice);
  await alice.waitForTimeout(1000);
  const sentBefore = await audioPacketsSent(alice);
  await alice.waitForTimeout(2000);
  const sentAfter = await audioPacketsSent(alice);
  check(`${label}: an open microphone suppresses silence (DTX)`, sentAfter - sentBefore < 90, `${sentAfter - sentBefore} packets in 2 s; ${JSON.stringify(await audioDtxDetails(alice))}`);

  // A muted microphone sends no audio; the camera button closes the camera line.
  await alice.locator("[data-call-mute]").click();
  await alice.locator('[data-call-mute][aria-pressed="true"]').waitFor();
  await alice.waitForTimeout(1000);
  const sentMuted = await audioPacketsSent(alice);
  await alice.waitForTimeout(2000);
  const sentLater = await audioPacketsSent(alice);
  check(`${label}: a muted microphone sends no audio packet`, sentMuted > 0 && sentLater === sentMuted, `${sentMuted} then ${sentLater}`);
  await alice.locator("[data-call-camera]").click();
  await alice.locator('[data-call-camera][aria-pressed="true"]').waitFor();
  check(`${label}: mute and camera buttons toggle with their pressed state`, true);
  const muted = await bob.getByRole("img", { name: `${names.alice}'s microphone is off` }).waitFor({ timeout: 30000 }).then(() => true, () => false);
  check(`${label}: Bob sees that Alice muted her microphone`, muted);
  await alice.locator("[data-call-more]").click();
  check(`${label}: there is no raise-hand control`, (await alice.locator("[data-call-hand]").count()) === 0);
  await alice.keyboard.press("Escape");
  if (shots) await shoot(bob, "active-video-peer-muted");

  // Docked beside the conversation, the composer can be used during the call.
  await bob.locator("[data-call-dock]").click();
  await bob.locator(".call-room.is-docked").waitFor();
  const box = bob.locator('textarea[name="message"]');
  await box.fill("typed during the call");
  await box.press("Enter");
  const sent = await alice.locator(".bubble__text", { hasText: "typed during the call" }).waitFor({ timeout: 60000 }).then(() => true, () => false);
  check(`${label}: with the call docked, the conversation stays usable`, sent);
  await axeOn(bob, "[data-call-phase]", "docked call", violations);
  if (shots) await shoot(bob, "active-docked");
  await bob.locator("[data-call-dock]").click();

  const [aliceFrames, bobFrames] = await Promise.all([(await qxpWorker(alice)).evaluate(() => self.__frameProbe()), (await qxpWorker(bob)).evaluate(() => self.__frameProbe())]);
  const set = (list) => new Set(list);
  const aSendIn = set(aliceFrames.send.in);
  const aSendOut = set(aliceFrames.send.out);
  const bRecvIn = bobFrames.recv.in;
  const bRecvOut = bobFrames.recv.out;
  check(
    `${label}: the transforms ran on both sides (frames encrypted and decrypted)`,
    aSendIn.size > 100 && aSendOut.size > 100 && bRecvIn.length > 100 && bRecvOut.length > 100 && bobFrames.send.out.length > 100 && aliceFrames.recv.out.length > 100,
    `alice send ${aSendIn.size}/${aSendOut.size}, bob recv ${bRecvIn.length}/${bRecvOut.length}`
  );
  check(`${label}: Pons forwarded only Alice's ciphertexts, byte for byte`, bRecvIn.every((h) => aSendOut.has(h)), `${bRecvIn.filter((h) => !aSendOut.has(h)).length} of ${bRecvIn.length} unknown`);
  check(`${label}: no plaintext frame reached the relay`, bRecvIn.every((h) => !aSendIn.has(h)) && [...aSendOut].every((h) => !aSendIn.has(h)));
  check(`${label}: what Bob decrypts is what Alice's encoder produced`, bRecvOut.every((h) => aSendIn.has(h)), `${bRecvOut.filter((h) => !aSendIn.has(h)).length} of ${bRecvOut.length} unmatched`);

  for (const [who, page] of [["Alice", alice], ["Bob", bob]]) {
    const c = await candidateTypes(page);
    check(`${label}: ${who} gathered and used relay candidates only`, c.gathered.length > 0 && c.gathered.every((t) => t === "relay") && c.stats.length > 0 && c.stats.every((t) => t === "relay"), JSON.stringify({ gathered: c.gathered, stats: c.stats }));
    check(`${label}: ${who}'s only ICE server is our TURN server`, c.iceServers.length > 0 && c.iceServers.every((u) => u === `turn:127.0.0.1:${TURN_PORT}?transport=udp`), c.iceServers.join(" "));
    check(`${label}: ${who}'s offer to the relay follows the SDP policy (CBR Opus, DTX, no audio level, relay only)`, c.offers.length === 1 && policyProblems(c.offers[0]).length === 0, policyProblems(c.offers[0] ?? "").join("; "));
  }

  await alice.locator("[data-call-hangup]").click();
  await alice.locator('[data-call-phase="ended"]').waitFor({ timeout: 30000 });
  await bob.locator('[data-call-phase="ended"]').waitFor({ timeout: 60000 });
  check(`${label}: Alice hangs up; Bob is told`, (await status(bob).innerText()).includes(`${names.alice} hung up`), await status(bob).innerText());
  await axeOn(bob, "[data-call-phase]", "call ended", violations);
  if (shots) await shoot(bob, "ended");
  for (const page of [alice, bob]) await closeEnded(page);
}

/** A voice call: no video tile, the avatars instead, then hang up. */
async function voiceScenario(alice, bob, names, violations) {
  await startCall(alice, "voice", { notice: false, violations, screens: "prejoin-voice" });
  await alice.locator('[data-call-phase="outgoing"]').waitFor({ timeout: 60000 });
  await shoot(alice, "outgoing-voice");
  await bob.locator('[data-call-phase="incoming"]').waitFor({ timeout: 60000 });
  await shoot(bob, "incoming-voice");
  await bob.locator('[data-call-accept="voice"]').click();
  await bob.locator('[data-call-phase="active"]').waitFor({ timeout: 90000 });
  await bob.locator("[data-call-verified]").waitFor({ timeout: 30000 });
  const tiles = await bob.evaluate(() => ({ video: [...document.querySelectorAll(".call-tile__media")].filter((v) => v.checkVisibility()).length, avatars: document.querySelectorAll(".call-tile__avatar").length }));
  check("voice call: avatars instead of video tiles", tiles.avatars === 2 && tiles.video === 0, JSON.stringify(tiles));
  const heard = await waitFor(async () => (await playing(bob)).audioTime > 2, "voice audio playing", 60000).then(() => true, () => false);
  check("voice call: the other member's audio plays", heard);
  await axeOn(bob, "[data-call-phase]", "voice call", violations);
  await shoot(bob, "active-voice");
  await alice.locator("[data-call-hangup]").click();
  await bob.locator('[data-call-phase="ended"]').waitFor({ timeout: 60000 });
  check(`voice call: Alice hangs up; Bob is told`, (await bob.locator("[data-call-ended]").innerText()).includes(`${names.alice} hung up`));
  for (const page of [alice, bob]) await closeEnded(page);
}

/**
 * The self view: hidden, it stays hidden after the page is reloaded;
 * shown again, it moves to another corner with the arrow keys and stays there.
 */
async function selfViewScenario(alice, bob, names) {
  const reopen = async () => {
    await alice.reload();
    await probeWorker(alice);
    await alice.getByRole("option", { name: new RegExp(names.bob) }).first().click({ timeout: 120000 });
    await alice.locator('[data-call-start="voice"]').waitFor({ timeout: 120000 });
  };
  await answeredCall(alice, bob);
  await alice.locator("[data-call-self]").waitFor({ timeout: 30000 });
  await alice.locator("[data-call-more]").click();
  await alice.locator("[data-call-self-toggle]").click();
  await alice.locator("[data-call-self]").waitFor({ state: "detached", timeout: 30000 });
  await shoot(alice, "self-view-hidden");
  await alice.locator("[data-call-hangup]").click();
  for (const page of [alice, bob]) await closeEnded(page);
  await reopen();
  await answeredCall(alice, bob);
  await alice.waitForTimeout(1500);
  check("self view: hidden, it is still hidden after a reload", (await alice.locator("[data-call-self]").count()) === 0 && (await alice.locator('[data-call-tile="self"]').count()) === 0);
  await alice.locator("[data-call-more]").click();
  check("self view: the menu offers to show it again", (await alice.locator("[data-call-self-toggle]").innerText()).includes("Show your view"));
  await alice.locator("[data-call-self-toggle]").click();
  await alice.locator("[data-call-self]").waitFor({ timeout: 30000 });
  await alice.locator("[data-call-self]").focus();
  await alice.keyboard.press("ArrowUp");
  await alice.keyboard.press("ArrowLeft");
  await alice.locator('[data-self-corner="topStart"]').waitFor({ timeout: 30000 });
  await arrived(alice);
  const placed = await alice.evaluate(() => {
    const self = document.querySelector("[data-call-self]").getBoundingClientRect();
    const other = document.querySelector('[data-call-tile="peer"]').getBoundingClientRect();
    // The other face is a round in the middle: the corner is the field's.
    const field = document.querySelector(".call-room__field").getBoundingClientRect();
    return { before: self.right <= other.left + 1, top: self.top - field.top >= 0 && self.top - field.top <= 24 && self.left - field.left <= 24 };
  });
  check("self view: the arrow keys move it to the top start corner, beside the other member", placed.before && placed.top, JSON.stringify(placed));
  await shoot(alice, "self-view-moved");
  await alice.locator("[data-call-hangup]").click();
  for (const page of [alice, bob]) await closeEnded(page);
  await reopen();
  await answeredCall(alice, bob);
  const kept = await alice.locator('[data-self-corner="topStart"]').waitFor({ timeout: 30000 }).then(() => true, () => false);
  check("self view: its corner is the same after a reload", kept);
  // Back to the default for the scenarios that follow.
  await alice.locator("[data-call-self]").focus();
  await alice.keyboard.press("ArrowDown");
  await alice.keyboard.press("ArrowRight");
  await alice.locator('[data-self-corner="bottomEnd"]').waitFor({ timeout: 30000 });
  await alice.locator("[data-call-hangup]").click();
  for (const page of [alice, bob]) await closeEnded(page);
}

/** The sheet whose title is `title`. */
function sheet(page, title) {
  return page.getByRole("dialog", { name: title });
}

/** Alice makes the group "Call team"; the others join by its link, one at a time. */
async function makeGroup(alice, joiners) {
  await alice.getByRole("button", { name: "New chat" }).click();
  await alice.getByRole("menuitem", { name: "New group" }).click();
  await alice.locator("[data-group-create]").waitFor();
  await alice.getByLabel("Group name").fill("Call team");
  await alice.locator("[data-group-create-submit]").click();
  await alice.locator("[data-group-header]", { hasText: "Call team" }).waitFor({ timeout: 60000 });
  await alice.locator("[data-group-header]").getByRole("button", { name: "Info" }).click();
  await alice.locator("[data-open-invite]").click();
  await alice.locator("[data-group-invite]").getByRole("button", { name: "5", exact: true }).click();
  await alice.locator("[data-group-invite-create]").click();
  await alice.locator("[data-group-invite-link]").waitFor({ timeout: 60000 });
  const link = (await alice.locator("[data-group-invite-link]").inputValue()).trim();
  for (const [page, name] of joiners) {
    await page.goto(link);
    await sheet(page, "Join a group").waitFor({ timeout: 60000 });
    await page.getByLabel("Your name in this group").fill(name);
    await page.locator("[data-group-join-submit]").click();
    await page.locator("[data-group-join-sent]").waitFor({ timeout: 120000 });
    await sheet(page, "Join a group").getByRole("button", { name: "Close" }).click();
    await alice.locator("[data-subject=requests]").click({ timeout: 120000 });
    const request = alice.locator("[data-join-request]", { hasText: name });
    await request.waitFor({ timeout: 120000 });
    await request.getByRole("button", { name: `Accept ${name}` }).click();
    await request.waitFor({ state: "detached", timeout: 60000 });
    await page.getByRole("option", { name: /Call team/ }).click({ timeout: 180000 });
    await page.locator("[data-group-header]").waitFor({ timeout: 60000 });
  }
  if (await alice.locator("[data-group-info]").isVisible()) await alice.locator("[data-group-info]").locator("[data-group-page-close]").click();
  await alice.locator("[data-group-header]", { hasText: `${joiners.length + 1} members` }).waitFor({ timeout: 120000 });
  for (const [page] of joiners) await page.locator("[data-group-header]", { hasText: `${joiners.length + 1} members` }).waitFor({ timeout: 120000 });
}

/**
 * A group call of three members: video of everyone decodes
 * everywhere, the speaker view, a shared screen seen by the others.
 */
async function groupScenario(alice, bob, carol, violations) {
  const pages = [alice, bob, carol];
  await makeGroup(alice, [[bob, "Bob"], [carol, "Carol"]]);
  check("group call: a group of three members", true);

  // Alice rings the group with video; the two others answer.
  await alice.locator('[data-group-header] [data-call-start="video"]').click();
  await alice.locator('[data-call-phase="prejoin"]').waitFor({ timeout: 30000 });
  await alice.locator("[data-call-join]:not([disabled])").waitFor({ timeout: 30000 });
  await alice.locator("[data-call-join]").click();
  for (const page of [bob, carol]) await page.locator('[data-call-phase="incoming"]').waitFor({ timeout: 90000 });
  const ring = await bob.locator("[data-call-status]").innerText();
  check("group call: the others ring with the group's name", ring.includes("Call team"), ring);
  for (const page of [bob, carol]) await page.locator('[data-call-accept="video"]').click();
  for (const page of pages) await page.locator('[data-call-phase="active"][data-call-group]').waitFor({ timeout: 120000 });
  const decoded = await waitFor(
    async () => {
      const counts = await Promise.all(pages.map(decodingTiles));
      return counts.every((n) => n === 2) ? counts : null;
    },
    "every member decoding the video of the two others",
    90000
  ).catch(async () => null);
  check("group call: each of the three members decodes the video of the two others", decoded !== null, decoded ? "" : JSON.stringify({ tiles: await Promise.all(pages.map(decodingTiles)), alice: await rtpStats(alice), bob: await rtpStats(bob), carol: await rtpStats(carol) }));
  const offerBytes = await alice.evaluate(() => new TextEncoder().encode(window.__callProbe.offers.at(-1) ?? "").length);
  check("group call: the offer with every slot fits the relay's 12 000 bytes", offerBytes > 0 && offerBytes <= 12000, `${offerBytes} bytes`);
  const heard = await waitFor(async () => (await alice.evaluate(() => [...document.querySelectorAll("[data-call-remote-audio]")].filter((a) => a.currentTime > 2).length)) === 2, "both others' audio playing", 60000).then(() => true, () => false);
  check("group call: the audio of the two others plays", heard);
  const tiles = await alice.evaluate(() => [...document.querySelectorAll("[data-call-tile] .call-tile__name")].map((n) => n.textContent.trim()));
  check("group call: tiles carry the members' names and Alice's own", tiles.length === 3 && ["Bob", "Carol", "You"].every((n) => tiles.some((label) => label.includes(n))), tiles.join(" | "));
  for (const page of pages) await page.locator("[data-call-verified]").waitFor({ timeout: 60000 });
  const trust = await alice.locator("[data-call-trust]").getAttribute("data-call-trust");
  check("group call: the header shows the lock and members checked automatically", trust === "auto", String(trust));
  const overlap = await alice.evaluate(() => {
    const boxes = [...document.querySelectorAll("[data-call-tile]")].map((tile) => tile.getBoundingClientRect());
    return boxes.some((a, i) => boxes.slice(i + 1).some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1));
  });
  check("group call: the gallery's tiles do not overlap", !overlap);
  await axeOn(alice, "[data-call-phase]", "group call, gallery", violations);
  await shoot(alice, "group-gallery");

  // Carol mutes: the others see it on her tile.
  await carol.locator("[data-call-mute]").click();
  const muted = await alice.getByRole("img", { name: "Carol's microphone is off" }).first().waitFor({ timeout: 30000 }).then(() => true, () => false);
  check("group call: a member's mute shows on its tile", muted);

  // The large place: Alice keeps the one who does not have it there.
  const small = await alice.locator('.call-room__grid [data-call-tile]:not(.is-large)').getAttribute("data-call-tile");
  await alice.locator("[data-call-people-open]").click();
  await alice.locator(`[data-call-pin="${small}"]`).click();
  await alice.keyboard.press("Escape");
  const kept = await alice.locator(`.call-room__grid .is-large[data-call-tile="${small}"]`).waitFor({ timeout: 10000 }).then(() => true, () => false);
  await arrived(alice);
  const large = await alice.evaluate(() => {
    const [main, ...rest] = [...document.querySelectorAll(".call-room__grid [data-call-tile]")].sort((a, b) => b.classList.contains("is-large") - a.classList.contains("is-large")).map((t) => t.querySelector(".call-tile__face").getBoundingClientRect().width);
    return { others: rest.length, larger: rest.every((width) => width < main) };
  });
  check("group call: the member kept in the large place is larger than the other", kept && large.others === 1 && large.larger, JSON.stringify(large));
  await axeOn(alice, "[data-call-phase]", "group call, large place", violations);
  await shoot(alice, "group-speaker");

  // Bob shares his screen at 720p30 for motion (sheet, picker, his own preview, Start): the others see it large.
  await screenHelpers(harness).pick(bob, { preset: "720p30", hint: "motion" });
  await axeOn(bob, "[role=dialog]", "screen share preview", violations);
  await shoot(bob, "share-choices");
  await bob.locator("[data-call-share-start]").click();
  const sharing = await bob.locator("[data-call-sharing]").waitFor({ timeout: 30000 }).then(() => true, () => false);
  check("screen share: the sharer is told the screen is shared", sharing, await bob.locator("[data-call-notice]").innerText().catch(() => ""));
  const asked = await bob.evaluate(() => window.__callProbe.displays);
  check("screen share: the browser was asked for the chosen preset", asked.length === 1 && asked[0]?.video?.frameRate?.max === 30 && asked[0]?.video?.height?.max === 720, JSON.stringify(asked));
  const seen = await Promise.all([alice, carol].map((page) => waitFor(() => page.evaluate(() => document.querySelector('[data-call-layout="share"] .call-room__main [data-call-screen]')?.videoWidth || 0), "the shared screen decoding", 60000).catch(() => 0)));
  check("screen share: the two others see the screen, large and decoding", seen.every((w) => w > 0), seen.join(" "));
  const cameras = await alice.evaluate(() => document.querySelectorAll("[data-call-tile]").length);
  check("screen share: the members stay in the strip beside the screen", cameras === 3, String(cameras));
  const frames = await (await qxpWorker(bob)).evaluate(() => self.__frameProbe());
  const aliceFrames = await (await qxpWorker(alice)).evaluate(() => self.__frameProbe());
  const sent = new Set(frames.send.out);
  const plain = new Set(frames.send.in);
  const fromBob = aliceFrames.recv.in.filter((h) => sent.has(h)).length;
  check("screen share: what reaches the others is ciphertext of the sender's transform, never a clear frame", fromBob > 0 && aliceFrames.recv.in.every((h) => !plain.has(h)), `${fromBob} frames`);
  await axeOn(alice, "[data-call-phase]", "group call, shared screen", violations);
  await shoot(alice, "group-share-viewer");
  await shoot(bob, "group-share-presenter");

  // The browser's own "Stop sharing" ends the track: the share stops everywhere.
  await bob.evaluate(() => window.__callProbe.displayStreams.forEach((stream) => stream.getVideoTracks().forEach((t) => { t.stop(); t.dispatchEvent(new Event("ended")); })));
  const stopped = await bob.locator("[data-call-sharing]").waitFor({ state: "detached", timeout: 30000 }).then(() => true, () => false);
  const back = await alice.locator('[data-call-layout="gallery"]').waitFor({ timeout: 60000 }).then(() => true, () => false);
  check("screen share: stopped from the browser's bar, it stops for the sharer and the others", stopped && back, `${stopped} ${back}`);

  // Carol leaves: the two others go on.
  await carol.locator("[data-call-hangup]").click();
  await closeEnded(carol);
  const left = await waitFor(async () => (await alice.locator("[data-call-tile]").count()) === 2, "Carol's tile leaving", 60000).then(() => true, () => false);
  check("group call: a member leaves; its tile goes and the call goes on", left && (await alice.locator('[data-call-phase="active"]').count()) === 1);
  for (const page of [alice, bob]) {
    await page.locator("[data-call-hangup]").click();
    await closeEnded(page);
  }
}

/** A voice call Alice places and Bob answers; both on the stage. */
async function answeredCall(alice, bob) {
  await startCall(alice, "voice", { notice: false });
  await bob.locator('[data-call-phase="incoming"]').waitFor({ timeout: 60000 });
  await bob.locator('[data-call-accept="voice"]').click();
  for (const page of [alice, bob]) await page.locator('[data-call-phase="active"]').waitFor({ timeout: 90000 });
}

/** Whether the call bar or stage left `page` within `ms`. */
function callGone(page, ms) {
  return page.locator("[data-call-phase]").waitFor({ state: "detached", timeout: ms }).then(() => true, () => false);
}

/**
 * The docked call bar: a hang-up, ours or
 * the other side's, or a lost media path ends the call there too, and the
 * bar goes at once, whatever screen is open.
 */
async function dockedScenario(alice, bob, names) {
  // The other side hangs up while Bob is docked in the settings.
  await answeredCall(alice, bob);
  await bob.locator("[data-call-dock]").click();
  await bob.locator(".call-room.is-docked").waitFor();
  await bob.getByRole("button", { name: "Settings" }).first().click();
  await alice.locator("[data-call-hangup]").click();
  check("docked: the other side hangs up; the bar leaves within 15 s", await callGone(bob, 15000));
  await closeEnded(alice);
  await bob.getByRole("button", { name: /^Chats/ }).first().click();
  await bob.getByRole("option", { name: new RegExp(names.alice) }).first().click();

  // Bob hangs up from his own docked bar.
  await answeredCall(alice, bob);
  await bob.locator("[data-call-dock]").click();
  await bob.locator(".call-room.is-docked [data-call-hangup]").click();
  if (SCREENS) {
    await bob.waitForTimeout(1500);
    mkdirSync(SCREENS, { recursive: true });
    await bob.screenshot({ path: join(SCREENS, "docked-1500ms-after-hangup.png") });
  }
  const ownGone = await callGone(bob, 5000);
  check("docked: our hang-up from the bar removes it within 5 s", ownGone,
    ownGone ? "" : JSON.stringify(await bob.locator("[data-call-phase]").evaluateAll((els) => els.map((e) => ({ phase: e.getAttribute("data-call-phase"), docked: e.classList.contains("is-docked"), text: (e.textContent ?? "").trim().slice(0, 120) })))));
  await alice.locator('[data-call-phase="ended"]').waitFor({ timeout: 60000 });
  check("docked: the other side is told we hung up", (await alice.locator("[data-call-ended]").innerText()).includes(`${names.bob} hung up`), await alice.locator("[data-call-ended]").innerText());
  await closeEnded(alice);

  // The media path is lost (the TURN server freezes): both sides end the call, docked bar included.
  await answeredCall(alice, bob);
  await bob.locator("[data-call-dock]").click();
  spawnSync(PODMAN, ["pause", coturn], { stdio: "ignore" });
  const [bobGone, aliceEnded] = await Promise.all([callGone(bob, 90000), alice.locator('[data-call-phase="ended"]').waitFor({ timeout: 90000 }).then(() => true, () => callGone(alice, 1))]);
  check("network loss: the docked side's call ends and its bar leaves within 90 s", bobGone);
  check("network loss: the other side's call ends within 90 s", aliceEnded);
  if (await alice.locator("[data-call-phase]").count()) await closeEnded(alice);
  spawnSync(PODMAN, ["unpause", coturn], { stdio: "ignore" });
}

/** Kinds of the rows of the Calls destination, top to bottom. */
async function callRows(page) {
  return page.locator("[data-call-entry]").evaluateAll((els) => els.map((e) => e.getAttribute("data-call-entry")));
}

async function openCalls(page) {
  await page.getByRole("button", { name: /^Calls/ }).first().click();
  await page.locator("[data-call-history]").waitFor({ timeout: 30000 });
}

async function backToChat(page, name) {
  await page.getByRole("button", { name: /^Chats/ }).first().click();
  await page.getByRole("option", { name: new RegExp(name) }).first().click();
}

/**
 * The Calls destination after the answered, declined, missed and cancelled
 * calls: each side lists its own calls, newest first, the missed ones
 * marked; a call back starts at once; one entry deleted, then
 * the whole history cleared after the question.
 */
async function callHistoryScenario(alice, bob, names) {
  await openCalls(alice);
  await openCalls(bob);
  await bob.locator('[data-call-entry="missed"]').first().waitFor({ timeout: 30000 });
  const bobRows = await callRows(bob);
  check("call history: the callee lists missed and answered calls", bobRows.includes("missed") && bobRows.includes("incoming"), bobRows.join(","));
  check("call history: the missed call is the newest row", bobRows[0] === "missed", bobRows.join(","));
  const aliceRows = await callRows(alice);
  check("call history: every call of the caller is outgoing", aliceRows.length >= 3 && aliceRows.every((k) => k === "outgoing"), aliceRows.join(","));
  check("call history: says it stays on the device", (await bob.locator("[data-call-history]").textContent()).includes("never sent to the server"));
  if (SCREENS) await bob.screenshot({ path: join(SCREENS, "callhist-list-e2e-web.png") });

  // Call back from the person's page: the call starts, then cancelled.
  await alice.locator("[data-call-open]").first().click();
  await alice.locator("[data-caller-voice]").click();
  await alice.locator('[data-call-phase="outgoing"]').waitFor({ timeout: 30000 });
  await alice.locator("[data-call-hangup]").click();
  await alice.locator('[data-call-phase="ended"]').waitFor({ timeout: 60000 });
  await closeEnded(alice);
  check("call history: a call back placed a call", true);
  await bob.locator('[data-call-phase="incoming"], [data-call-phase="ended"]').first().waitFor({ timeout: 60000 }).catch(() => {});
  await bob.locator('[data-call-phase="incoming"]').waitFor({ state: "detached", timeout: 60000 });
  if (await bob.locator('[data-call-phase="ended"]').count()) await closeEnded(bob);
  // "Back to the chat" left the page of calls.
  await openCalls(alice);
  await openCalls(bob);

  // Every call Alice placed rang Bob: his history lists as many entries once the last ring
  // (the call back) has ended there, which can come after its ended screen.
  const aliceCount = aliceRows.length + 1;
  await alice.waitForFunction((n) => document.querySelectorAll("[data-call-entry]").length === n, aliceCount, { timeout: 30000 }).catch(() => {});
  await bob.waitForFunction((n) => document.querySelectorAll("[data-call-entry]").length === n, aliceCount, { timeout: 60000 }).catch(() => {});
  check("call history: the callee lists every call the caller placed", (await callRows(bob)).length === aliceCount, `${(await callRows(bob)).length} / ${aliceCount}`);

  // Delete one entry from the person's page, then clear everything.
  const before = (await callRows(bob)).length;
  await bob.locator("[data-call-open]").first().click();
  await bob.locator("[data-call-with] button").first().click();
  await bob.locator("[data-call-delete]").click();
  await bob.waitForFunction((n) => document.querySelectorAll("[data-call-entry]").length === n - 1, before, { timeout: 15000 }).catch(() => {});
  check("call history: one entry deleted", (await callRows(bob)).length === before - 1, `${before} -> ${(await callRows(bob)).length}`);
  await bob.locator("[data-call-history-clear]").click();
  await bob.locator("[data-call-history-clear-yes]").click();
  await bob.locator("[data-call-entry]").first().waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
  check("call history: cleared after the question", (await callRows(bob)).length === 0);
  check("call history: the caller keeps its own", (await callRows(alice)).length >= aliceRows.length);

  await backToChat(alice, names.bob);
  await backToChat(bob, names.alice);
}

/** What e2e-screen.mjs uses of this harness. */
const harness = { check, waitFor, qxpWorker, rtpStats, shoot, closeEnded, startCall, makeGroup };

try {
  const clientConfig = await startLocal();
  const allowedHosts = hostsOf([APP_URL, clientConfig.guichetUrl, clientConfig.posteRpcUrl, clientConfig.posteFeedUrl, clientConfig.vitrineUrl]);
  // QXP_E2E_SOURCE=tab shares a real tab of 12 px text (full Chromium in its new headless mode: the headless shell cannot capture a tab).
  const TAB = process.env.QXP_E2E_SOURCE === "tab";
  const launchChrome = () =>
    chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      ...(TAB ? { channel: "chromium" } : {}),
      args: TAB
        ? ["--use-fake-device-for-media-stream=fps=60", `--auto-select-tab-capture-source-by-title=${TEXT_TITLE}`]
        : // Chromium's fake devices run at 20 frames a second unless told: the screen checks need 60.
          [ONLY === "screen" ? "--use-fake-device-for-media-stream=fps=60" : "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--auto-select-desktop-capture-source=Entire screen", "--auto-accept-this-tab-capture"]
    });
  const chromeRun = await launchTracked(launchChrome);
  const chrome = chromeRun.browser;
  browsers.push(chrome);
  const problems = [];
  const foreign = [];
  const violations = [];
  const suffix = randomBytes(3).toString("hex");
  const names = { alice: "Alice", bob: "Bob" };
  if (ONLY === "screen") {
    // The viewer in a browser of its own when measuring, so each CPU figure is one side's.
    const viewerRun = METRICS ? await launchTracked(launchChrome) : chromeRun;
    if (METRICS) browsers.push(viewerRun.browser);
    const alice = await openProfile(chrome, "alice", problems, allowedHosts, foreign);
    const bob = await openProfile(viewerRun.browser, "bob", problems, allowedHosts, foreign);
    await register(alice, `alice${suffix}`, "alice call password 1", names.alice);
    await register(bob, `bob${suffix}`, "bob call password 1", names.bob);
    await connectContacts(alice, bob, names.bob, names.alice);
    if (METRICS) {
      const environment = { chromium: chrome.version(), cpu: readFileSync("/proc/cpuinfo", "utf8").match(/model name\s*:\s*(.*)/)?.[1], cores: (await import("node:os")).cpus().length, port: PORT, turnPort: TURN_PORT, profile: process.env.QXP_E2E_PROFILE || "loopback" };
      let textTab = null;
      if (TAB) {
        textTab = await alice.context().newPage();
        await textTab.setViewportSize({ width: 1920, height: 1080 });
        await textTab.goto(`${APP_URL}e2e-text`);
        await alice.bringToFront();
      }
      environment.source = TAB ? "tab: 12 px text page, 1920x1080, animated bar" : "Chromium fake screen (moving pattern)";
      await screenMetrics(harness, { alice, bob, alicePid: chromeRun.pid, bobPid: viewerRun.pid, out: METRICS, environment, textTab, shots: SCREENS });
    } else {
      const carol = await openProfile(chrome, "carol", problems, allowedHosts, foreign);
      await register(carol, `carol${suffix}`, "carol call password 1", "Carol");
      await screenSuite(harness, { alice, bob, carol });
      if (WITH_FIREFOX) {
        const fx = await firefox.launch({ firefoxUserPrefs: { "media.navigator.streams.fake": true, "media.navigator.permission.disabled": true, "media.peerconnection.ice.loopback": true } });
        browsers.push(fx);
        const dana = await openProfile(fx, "firefox-dana", problems, allowedHosts, foreign);
        check("Firefox has RTCRtpScriptTransform", await dana.evaluate(() => typeof RTCRtpScriptTransform === "function" && "transform" in RTCRtpSender.prototype));
        const erin = await openProfile(chrome, "erin", problems, allowedHosts, foreign);
        await register(dana, `fxdana${suffix}`, "firefox call password 1", "Dana");
        await register(erin, `erin${suffix}`, "erin call password 1", "Erin");
        await connectContacts(dana, erin, "Erin", "Dana");
        // Headless Firefox has no screen to give (getDisplayMedia: NotFoundError, fake streams or not): it watches a Chromium sharer.
        await screenSuite({ ...harness, check: (n, ok, d) => check(`Firefox viewer: ${n}`, ok, d) }, { alice: erin, bob: dana, carol: null });
      }
    }
  } else {
  const alice = await openProfile(chrome, "alice", problems, allowedHosts, foreign);
  const bob = await openProfile(chrome, "bob", problems, allowedHosts, foreign);
  diagPages.push(["alice", alice], ["bob", bob]);
  await register(alice, `alice${suffix}`, "alice call password 1", names.alice);
  await register(bob, `bob${suffix}`, "bob call password 1", names.bob);
  await connectContacts(alice, bob, names.bob, names.alice);
  check("contacts established, one message each way", true);

  await callScenario("Chromium", alice, bob, names, violations);

  // Bob declines; then nobody answers and both sides record it.
  await startCall(alice, "voice", { notice: true });
  await bob.locator('[data-call-phase="incoming"]').waitFor({ timeout: 60000 });
  await bob.getByRole("button", { name: "Decline" }).click();
  await alice.locator('[data-call-phase="ended"]').waitFor({ timeout: 60000 });
  check("a declined call tells the caller", (await alice.locator("[data-call-ended]").innerText()).includes("Bob declined the call"), await alice.locator("[data-call-ended]").innerText());
  await closeEnded(alice);
  // The declined ring must be gone on Bob's side, or the next wait would see it.
  await bob.locator('[data-call-phase="incoming"]').waitFor({ state: "detached", timeout: 60000 });
  if (await bob.locator('[data-call-phase="ended"]').count()) await closeEnded(bob);

  await startCall(alice, "voice", { notice: true, dontShowAgain: true });
  await bob.locator('[data-call-phase="incoming"]').waitFor({ timeout: 60000 });
  await alice.locator('[data-call-phase="ended"]').waitFor({ timeout: 120000 });
  check("an unanswered call ends for the caller after the ring time", (await alice.locator("[data-call-ended]").innerText()).includes("Bob did not answer"), await alice.locator("[data-call-ended]").innerText());
  await bob.locator("[data-call-missed]").first().waitFor({ timeout: 60000 });
  check("the callee sees the missed call in the conversation", /Missed voice call at/.test(await bob.locator("[data-call-missed]").first().innerText()));
  await alice.locator('[data-call-start="voice"]').click();
  check("the IP notice is not shown again once dismissed on this device", await alice.locator('[data-call-phase="outgoing"]').waitFor({ timeout: 30000 }).then(() => true, () => false));
  await alice.locator("[data-call-hangup]").click();
  await alice.locator('[data-call-phase="ended"]').waitFor({ timeout: 60000 });
  await closeEnded(alice);
  await bob.locator('[data-call-phase="incoming"], [data-call-phase="ended"]').first().waitFor({ timeout: 60000 }).catch(() => {});
  if (await bob.locator('[data-call-phase="ended"]').count()) await closeEnded(bob);
  // The cancelled ring must be gone on Bob's side before the next call rings.
  await bob.locator('[data-call-phase="incoming"]').waitFor({ state: "detached", timeout: 60000 });
  if (await bob.locator('[data-call-phase="ended"]').count()) await closeEnded(bob);

  await callHistoryScenario(alice, bob, names);
  await dockedScenario(alice, bob, names);
  await voiceScenario(alice, bob, names, violations);
  await selfViewScenario(alice, bob, names);

  const carol = await openProfile(chrome, "carol", problems, allowedHosts, foreign);
  await register(carol, `carol${suffix}`, "carol call password 1", "Carol");
  await groupScenario(alice, bob, carol, violations);

  if (WITH_FIREFOX) {
    const fx = await firefox.launch({
      firefoxUserPrefs: {
        "media.navigator.streams.fake": true,
        "media.navigator.permission.disabled": true,
        // The relay candidate of a loopback TURN server is a loopback address.
        "media.peerconnection.ice.loopback": true
      }
    });
    browsers.push(fx);
    const fxAlice = await openProfile(fx, "firefox-alice", problems, allowedHosts, foreign);
    const support = await fxAlice.evaluate(() => typeof RTCRtpScriptTransform === "function" && "transform" in RTCRtpSender.prototype);
    check("Firefox has RTCRtpScriptTransform", support);
    const erin = await openProfile(chrome, "erin", problems, allowedHosts, foreign);
    await register(fxAlice, `fxalice${suffix}`, "firefox call password 1", "Dana");
    await register(erin, `erin${suffix}`, "erin call password 1", "Erin");
    await connectContacts(fxAlice, erin, "Erin", "Dana");
    await callScenario("Firefox to Chromium", fxAlice, erin, { alice: "Dana", bob: "Erin" }, violations);
  }
  }

  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  check("axe: no serious or critical WCAG 2.2 A/AA issue on the call screens", blocking.length === 0, blocking.map((v) => `${v.impact} ${v.id} @ ${v.screen}: ${v.nodes.slice(0, 3).join(" | ")}`).join("; "));
  check("no page asked any host but the server under test", foreign.length === 0, describeForeign(foreign));
  check("no page error or console error", problems.length === 0, problems.slice(0, 5).join(" | "));
} catch (error) {
  check("scenario ran to the end", false, error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  if (checks.some((c) => !c.ok)) {
    for (const [name, page] of diagPages) {
      const at = Date.now();
      const diag = await Promise.race([page.evaluate(() => window.__qxp2Diagnostics?.()).catch((e) => String(e)), new Promise((r) => setTimeout(() => r("no answer in 10 s"), 10000))]);
      console.log(`diagnostics ${name} (${Date.now() - at} ms): ${JSON.stringify(diag)}`);
    }
  }
  await cleanup();
}
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
