// What a group says when the core cannot show all of it.
// Run: bun test src/shell/stateNotices.test.ts
import "../test-shim";
import "../test-vue";
import type { Component } from "vue";
import { expect, test } from "bun:test";

async function html(file: string, props: Record<string, unknown> = {}): Promise<string> {
  const { default: component } = (await import(file)) as { default: Component };
  const { createSSRApp, h } = await import("vue");
  const { renderToString } = await import("@vue/server-renderer");
  const { useI18n } = await import("@/composables/useI18n");
  const app = createSSRApp({ render: () => h(component, props) });
  app.provide("i18n", useI18n());
  return renderToString(app);
}

test("a group changed by a later version says to update, one that lags says so", async () => {
  expect(await html("../features/rooms/GroupNotice.vue", { needsUpdate: true })).toContain("data-group-needs-update");
  expect(await html("../features/rooms/GroupNotice.vue", { behind: true })).toContain("data-group-behind");
  expect(await html("../features/rooms/GroupNotice.vue")).not.toContain("data-group");
});
