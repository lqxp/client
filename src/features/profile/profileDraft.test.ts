// Run: bun test src/features/profile/profileDraft.test.ts
import { describe, expect, test } from "bun:test";
import { accentHex, accentOfHex, draftOf, profileOf, profileProblem, STATUS_LIFETIMES } from "./profileDraft";

const NOW = 1_800_000_000_000;

describe("profile editor", () => {
  test("a stored profile opens as a draft and goes back unchanged", () => {
    const stored = { displayName: "Ana", bio: "Hi", pronouns: "she/her", status: { kind: "idle" as const, text: "Away" } };
    expect(profileOf(draftOf(stored), NOW)).toEqual(stored);
  });

  test("empty fields are left out, a status without kind or text is no status", () => {
    const draft = { ...draftOf({ displayName: " Ana " }), bio: "  ", status: "none" as const };
    expect(profileOf(draft, NOW)).toEqual({ displayName: "Ana" });
  });

  test("a status lifetime becomes an expiry from now, within the core's 30 days", () => {
    const draft = { ...draftOf({ displayName: "Ana" }), status: "doNotDisturb" as const, statusText: "Focus", lifetimeMs: STATUS_LIFETIMES[1] ?? 0 };
    expect(profileOf(draft, NOW).status).toEqual({ kind: "doNotDisturb", text: "Focus", expiresAtMs: NOW + 3_600_000 });
    expect(STATUS_LIFETIMES.every((ms) => ms <= 30 * 24 * 3_600_000)).toBe(true);
  });

  test("accent and links round-trip; blank link rows are dropped, the rest goes to the core as typed", () => {
    const stored = { displayName: "Ana", accent: 0x2090ea, layout: 3, pictureShape: 1, blocks: [{ kind: "voice" as const }, { kind: "links" as const, links: [{ url: "https://example.org/ana", name: "Site" }] }, { kind: "unknown" as const, code: 9, data: [1, 2] }] };
    expect(profileOf(draftOf(stored), NOW)).toEqual(stored);
    const draft = { ...draftOf({ displayName: "Ana" }), links: [" http://a.example ", "", "https://b.example"] };
    expect(profileOf(draft, NOW).blocks).toEqual([{ kind: "links", links: [{ url: "http://a.example" }, { url: "https://b.example" }] }]);
    expect(accentOfHex(accentHex(0x0a0b0c))).toBe(0x0a0b0c);
    expect(accentOfHex("red")).toBeNull();
  });

  test("the core's bounds are checked in bytes", () => {
    const base = draftOf({ displayName: "Ana" });
    expect(profileProblem({ ...base, displayName: "" })).toBe("name");
    expect(profileProblem({ ...base, displayName: "a".repeat(65) })).toBe("name");
    expect(profileProblem({ ...base, bio: "é".repeat(96) })).toBe("bio");
    expect(profileProblem({ ...base, pronouns: "x".repeat(33) })).toBe("pronouns");
    expect(profileProblem({ ...base, statusText: "x".repeat(65) })).toBe("status");
    expect(profileProblem(base)).toBeNull();
  });
});
