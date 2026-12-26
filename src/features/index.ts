import { collectFeatures, type FeatureModule } from "./registry";

/** Every `src/features/<name>/feature.ts`, bundled by Vite at build time. */
export const featureRegistry = collectFeatures(
  import.meta.glob<FeatureModule>("./*/feature.ts", { eager: true, import: "feature" })
);
