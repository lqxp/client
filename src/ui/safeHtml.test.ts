// Only renderer output can reach the DOM as markup (Trusted Types policy
// qxchat-html). Run: bun test src/ui/safeHtml.test.ts
import { describe, expect, test } from "bun:test";
import { EMPTY_HTML, SafeHtml, markdownHtml, plainTextHtml, profileHtml, setSafeHtml } from "./safeHtml";

const OPTIONS = { isKnownMention: () => false, labels: { copyCode: "copy code", copy: "copy", spoilerHidden: "hidden" } };

class FakeElement {
  innerHTML = "";
}

describe("SafeHtml", () => {
  test("renderers escape hostile input", () => {
    for (const html of [
      markdownHtml("<img src=x onerror=alert(1)>", OPTIONS),
      profileHtml("<script>alert(1)</script>"),
      plainTextHtml("<img src=x onerror=alert(1)> 😀")
    ]) {
      expect(SafeHtml.isMinted(html)).toBe(true);
      expect(html.html).not.toMatch(/<(img|script|svg)\b/i);
    }
    expect(EMPTY_HTML.html).toBe("");
  });

  test("a look-alike object is refused by the sink", () => {
    const element = new FakeElement();
    const forged = { html: "<img src=x onerror=alert(1)>" };
    expect(SafeHtml.isMinted(forged)).toBe(false);
    // Structural typing cannot stand in for a minted value.
    expect(() => setSafeHtml(element as never, forged as never)).toThrow(TypeError);
    expect(element.innerHTML).toBe("");
    setSafeHtml(element as never, markdownHtml("**ok**", OPTIONS));
    expect(element.innerHTML).toContain("<strong>ok</strong>");
  });

  test("plain text keeps its characters and only gains emoji spans", () => {
    const html = plainTextHtml("a < b & *c*\n😀 x 👍🏽");
    expect(html.html).toBe('a &lt; b &amp; *c*\n<span class="emoji">😀</span> x <span class="emoji">👍🏽</span>');
  });
});
