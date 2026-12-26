// Run: bun test src/utils/text.test.ts
import { describe, expect, test } from "bun:test";
import { asText } from "./text";
import { safeProfileUrl } from "@/features/profile/types";
import { hasInviteSecret } from "@/shell/invite";

describe("asText", () => {
  test("strings, numbers and booleans are text; objects never become [object Object]", () => {
    expect(asText("a")).toBe("a");
    expect(asText("", "x")).toBe("x");
    expect(asText(12)).toBe("12");
    expect(asText(false)).toBe("false");
    expect(asText({ toString: () => "<img>" }, "fallback")).toBe("fallback");
    expect(asText(["a"])).toBe("");
    expect(asText(null, "n")).toBe("n");
  });
});

describe("links", () => {
  test("profile links: https only, no user name", () => {
    expect(safeProfileUrl("https://example.org/a")).toBe("https://example.org/a");
    for (const url of ["http://example.org/a", "https://bank.example@evil.example/", "javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "not a url"]) expect(safeProfileUrl(url)).toBeNull();
  });

  test("invitation links carry their secret in the fragment", () => {
    expect(hasInviteSecret("https://chat.example/app/#/join?invite=AAAAAAAAAAAAAAAAAAAAAAAA")).toBe(true);
    expect(hasInviteSecret("https://chat.example/app/?invite=AAAAAAAAAAAAAAAAAAAAAAAA")).toBe(false);
    expect(hasInviteSecret("https://chat.example/#/join?invite=<script>")).toBe(false);
    expect(hasInviteSecret("garbage")).toBe(false);
  });
});
