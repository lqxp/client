// The foreign-request guard of the E2E, on a real Chromium: a page that
// reaches for another host in every way a page can must be caught each
// time, and a clean page of the allowed host must not be.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createServer } from "node:http";
import { chromium, type Browser } from "playwright";
import { PROBE_PATHS, probeGuard, requestHost } from "./foreign-requests.mjs";

let browser: Browser | null = null;

beforeAll(async () => {
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
}, 60_000);

afterAll(async () => {
  await browser?.close();
});

test("hosts: network URLs by host:port, local schemes none", () => {
  expect(requestHost("http://127.0.0.1:4560/app/")).toBe("127.0.0.1:4560");
  expect(requestHost("wss://chat.example/feed")).toBe("chat.example");
  expect(requestHost("https://chat.example:443/")).toBe("chat.example");
  expect(requestHost("data:image/png;base64,AA==")).toBeNull();
  expect(requestHost("blob:http://127.0.0.1:1/uuid")).toBeNull();
  expect(requestHost("about:blank")).toBeNull();
});

test("every kind of foreign request is caught, a clean page passes", async () => {
  if (!browser) throw new Error("no browser");
  const probe = await probeGuard(browser, createServer);
  expect(probe.caughtPaths).toEqual([...PROBE_PATHS].sort());
  // Only the worker's socket, which Playwright cannot route, gets through.
  expect(probe.reached.filter((p) => p !== "/worker-socket")).toEqual([]);
  expect(probe.clean).toEqual([]);
}, 60_000);
