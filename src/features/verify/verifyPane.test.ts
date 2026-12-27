// What a comparison of the safety number offers.
// Run: bun test src/features/verify/verifyPane.test.ts
import "../../test-shim";
import { parseHtml } from "../../test-vue";
import { expect, test } from "bun:test";

async function offered(verified: boolean): Promise<string[]> {
  const { default: VerifyPane } = await import("./VerifyPane.vue");
  const { createSSRApp, h } = await import("vue");
  const { renderToString } = await import("@vue/server-renderer");
  const { useI18n } = await import("@/composables/useI18n");
  const app = createSSRApp({ render: () => h(VerifyPane, { name: "Ana", verified, code: "", digits: "1".repeat(60), words: null, result: null, scanning: false, error: "" }) });
  app.provide("i18n", useI18n());
  const all = await parseHtml(await renderToString(app));
  return all.flatMap((el) => el.attrs.map(([name]) => name)).filter((name) => name.startsWith("data-safety-") && name !== "data-safety-digits");
}

test("They don't match can be said of a verified contact too", async () => {
  expect(await offered(false)).toEqual(["data-safety-confirm", "data-safety-deny"]);
  expect(await offered(true)).toEqual(["data-safety-deny"]);
});

const WORDS = ["harbor", "velvet", "tundra", "glimpse", "cobalt", "ripple", "meadow", "lantern"];

async function halves(code: string): Promise<{ mine: string; theirs: string }> {
  const { default: VerifyPane } = await import("./VerifyPane.vue");
  const { createSSRApp, h } = await import("vue");
  const { renderToString } = await import("@vue/server-renderer");
  const { useI18n } = await import("@/composables/useI18n");
  const app = createSSRApp({ render: () => h(VerifyPane, { name: "Ana", verified: false, code, digits: "1".repeat(60), words: WORDS, result: null, scanning: false, error: "" }) });
  app.provide("i18n", useI18n());
  const html = await renderToString(app);
  const block = (name: string): string => new RegExp(`data-safety-half="${name}"[^]*?</div>`).exec(html)?.[0] ?? "";
  return { mine: block("mine"), theirs: block("theirs") };
}

test("what I read is what my friend sees me read", async () => {
  for (const [code, mine] of [["QXSN:AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI", WORDS.slice(0, 4)], ["QXSN:AQICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE", WORDS.slice(4)]] as const) {
    const shown = await halves(code);
    for (const word of WORDS) {
      expect(shown.mine.includes(word)).toBe(mine.includes(word));
      expect(shown.theirs.includes(word)).toBe(!mine.includes(word));
    }
    expect(shown.theirs).toContain("Ana");
  }
});
