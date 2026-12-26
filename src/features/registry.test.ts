import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defineComponent } from "vue";
import { reply } from "@/ui/icons/symbols";
import { collectFeatures, type FeatureModule, type MessageAction } from "./registry";

const action = (id: string, order: number): MessageAction => ({
  id,
  order,
  labelKey: `message.${id}`,
  icon: reply,
  available: () => true,
  run: () => {}
});

describe("feature registry", () => {
  test("merges the slots of every feature in menu order", () => {
    const forward: FeatureModule = { id: "forward", messageActions: [action("forward", 20)] };
    const pin: FeatureModule = { id: "pin", messageActions: [action("pin", 10), action("unpin", 20)] };
    const registry = collectFeatures({ "./pin/feature.ts": pin, "./forward/feature.ts": forward });
    expect(registry.features.map((f) => f.id)).toEqual(["forward", "pin"]);
    expect(registry.messageActions.map((a) => a.id)).toEqual(["pin", "forward", "unpin"]);
    expect(registry.composerTray).toEqual([]);
  });

  test("refuses a folder and id that differ, a shared id or a shared renderer", () => {
    expect(() => collectFeatures({ "./pin/feature.ts": { id: "pins" } })).toThrow();
    expect(() => collectFeatures({ "./Pin/feature.ts": { id: "Pin" } })).toThrow();
    expect(() =>
      collectFeatures({
        "./a/feature.ts": { id: "a", messageActions: [action("x", 1)] },
        "./b/feature.ts": { id: "b", messageActions: [action("x", 2)] }
      })
    ).toThrow();
    const renderer = { contentType: "unsupported" as const, component: () => Promise.resolve(defineComponent({})) };
    expect(() =>
      collectFeatures({
        "./a/feature.ts": { id: "a", contentRenderers: [renderer] },
        "./b/feature.ts": { id: "b", contentRenderers: [renderer] }
      })
    ).toThrow();
  });

  test("the feature files on disk form a valid registry", async () => {
    const modules: Record<string, FeatureModule> = {};
    for (const folder of readdirSync(__dirname)) {
      if (!existsSync(join(__dirname, folder, "feature.ts"))) continue;
      const loaded = (await import(`./${folder}/feature.ts`)) as { feature: FeatureModule };
      modules[`./${folder}/feature.ts`] = loaded.feature;
    }
    expect(() => collectFeatures(modules)).not.toThrow();
  });
});
