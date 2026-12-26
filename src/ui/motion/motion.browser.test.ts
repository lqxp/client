// The motion module in real browsers (Chromium and Firefox): springTo
// retargets without a jump, the motion-state classes turn back from where
// they are, reduced motion lands spatial changes at once, and the
// animation-conflict sampler of the E2E catches each fault it is meant to
// catch (two owners, a restart from zero, a style write over a running
// animation, a long animation under reduced motion).
// Run: bun test src/ui/motion/motion.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, firefox, type Browser, type BrowserType, type Page } from "playwright";
import path from "node:path";
import { readFileSync } from "node:fs";
import { maxSpeeds, type MotionViolationKind } from "../../../scripts/motion-sampler.mjs";
import type { ScenarioName, ScenarioResult } from "./testing/motionScenarios.entry";

const CHROMIUM = process.env.CHROMIUM || undefined;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ENTRY = path.join(HERE, "testing", "motionScenarios.entry.ts");
const STYLES = { "/tokens.css": path.join(HERE, "..", "..", "styles", "tokens.css"), "/motion.css": path.join(HERE, "motion.css") };
const PAGE = `<!doctype html><meta charset="utf-8"><title>motion</title>
<link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/motion.css">
<style>
  .box { width: 80px; height: 80px; background-color: rgb(30, 60, 200); }
  .box.is-on { scale: 1.3; background-color: rgb(200, 60, 30); opacity: 0.5; }
</style>
<script type="module" src="/motion.js"></script>`;

let server: Bun.Server | null = null;
const browsers: Browser[] = [];

beforeAll(async () => {
  const built = await Bun.build({ entrypoints: [ENTRY], target: "browser", format: "esm", minify: false });
  const output = built.outputs[0];
  if (!built.success || !output) throw new Error(`bundle failed: ${built.logs.map(String).join("\n")}`);
  const script = await output.text();
  server = Bun.serve({
    port: 0,
    hostname: "localhost",
    fetch: (req: Request) => {
      const pathname = new URL(req.url).pathname;
      if (pathname === "/motion.js") return new Response(script, { headers: { "content-type": "text/javascript" } });
      if (pathname in STYLES) return new Response(readFileSync(STYLES[pathname as keyof typeof STYLES]), { headers: { "content-type": "text/css" } });
      return new Response(PAGE, { headers: { "content-type": "text/html" } });
    },
  });
}, 60_000);

afterAll(async () => {
  for (const b of browsers) await b.close();
  await server?.stop(true);
}, 30_000);

async function open(type: BrowserType, reducedMotion: "reduce" | "no-preference"): Promise<Page> {
  const browser = await type.launch(type === chromium && CHROMIUM ? { executablePath: CHROMIUM } : {});
  browsers.push(browser);
  const page = await browser.newPage({ reducedMotion });
  await page.goto(`http://localhost:${server?.port ?? 0}/`);
  await page.waitForFunction(() => typeof window.__motionScenario === "function");
  return page;
}

const scenario = (page: Page, name: ScenarioName): Promise<ScenarioResult> => page.evaluate((n) => window.__motionScenario?.(n) ?? Promise.reject(new Error("harness missing")), name);
const kinds = (r: ScenarioResult): MotionViolationKind[] => r.violations.map((v) => v.kind);
const peak = (r: ScenarioResult): number => maxSpeeds(r.rows)[0] ?? 0;
/** Peak speed ratio above which an interruption counts as a jump. */
const JUMP_RATIO = 2;

for (const [label, type] of [["chromium", chromium], ["firefox", firefox]] as const) {
  describe(`motion in ${label}`, () => {
    let page: Page;
    let reduced: Page;
    beforeAll(async () => {
      page = await open(type, "no-preference");
      reduced = await open(type, "reduce");
    }, 60_000);

    test("an interrupted spring turns back from where it is, with one animation", async () => {
      const reference = await scenario(page, "spring-reference");
      const retarget = await scenario(page, "spring-retarget");
      expect(kinds(reference)).toEqual([]);
      expect(kinds(retarget)).toEqual([]);
      expect(retarget.runningAfter).toBe(1);
      expect(retarget.final).toMatch(/^40px/);
      // No frame moves much faster than the uninterrupted spring at its fastest.
      expect(peak(retarget)).toBeLessThanOrEqual(peak(reference) * JUMP_RATIO);
    }, 30_000);

    test("a spring moved again near its end starts from the frame on screen", async () => {
      expect(kinds(await scenario(page, "spring-retarget-late"))).toEqual([]);
    }, 30_000);

    test("a restart from zero is reported as a jump", async () => {
      expect(kinds(await scenario(page, "spring-restart"))).toContain("jump");
    }, 30_000);

    test("motion-state reverses mid-way without a jump", async () => {
      const reference = await scenario(page, "state-reference");
      const retarget = await scenario(page, "state-retarget");
      expect(kinds(reference)).toEqual([]);
      expect(kinds(retarget)).toEqual([]);
      expect(retarget.final).toBe("none");
      // A reversed transition is shortened, so it may run a little faster.
      expect(peak(retarget)).toBeLessThanOrEqual(peak(reference) * JUMP_RATIO);
    }, 30_000);

    test("two owners of one property are reported", async () => {
      expect(kinds(await scenario(page, "conflict-two"))).toContain("two");
      expect(kinds(await scenario(page, "conflict-style"))).toContain("style");
    }, 30_000);

    test("reduced motion: spatial changes land at once, fades stay short", async () => {
      const r = await scenario(reduced, "reduced-spring");
      expect(kinds(r)).toEqual([]);
      expect(r.final).toMatch(/^200px/);
      expect(kinds(await scenario(reduced, "reduced-long"))).toContain("reduced");
    }, 30_000);
  });
}
