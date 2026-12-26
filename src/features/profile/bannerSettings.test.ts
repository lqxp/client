/**
 * The banner editor shows the shape that is stored.
 * Run: bun test src/features/profile/bannerSettings.test.ts
 */
import "../../test-shim";
import { parseHtml, renderComponent } from "../../test-vue";
import { describe, expect, mock, test } from "bun:test";

mock.module("@/qxp2/client", () => ({ errorCode: () => "failed" }));
mock.module("@/qxp2/store/profile", () => ({ profiles: {} }));
mock.module("@/qxp2/store/avatars", () => ({ avatarUrl: () => "" }));

describe("BannerSettings", () => {
  test("the preview has the card's shape", async () => {
    const { default: BannerSettings } = await import("./BannerSettings.vue");
    const [preview] = await parseHtml(await renderComponent(BannerSettings, {}), ".banner-settings__preview");
    const style = preview?.attrs.find(([name]) => name === "style")?.[1] ?? "";
    expect(Number(/aspect-ratio:\s*([\d.]+)/.exec(style)?.[1])).toBeCloseTo(1280 / 451, 3);
  });
});
