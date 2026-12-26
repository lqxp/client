#!/usr/bin/env node
// End-to-end check of the signed web release against the real web server.
//
//   QXP_WEB_BIN=/path/to/qxp-web bun run test:e2e-web
//
// 1. Generates a throwaway minisign key (`minisign` or `rsign` CLI, see
//    QXP_MINISIGN_BIN) and builds + signs a release with scripts/release.mjs
//    (or reuses QXP_E2E_ARCHIVE + QXP_E2E_PUBLIC_KEY).
// 2. `qxp-web web install` into a temporary QXP_ROOT, then
//    `qxp-web serve` on a free port (no database: qxp-web has none).
// 3. curl: headers, 404s, runtime-config.json, transparency document.
// 4. Headless Chromium (Playwright, browsers from PLAYWRIGHT_BROWSERS_PATH):
//    the app mounts under the strict CSP with no enforced CSP violation and
//    no CSP console error, loads runtime-config.json (never
//    runtime-config.js) and validates it (unusable document → defaults and
//    an error notice; hostile fields dropped).
//
// Exit code 0 only when every check passes. Report-only Trusted Types
// violations are listed (expected while Trusted Types are being adopted).

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const serverBin = process.env.QXP_WEB_BIN;
if (!serverBin || !existsSync(serverBin)) {
  console.error("e2e-web: set QXP_WEB_BIN to the qxp binary (cargo build -p qxp-planes --bin qxp in the lqxp repo)");
  process.exit(2);
}

const failures = [];
const notes = [];
function check(condition, message) {
  if (condition) console.log(`  ok   ${message}`);
  else {
    console.log(`  FAIL ${message}`);
    failures.push(message);
  }
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed (${result.status}):\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout;
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

function signerBin() {
  const candidates = process.env.QXP_MINISIGN_BIN ? [process.env.QXP_MINISIGN_BIN] : ["minisign", "rsign"];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ["--help"], { encoding: "utf8" });
    if (!probe.error) return { bin: candidate, rsign: /Usage:\s*rsign\b/.test(`${probe.stdout}${probe.stderr}`) };
  }
  throw new Error("no minisign-compatible CLI found (install minisign or rsign2, or set QXP_MINISIGN_BIN)");
}

function curl(args) {
  return run("curl", ["-sS", "--max-time", "20", ...args]);
}

function curlHead(url, extra = []) {
  const raw = curl(["-o", "/dev/null", "-D", "-", ...extra, url]);
  const [status, ...lines] = raw.trim().split(/\r?\n/);
  const headers = {};
  for (const line of lines) {
    const index = line.indexOf(":");
    if (index <= 0) continue;
    const name = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    headers[name] = headers[name] ? `${headers[name]}, ${value}` : value;
  }
  return { status: Number(status.split(" ")[1]), headers };
}

async function waitFor(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`server did not answer ${url}`);
}

async function main() {
  const work = mkdtempSync(join(tmpdir(), "qxchat-e2e-"));
  const root = join(work, "root");
  mkdirSync(join(root, "files"), { recursive: true });
  let server;
  try {
    // 1. Release.
    let archive = process.env.QXP_E2E_ARCHIVE;
    let publicKeyLine = process.env.QXP_E2E_PUBLIC_KEY;
    if (!archive) {
      const signer = signerBin();
      const keyDir = join(work, "keys");
      mkdirSync(keyDir);
      if (signer.rsign) {
        run(signer.bin, ["generate", "-W", "-f", "-p", join(keyDir, "e2e.pub"), "-s", join(keyDir, "e2e.key")]);
      } else {
        run(signer.bin, ["-G", "-W", "-f", "-p", join(keyDir, "e2e.pub"), "-s", join(keyDir, "e2e.key")]);
      }
      const out = run(
        process.execPath,
        [join(projectRoot, "scripts/release.mjs"), "--out-dir", join(work, "release"), "--sign-key", join(keyDir, "e2e.key"), "--verify-key", join(keyDir, "e2e.pub")],
        { cwd: projectRoot, env: { ...process.env, QXP_MINISIGN_PASSWORDLESS: "1", QXP_MINISIGN_BIN: signer.bin }, stdio: ["ignore", "pipe", "inherit"] }
      );
      archive = JSON.parse(out.slice(out.indexOf("{"))).archive;
      publicKeyLine = readFileSync(join(keyDir, "e2e.pub"), "utf8").trim().split(/\r?\n/).pop();
    }
    if (!publicKeyLine) throw new Error("QXP_E2E_PUBLIC_KEY is required with QXP_E2E_ARCHIVE");
    const version = /qxchat-web-(.+)\.tar$/.exec(archive)?.[1];
    console.log(`release: ${archive}`);
    // The second release signature (SLH-DSA), made by the server binary.
    const slhKey = join(work, "release.slhkey");
    const slhPublicKey = /slhPublicKey = "([^"]+)"/.exec(run(serverBin, ["web", "release-keygen", "--secret-key", slhKey]))[1];
    run(serverBin, ["web", "release-sign", "--secret-key", slhKey, archive]);

    // 2. Install + serve.
    const port = await freePort();
    writeFileSync(
      join(root, "files/config.custom.toml"),
      [
        "[api]",
        `port = ${port}`,
        "",
        "[web]",
        'source = "release"',
        `version = "${version}"`,
        `publicKey = "${publicKeyLine}"`,
        `slhPublicKey = "${slhPublicKey}"`,
        `extraConnectSrc = ["wss://guichet.e2e.invalid"]`,
        ""
      ].join("\n")
    );
    const env = { ...process.env, QXP_ROOT: root, RUST_LOG: "warn", PRODUCTION: "1" };
    const installed = run(serverBin, ["web", "install", archive], { cwd: root, env });
    check(installed.includes(`installed qxchat-web ${version}`), "qxp-web web install verified and installed the release");
    server = spawn(serverBin, ["web", "serve"], { cwd: root, env, stdio: ["ignore", "ignore", "inherit"] });
    const base = `http://127.0.0.1:${port}`;
    await waitFor(`${base}/app/.well-known/qxchat-web.json`, 60_000);

    // 3. curl.
    console.log("curl:");
    const index = curlHead(`${base}/app/`);
    const csp = index.headers["content-security-policy"] || "";
    check(index.status === 200, "GET /app/ is 200");
    check(/script-src 'self' 'wasm-unsafe-eval'(;|$)/.test(csp) && !/'unsafe-inline'|(^|[\s;])'unsafe-eval'/.test(csp), "CSP: scripts from 'self' only, no unsafe-inline/eval");
    check(csp.includes("object-src 'none'") && csp.includes("base-uri 'none'") && csp.includes("frame-ancestors 'none'"), "CSP: object-src/base-uri/frame-ancestors 'none'");
    check(index.headers["cross-origin-opener-policy"] === "same-origin", "COOP same-origin");
    check(index.headers["cross-origin-resource-policy"] === "same-origin", "CORP same-origin");
    check(index.headers["referrer-policy"] === "no-referrer", "Referrer-Policy no-referrer");
    check(index.headers["x-content-type-options"] === "nosniff", "nosniff");
    check((index.headers["permissions-policy"] || "").includes("microphone=(self)"), "Permissions-Policy present");
    check(index.headers["cache-control"] === "no-cache" && /^"[0-9a-f]{64}"$/.test(index.headers.etag || ""), "index: no-cache + manifest ETag");
    check(curlHead(`${base}/app/`, ["-H", `If-None-Match: ${index.headers.etag}`]).status === 304, "index: If-None-Match → 304");
    const html = curl([`${base}/app/`]);
    const script = /<script type="module" crossorigin src="(\/app\/assets\/[^"]+\.js)" integrity="sha384-[^"]+"/.exec(html)?.[1];
    check(Boolean(script), "index.html: module script carries an integrity attribute");
    check(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html) && !/runtime-config\.js/.test(html), "index.html: no inline script, no runtime-config.js");
    if (script) {
      const asset = curlHead(`${base}${script}`, ["-H", "Accept-Encoding: br, gzip"]);
      check(asset.headers["cache-control"] === "public, max-age=31536000, immutable", "hashed asset: immutable");
      check(asset.headers["content-encoding"] === "br" && /(^|, )Accept-Encoding(,|$)/.test(asset.headers.vary || ""), "hashed asset: brotli negotiated with Vary");
      check(curlHead(`${base}${script}`, ["-H", "Range: bytes=0-99"]).status === 206, "hashed asset: Range → 206");
      check(curlHead(`${base}${script}.map`).status === 404, "source map: 404");
    }
    for (const path of ["/app/runtime-config.js", "/app/assets/missing-00000000.js", "/app/manifest.json", "/app/nope.js"]) {
      check(curlHead(`${base}${path}`).status === 404, `${path}: 404`);
    }
    check(curlHead(`${base}/app/settings`).status === 200, "SPA navigation path → index");
    const runtimeHead = curlHead(`${base}/app/runtime-config.json`);
    const runtime = JSON.parse(curl([`${base}/app/runtime-config.json`]));
    check(runtimeHead.headers["cache-control"] === "no-store" && runtimeHead.headers["content-type"] === "application/json", "runtime-config.json: JSON, no-store");
    check(runtime.schema === 1, "runtime-config.json: schema 1 document");
    const transparency = JSON.parse(curl([`${base}/app/.well-known/qxchat-web.json`]));
    check(transparency.source === "release" && transparency.version === version && /^[0-9a-f]{64}$/.test(transparency.archiveSha256), "transparency document");

    // 4. Chromium.
    console.log("chromium:");
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const results = await loadApp(browser, `${base}/app/`, null);
      check(results.mounted, "app mounted (splash removed, #app rendered)");
      check(results.enforced.length === 0, `no enforced CSP violation (${results.enforced.length})`);
      check(results.cspConsoleErrors.length === 0, `no CSP console error (${results.cspConsoleErrors.length})`);
      check(results.pageErrors.length === 0, `no uncaught page error (${results.pageErrors.length})`);
      check(results.requests.some((url) => url.endsWith("/app/runtime-config.json")), "runtime-config.json requested");
      check(!results.requests.some((url) => url.includes("runtime-config.js") && !url.endsWith(".json")), "runtime-config.js never requested");
      check(results.runtimeSource === "local" && !results.banner, "client loaded and accepted runtime-config.json (data-runtime-config=local)");
      for (const [label, list] of Object.entries({ enforced: results.enforced, cspConsoleErrors: results.cspConsoleErrors, pageErrors: results.pageErrors })) {
        for (const item of list.slice(0, 10)) console.log(`       ${label}: ${item}`);
      }
      notes.push(`report-only (Trusted Types) violations on load: ${results.reportOnly.length}`);
      for (const item of results.reportOnly.slice(0, 5)) notes.push(`  ${item}`);
      notes.push(`other console errors on load: ${results.otherConsoleErrors.length}`);
      for (const item of results.otherConsoleErrors.slice(0, 5)) notes.push(`  ${item}`);

      // An unusable document: safe defaults and a visible error notice.
      const unusable = await loadApp(browser, `${base}/app/`, (route) => route.fulfill({ json: { schema: 99 } }));
      check(unusable.mounted && unusable.runtimeSource === "defaults" && unusable.banner, "unusable runtime-config.json → defaults + error notice");
      // Hostile values are rejected field by field, the app still boots under the CSP.
      const hostile = await loadApp(browser, `${base}/app/`, async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        await route.fulfill({ response, json: { ...body, serverOrigin: "javascript:alert(1)", wsUrl: "wss://evil.example/ws#x", rtc: { servers: [{ id: "x", urls: ["javascript:alert(1)"] }] } } });
      });
      check(hostile.mounted && hostile.runtimeSource === "local" && hostile.enforced.length === 0 && hostile.pageErrors.length === 0, "hostile runtime-config.json fields are dropped, app still boots");
    } finally {
      await browser.close();
    }
  } finally {
    if (server) server.kill("SIGTERM");
    rmSync(work, { recursive: true, force: true });
  }
}

async function loadApp(browser, url, routeRuntimeConfig) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const results = { requests: [], websockets: [], enforced: [], reportOnly: [], cspConsoleErrors: [], otherConsoleErrors: [], pageErrors: [], mounted: false, runtimeSource: "", banner: false };
  await page.addInitScript(() => {
    window.__cspEvents = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspEvents.push({
        disposition: event.disposition,
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
        source: `${event.sourceFile || ""}:${event.lineNumber || 0}`,
        sample: event.sample
      });
    });
  });
  if (routeRuntimeConfig) await page.route("**/app/runtime-config.json", routeRuntimeConfig);
  page.on("request", (request) => results.requests.push(request.url()));
  page.on("websocket", (socket) => results.websockets.push(socket.url()));
  page.on("pageerror", (error) => results.pageErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/Content Security Policy|Content-Security-Policy|TrustedHTML|TrustedScript|Trusted Type/i.test(text)) {
      if (/\[Report Only\]/i.test(text)) results.reportOnly.push(text.slice(0, 300));
      else results.cspConsoleErrors.push(text.slice(0, 300));
    } else {
      results.otherConsoleErrors.push(text.slice(0, 300));
    }
  });
  await page.goto(url, { waitUntil: "load" });
  try {
    await page.waitForFunction(() => !document.getElementById("splash") && document.querySelector("#app")?.children.length > 0, null, { timeout: 30_000 });
    results.mounted = true;
  } catch {
    results.mounted = false;
  }
  await page.waitForTimeout(3000);
  const events = await page.evaluate(() => window.__cspEvents || []);
  results.runtimeSource = await page.evaluate(() => document.documentElement.dataset.runtimeConfig || "");
  results.banner = await page.evaluate(() => Boolean(document.getElementById("runtime-config-error")));
  for (const event of events) {
    const text = `${event.directive} blocked ${event.blocked || "inline"} at ${event.source} ${event.sample || ""}`.trim();
    if (event.disposition === "enforce") results.enforced.push(text);
    else results.reportOnly.push(text);
  }
  await context.close();
  return results;
}

main()
  .then(() => {
    for (const note of notes) console.log(`note: ${note}`);
    if (failures.length) {
      console.error(`e2e-web: ${failures.length} check(s) failed`);
      process.exit(1);
    }
    console.log("e2e-web: all checks passed");
  })
  .catch((error) => {
    console.error(`e2e-web: ${error instanceof Error ? error.stack : error}`);
    process.exit(1);
  });
