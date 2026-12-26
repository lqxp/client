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
