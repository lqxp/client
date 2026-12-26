// Run: bun test src/config/badges.test.ts
import { describe, expect, test } from "bun:test";
import { badgeArt, shieldArt } from "./badges";

describe("badge art", () => {
  // The app is served under /app/ on the web: an absolute path would miss its files.
  test("art is addressed next to the page, never from the server root", () => {
    expect(shieldArt("verified", true)).toBe("badges/verified-16.svg");
    expect(badgeArt("early", false)?.startsWith("badges/")).toBe(true);
    expect(badgeArt("no-such-badge", false)).toBeNull();
  });
});
