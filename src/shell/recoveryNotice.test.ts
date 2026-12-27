// What the person is told about their recovery words.
// Run: bun test src/shell/recoveryNotice.test.ts
import "../test-shim";
import { parseHtml } from "../test-vue";
import { expect, test } from "bun:test";

async function shown(props: Record<string, unknown>): Promise<{ html: string; attrs: string[] }> {
  const { default: RecoveryNotice } = await import("./RecoveryNotice.vue");
  const { createSSRApp, h } = await import("vue");
  const { renderToString } = await import("@vue/server-renderer");
  const { useI18n } = await import("@/composables/useI18n");
  const app = createSSRApp({ render: () => h(RecoveryNotice, props) });
  app.provide("i18n", useI18n());
  const html = await renderToString(app);
  return { html, attrs: (await parseHtml(html)).flatMap((el) => el.attrs.map(([name]) => name)) };
}

test("words that wait 72 hours are said to wait, and the notice can be put away", async () => {
  const { html, attrs } = await shown({ change: "waiting" });
  expect(html).toContain("72 hours");
  expect(attrs).toContain("data-recovery-seen");
});

test("every change has words of its own", async () => {
  const texts = new Set<string>();
  for (const change of ["asked", "notApplied", "waiting", "applied", "appliedEarlier", "elsewhere"]) {
    const { html } = await shown({ change });
    expect(html).not.toContain("shell.recovery.");
    texts.add(html);
  }
  expect(texts.size).toBe(6);
});

test("a backup stopped by changed words says so and cannot be put away", async () => {
  const { html, attrs } = await shown({ wordsNeeded: true });
  expect(html).toContain("backup");
  expect(attrs).not.toContain("data-recovery-seen");
});

test("nothing to tell, nothing shown", async () => {
  expect((await shown({})).attrs).toEqual([]);
});
