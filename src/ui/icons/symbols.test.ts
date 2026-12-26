// The Our signs: generated from icons/, rendered as one
// path, decorative unless labelled.
// Run: bun test src/ui/icons/symbols.test.ts
import "../../test-shim";
import { parseHtml, renderComponent } from "../../test-vue";
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import * as symbols from "./symbols";

describe("our signs", () => {
  test("the committed paths match the drawings", () => {
    const run = spawnSync("bun", ["scripts/gen-symbols.ts", "--check"], { encoding: "utf8" });
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
  });

  test("every symbol has its path, and a filled one where a screen shows it", () => {
    const all = Object.values(symbols);
    expect(all.length).toBe(127);
    for (const s of all) {
      expect(s.outlined).toMatch(/^[Mm][-\d.]/);
      if (s.filled !== undefined) expect(s.filled).toMatch(/^[Mm][-\d.]/);
    }
    expect(symbols.star.filled).not.toBe(symbols.star.outlined);
    expect(symbols.send.mirrored).toBe(true);
    expect(symbols.lock.mirrored).toBeUndefined();
  });

  test("decorative by default, an image with a name when labelled", async () => {
    const { default: MaterialSymbol } = await import("./MaterialSymbol.vue");
    const plain = await parseHtml(await renderComponent(MaterialSymbol, { icon: symbols.star }), "svg");
    expect(plain[0]?.attrs).toContainEqual(["aria-hidden", "true"]);
    expect(plain[0]?.attrs.find(([k]) => k === "role")).toBeUndefined();

    const html = await renderComponent(MaterialSymbol, { icon: symbols.star, filled: true, label: "Send" });
    const [svg] = await parseHtml(html, "svg");
    expect(svg?.attrs).toContainEqual(["role", "img"]);
    expect(svg?.attrs).toContainEqual(["aria-label", "Send"]);
    const [path] = await parseHtml(html, "path");
    expect(path?.attrs).toContainEqual(["d", symbols.star.filled]);
  });

  test("the small cut is drawn only where one is asked and the sign has one", async () => {
    const { default: MaterialSymbol } = await import("./MaterialSymbol.vue");
    const drawn = async (props: Record<string, unknown>) => (await parseHtml(await renderComponent(MaterialSymbol, props), "path"))[0]?.attrs;
    expect(await drawn({ icon: symbols.lock, small: true })).toContainEqual(["d", symbols.lock.small!.outlined]);
    expect(await drawn({ icon: symbols.lock })).toContainEqual(["d", symbols.lock.outlined]);
    expect(await drawn({ icon: symbols.star, small: true })).toContainEqual(["d", symbols.star.outlined]);
  });
});
