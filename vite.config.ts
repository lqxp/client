import { defineConfig } from "vite";
import type { Connect, ViteDevServer } from "vite";
import type { ServerResponse } from "node:http";
import vue from "@vitejs/plugin-vue";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, basename } from "node:path";
import { buildRuntimeJson } from "./scripts/runtime-lib.mjs";
import { buildFontProblems } from "./scripts/font-policy";
import { emojiCacheDir } from "./scripts/emoji-cache";
import { emojiFontDir, emojiFontProblems } from "./scripts/emoji-font";

const packageJson: unknown = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const appVersion = (() => {
  const version: unknown = packageJson !== null && typeof packageJson === "object" ? Reflect.get(packageJson, "version") : undefined;
  return typeof version === "string" ? version : "0.0.0";
})();

const isWeb = basename(process.cwd()) === "web";

// Packed emoji animations live outside the repository (scripts/gen-emoji.ts);
// imported from there, they ship hashed in dist/assets like any other asset.
const emojiAssets = resolve(emojiCacheDir(__dirname), "out", "web");
// The one emoji font, pinned by SHA-256; imported from the cache like the animations.
const emojiFont = emojiFontDir(emojiCacheDir(__dirname));
const emojiFontBad = emojiFontProblems(emojiFont);
if (emojiFontBad.length) throw new Error(`emoji font: ${emojiFontBad.join(", ")}`);

function runtimeConfigPlugin() {
  return {
    name: "qxp-runtime-config",
    configureServer(server: ViteDevServer) {
      server.middlewares.use(
        (
          req: Connect.IncomingMessage,
          res: ServerResponse,
          next: Connect.NextFunction,
        ) => {
        void (async () => {
        const url = (req.url || "").split("?")[0] ?? "";
        if (!url.endsWith("/runtime-config.json")) {
          return next();
        }
        try {
          const json = await buildRuntimeJson();
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          res.end(json);
        } catch (error) {
          console.error("[qxp-runtime-config] failed to generate:", error);
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end("{}");
        }
        })();
      });
    },
  };
}

/**
 * Dev and build read the same generated tokens: the dev server rewrites
 * tokens.css when the source changed, a build refuses a stale file. The
 * generator runs under Bun because the colour library's ES modules omit
 * file extensions, which Node's resolver refuses.
 */
function tokensPlugin() {
  let command: "build" | "serve" = "build";
  return {
    name: "qxp-tokens",
    configResolved(config: { command: "build" | "serve" }) {
      command = config.command;
    },
    buildStart() {
      const args = command === "build" ? ["scripts/gen-tokens.ts", "--check"] : ["scripts/gen-tokens.ts"];
      const run = spawnSync("bun", args, { cwd: __dirname, encoding: "utf8" });
      if (run.status !== 0) throw new Error(`gen-tokens failed: ${run.stderr || run.error?.message || `exit ${run.status}`}`);
    },
  };
}

/**
 * Preloads the Latin SN Pro face: every screen draws it first, and without
 * the hint the browser only finds it after parsing the CSS.
 */
function fontPreloadPlugin() {
  let base = "/";
  return {
    name: "qxp-font-preload",
    configResolved(config: { base: string }) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post" as const,
      handler(_html: string, ctx: { bundle?: Record<string, { fileName: string }> }) {
        if (!ctx.bundle) return [];
        const face = Object.values(ctx.bundle).find((file) => /^assets\/sn-pro-latin-wght-normal-[\w-]+\.woff2$/.test(file.fileName));
        if (!face) throw new Error("qxp-font-preload: the Latin SN Pro face is missing from the bundle");
        return [{ tag: "link", injectTo: "head" as const, attrs: { rel: "preload", as: "font", type: "font/woff2", href: `${base}${face.fileName}`, crossorigin: "" } }];
      },
    },
  };
}

function fontPolicyPlugin() {
  let outDir = "dist";
  return {
    name: "qxp-font-policy",
    configResolved(config: { root: string; build: { outDir: string } }) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const problems = buildFontProblems(outDir);
      if (problems.length) throw new Error(`qxp-font-policy: SN Pro and the one pinned emoji font only\n${problems.join("\n")}`);
    },
  };
}

/** The full scope (hidden features included, for their E2E) never lands in a folder that ships. */
function fullScopeGuardPlugin() {
  return {
    name: "qxp-full-scope-guard",
    configResolved(config: { command: "build" | "serve"; root: string; env: Record<string, unknown>; build: { outDir: string } }) {
      if (config.command === "build" && config.env.VITE_QXP_FULL_SCOPE === "1" && basename(resolve(config.root, config.build.outDir)) !== "dist-full") {
        throw new Error("VITE_QXP_FULL_SCOPE=1 builds the hidden features: only --outDir dist-full is allowed (unset it for a normal build)");
      }
    },
  };
}

export default defineConfig({
  base: isWeb ? "/app/" : "./",

  plugins: [fullScopeGuardPlugin(), tokensPlugin(), vue(), runtimeConfigPlugin(), fontPreloadPlugin(), fontPolicyPlugin()],

  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
      "@emoji-assets": emojiAssets,
      "@emoji-font": emojiFont,
    },
  },

  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Minified (W5); source maps are written but not referenced from the
    // bundle (`hidden`) and never shipped in a release archive.
    minify: true,
    // The app already needs the popover API (Chrome 114, Firefox 125,
    // Safari 17): CSS written for those keeps its shorthands (inset).
    cssTarget: ["chrome114", "firefox125", "safari17"],
    sourcemap: "hidden",
    // No data: URIs for fonts/scripts: the release CSP only allows data: for images.
    assetsInlineLimit: (file: string) => (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file) ? undefined : false),
  },

  server: {
    // Loopback only.
    host: "127.0.0.1",
    port: 4173,
    // Fail loudly instead of silently shifting ports: a stale Vite holding
    // :4173 would otherwise keep serving an outdated bundle (e.g. with prod
    // hosts baked in) without complaint.
    strictPort: true,
    fs: { allow: [__dirname, emojiAssets, emojiFont] },
  },

  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
});
