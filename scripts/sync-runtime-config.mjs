import { existsSync, watch } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { buildRuntimePayload, firstEnv } from "./runtime-lib.mjs";

const initialEnvKeys = new Set(Object.keys(process.env));
const dotenvKeys = new Set();
const dotenvFiles = [
  resolve(".env.local"),
  resolve(".env"),
  resolve("../.env.local"),
  resolve("../.env")
];
let lastOutputScript = "";
let syncTimer;
let syncing = false;

function parseDotEnvValue(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

async function loadDotEnvFile(filepath) {
  try {
    const contents = await readFile(filepath, "utf8");
    for (const line of contents.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (initialEnvKeys.has(key) && typeof process.env[key] === "string" && process.env[key].trim()) continue;
      if (typeof process.env[key] === "string" && process.env[key].trim()) continue;
      process.env[key] = parseDotEnvValue(rawValue);
      dotenvKeys.add(key);
    }
  } catch {
    /* optional dotenv file */
  }
}

async function loadDotEnvFiles() {
  for (const key of dotenvKeys) {
    if (!initialEnvKeys.has(key)) delete process.env[key];
  }
  dotenvKeys.clear();

  for (const filepath of dotenvFiles) {
    await loadDotEnvFile(filepath);
  }
}

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

function hasArg(name) {
  return process.argv.includes(name);
}

function buildEnvRuntimePayload() {
  const { serverOrigin } = buildRuntimePayload(argValue("--server-origin") || firstEnv("QXP_SERVER_ORIGIN", "VITE_QXP_SERVER_ORIGIN"));
  return serverOrigin ? { serverOrigin } : null;
}

// Data only: the client fetches and validates runtime-config.json; nothing
// is executed.
function runtimeScript(payload) {
  return `${JSON.stringify({ schema: 1, ...payload })}\n`;
}

async function buildOutputScript() {
  await loadDotEnvFiles();

  const configUrl = argValue("--url") || firstEnv("QXP_RUNTIME_CONFIG_URL");
  const envPayload = buildEnvRuntimePayload();

  if (configUrl) {
    const response = await fetch(configUrl);
    if (!response.ok) {
      throw new Error(`Could not fetch ${configUrl}: HTTP ${response.status}`);
    }

    const body = await response.text();
    const runtimeConfig = JSON.parse(body);
    if (!runtimeConfig || typeof runtimeConfig !== "object" || Array.isArray(runtimeConfig)) {
      throw new Error(`${configUrl} did not return a JSON object.`);
    }
    delete runtimeConfig.schema;
    const merged = { ...runtimeConfig, ...envPayload };
    return { outputScript: runtimeScript(merged), summaryPayload: merged, configSource: configUrl };
  }

  if (envPayload) {
    return { outputScript: runtimeScript(envPayload), summaryPayload: envPayload, configSource: "environment" };
  }

  // Nothing configured: an empty document, the client keeps its defaults.
  return { outputScript: runtimeScript({}), summaryPayload: {}, configSource: "defaults" };
}

async function syncRuntimeConfig() {
  if (syncing) return;
  syncing = true;

  try {
    const outputPath = resolve(argValue("--out") || "dist/runtime-config.json");
    const { outputScript, summaryPayload, configSource } = await buildOutputScript();

    if (outputScript !== lastOutputScript) {
      await mkdir(dirname(outputPath), { recursive: true });
      await writeFile(outputPath, outputScript, "utf8");
      lastOutputScript = outputScript;
    }

    const summary = { configSource, outputPath, serverOrigin: summaryPayload.serverOrigin || "" };

    console.log(`Wrote ${outputPath} from ${configSource}.`);
    console.log("Runtime config summary:");
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    syncing = false;
  }
}

function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncRuntimeConfig().catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
  }, 100);
}

await syncRuntimeConfig();

if (hasArg("--watch")) {
  const outputPath = resolve(argValue("--out") || "dist/runtime-config.json");
  const watchFiles = [...dotenvFiles, outputPath];

  for (const filepath of watchFiles) {
    if (!existsSync(filepath)) continue;
    watch(filepath, { persistent: true }, scheduleSync);
  }

  console.log("Watching runtime config inputs.");
}
