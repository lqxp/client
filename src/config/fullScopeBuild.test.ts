// The full scope (hidden features included) may only be built into dist-full/.
// Run: bun test src/config/fullScopeBuild.test.ts
import { expect, test } from "bun:test";
import path from "node:path";
import { resolveConfig } from "vite";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const build = (outDir: string) => resolveConfig({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir } }, "build", "production");

test("a build with VITE_QXP_FULL_SCOPE=1 fails unless it goes to dist-full", async () => {
  const before = process.env.VITE_QXP_FULL_SCOPE;
  try {
    process.env.VITE_QXP_FULL_SCOPE = "1";
    await expect(build("dist")).rejects.toThrow("dist-full");
    expect((await build("dist-full")).build.outDir).toBe("dist-full");
    delete process.env.VITE_QXP_FULL_SCOPE;
    expect((await build("dist")).build.outDir).toBe("dist");
  } finally {
    if (before === undefined) delete process.env.VITE_QXP_FULL_SCOPE;
    else process.env.VITE_QXP_FULL_SCOPE = before;
  }
}, 30_000);
