// Shared runtime-config generation used by both the CLI (sync-runtime-config.mjs)
// and the Vite dev plugin. Kept free of process.argv so it can be imported safely.

export function httpOrigin(value) {
  const text = String(value || "").trim().replace(/\/+$/, "");
  if (!text) return "";
  const url = new URL(text.includes("://") ? text : `https://${text}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Unsupported server origin protocol: ${url.protocol}`);
  }
  return url.origin;
}

export function firstEnv(...names) {
  for (const name of names) {
    const value = process.env[name];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

/**
 * Runtime configuration document (`runtime-config.json`) for `vite dev` and
 * local builds, from the QXP_SERVER_ORIGIN env var. Data only; the client
 * validates every field. Release bundles never ship this file: the server
 * generates it (`GET /app/runtime-config.json`).
 */
export function buildRuntimePayload(serverOriginRaw = firstEnv("QXP_SERVER_ORIGIN", "VITE_QXP_SERVER_ORIGIN")) {
  const serverOrigin = httpOrigin(serverOriginRaw);
  return { schema: 1, ...(serverOrigin ? { serverOrigin } : {}) };
}

export async function buildRuntimeJson() {
  return `${JSON.stringify(buildRuntimePayload())}\n`;
}
