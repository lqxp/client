// The chat's motion (typing dots, own message sent, text leaving the
// composer): token timing only, and nothing
// moves under reduced motion or with motion off.
// Run: bun test src/ui/motion/chat-motion.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const CSS = readFileSync(path.join(HERE, "motion.css"), "utf8");
const reducedAt = CSS.indexOf("@media (prefers-reduced-motion: reduce)");
const REDUCED = CSS.slice(reducedAt, CSS.indexOf("/* A theme, contrast or accent change", reducedAt));

function rule(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at));
}

describe("chat motion", () => {
  test("the typing dots run a staggered wave on the motion tokens", () => {
    expect(rule(CSS, ".motion-typing > *")).toContain("animation: motion-typing var(--m-");
    // A few waves, never endless: an idle window must stop drawing.
    expect(rule(CSS, ".motion-typing > *")).not.toContain("infinite");
    expect(CSS).toContain("@keyframes motion-typing");
    expect(rule(CSS, ".motion-typing > :nth-child(2)")).toContain("animation-delay: calc(var(--m-");
    expect(rule(CSS, ".motion-typing > :nth-child(3)")).toContain("animation-delay: calc(var(--m-");
  });

  test("an own message rises from the composer on an expressive spring", () => {
    expect(rule(CSS, ".motion-arrive.is-own")).toContain("var(--m-expressive-default-spatial)");
    expect(CSS).toMatch(/\.motion-arrive\.is-own \{\s*translate: 0 calc\(var\(--chat-control\)/);
  });

  test("the sent text leaves the composer", () => {
    expect(rule(CSS, ".motion-leave-up")).toContain("var(--m-");
  });

  test("reduced motion keeps every one of them still", () => {
    expect(rule(REDUCED, ".motion-typing > *")).toContain("animation: none");
    expect(rule(REDUCED, ".motion-leave-up")).toContain("display: none");
    expect(REDUCED).toMatch(/@starting-style \{[^@]*\.motion-arrive\.is-own \{[^}]*translate: none/);
  });

  test("motion off in Appearance stops the typing loop too", () => {
    expect(CSS).toMatch(/:root\[data-motion="off"\] \.motion-typing > \* \{\s*animation: none;/);
  });

  test("no raw durations: every timing is a token", () => {
    const added = [".motion-typing > *", ".motion-leave-up", ".motion-arrive.is-own"].map((s) => rule(CSS, s));
    for (const r of added) expect(r).not.toMatch(/\d+m?s\b/);
  });
});
