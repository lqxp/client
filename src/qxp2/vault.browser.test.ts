// The vault in a real browser: an old development store refused, message
// pages, several accounts, passphrase (Argon2id) and WebAuthn PRF wraps
// (Chromium virtual authenticator), erase after wrong attempts. No mock: the
// bundled vault code runs in Chromium against IndexedDB and WebCrypto.
// Run: bun test src/qxp2/vault.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import path from "node:path";
import type {} from "./testing/vaultScenarios.entry";
import { describeForeign, guardForeignRequests, type ForeignRequest } from "../../scripts/foreign-requests.mjs";

// CHROMIUM overrides the browser; by default Playwright's own installed
// Chromium (PLAYWRIGHT_BROWSERS_PATH or ~/.cache/ms-playwright).
const CHROMIUM = process.env.CHROMIUM || undefined;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ENTRY = path.join(HERE, "testing", "vaultScenarios.entry.ts");

let browser: Browser | null = null;
let server: Bun.Server | null = null;
let results: Record<string, string> = {};
let foreign: ForeignRequest[] = [];

async function bundle(): Promise<string> {
  const built = await Bun.build({ entrypoints: [ENTRY], target: "browser", format: "esm", minify: false });
  const output = built.outputs[0];
  if (!built.success || !output) throw new Error(`bundle failed: ${built.logs.map(String).join("\n")}`);
  return output.text();
}

async function run(page: Page): Promise<Record<string, string>> {
  return page.evaluate(async () => (window.__vaultScenarios ? window.__vaultScenarios() : { harness: "missing" }));
}

beforeAll(async () => {
  const script = await bundle();
  server = Bun.serve({
    port: 0,
    hostname: "localhost",
    fetch: (req: Request) => {
      const pathname = new URL(req.url).pathname;
      if (pathname === "/vault.js") return new Response(script, { headers: { "content-type": "text/javascript" } });
      return new Response('<!doctype html><meta charset="utf-8"><title>vault</title><script type="module" src="/vault.js"></script>', { headers: { "content-type": "text/html" } });
    }
  });
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
  const context = await browser.newContext();
  // The vault code must not reach any host but the page's own.
  foreign = (await guardForeignRequests(context, [`localhost:${server.port}`], "vault")).foreign;
  const page = await context.newPage();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true }
  });
  await page.goto(`http://localhost:${server.port}/`);
  await page.waitForFunction(() => typeof window.__vaultScenarios === "function");
  results = await run(page);
}, 180_000);

afterAll(async () => {
  await browser?.close();
  // Force-close: a lingering keep-alive connection otherwise holds stop()
  // past the hook timeout when the whole suite runs in parallel.
  await server?.stop(true);
}, 30_000);

describe("vault in Chromium", () => {
  test("no request to another host", () => {
    expect(describeForeign(foreign)).toBe("");
  });
  for (const name of ["refusesOldStore", "pagesFollowTheAccount", "isolatesAccounts", "passphraseLock", "erasesAfterFailures", "erasureTakesTheLockPicture", "passkeyNeedsThePassphrase", "securityKey", "damagedWrapStaysKnown", "onlyTheOpenedWrapGetsItsCheck", "troubleUsesNoAttempt"]) {
    test(name, () => {
      expect(results[name] ?? "not run").toBe("ok");
    });
  }
});
