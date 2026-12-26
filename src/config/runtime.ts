import { ref } from "vue";
import {
  MAX_RUNTIME_CONFIG_BYTES,
  parseRuntimeConfigText,
  type Qxp2RuntimeConfig,
  type RuntimeConfigValidation,
  type ValidatedRuntimeConfig
} from "./runtimeSchema";

export interface AppRuntimeConfig {
  serverOrigin: string;
}

const RUNTIME_CONFIG_FILE = "runtime-config.json";
const RUNTIME_FETCH_TIMEOUT_MS = 8000;

function envString(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeHttpUrl(value: string): string {
  const text = value.trim().replace(/\/+$/, "");
  if (!text) return "";
  try {
    const url = new URL(text.includes("://") ? text : `https://${text}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    url.hash = "";
    url.search = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

const env = import.meta.env;
const envServerOrigin = normalizeHttpUrl(envString(env.VITE_QXP_SERVER_ORIGIN));

let runtimeInitPromise: Promise<void> | null = null;

function runtimeServerOrigin(runtime: ValidatedRuntimeConfig): string {
  const runtimeOrigin = normalizeHttpUrl(runtime.serverOrigin ?? "");
  // In `vite dev`, explicit env must win so the dev client never talks to prod.
  if (env.DEV === true) return envServerOrigin || runtimeOrigin || normalizeHttpUrl(window.location.origin);
  return runtimeOrigin || envServerOrigin || normalizeHttpUrl(window.location.origin);
}

interface BuiltRuntimeConfig {
  qxp2: Qxp2RuntimeConfig | null;
  app: AppRuntimeConfig;
}

function buildRuntimeConfig(runtime: ValidatedRuntimeConfig): BuiltRuntimeConfig {
  return {
    qxp2: runtime.qxp2 ?? null,
    app: { serverOrigin: runtimeServerOrigin(runtime) }
  };
}

function applyRuntimeConfig(runtime: ValidatedRuntimeConfig): void {
  const normalized = buildRuntimeConfig(runtime);
  Object.assign(appRuntimeConfig, normalized.app);
  qxp2RuntimeConfig.value = normalized.qxp2;
}

export type RuntimeConfigSource = "defaults" | "local";

export interface RuntimeConfigStatus {
  source: RuntimeConfigSource;
  /** Set when no usable configuration could be loaded (defaults in use). */
  error: string;
  /** Fields that were rejected by validation (their defaults are in use). */
  rejectedFields: string[];
}

export const runtimeConfigStatus: RuntimeConfigStatus = {
  source: "defaults",
  error: "",
  rejectedFields: []
};

/** `runtime-config.json` next to the bundle (`/app/` on the web). */
export function localRuntimeConfigUrl(base = String(env.BASE_URL || "/"), page = window.location.href): string {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return new URL(`${normalizedBase}${RUNTIME_CONFIG_FILE}`, page).toString();
}

async function fetchText(url: string, init: RequestInit = {}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RUNTIME_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      ...init,
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > MAX_RUNTIME_CONFIG_BYTES) throw new Error("response too large");
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches and validates one runtime-config.json document. */
export async function loadRuntimeConfigDocument(url: string): Promise<RuntimeConfigValidation> {
  let text: string;
  try {
    text = await fetchText(url, { headers: { accept: "application/json" } });
  } catch (error) {
    return {
      usable: false,
      config: {},
      errors: [`cannot fetch ${RUNTIME_CONFIG_FILE}: ${error instanceof Error ? error.message : "network error"}`]
    };
  }
  return parseRuntimeConfigText(text);
}

function recordRejected(validation: RuntimeConfigValidation): void {
  if (validation.usable && validation.errors.length) {
    runtimeConfigStatus.rejectedFields.push(...validation.errors);
    console.warn("[runtime-config] rejected fields, defaults used:", validation.errors);
  }
}

const initialConfig = buildRuntimeConfig({});

export const appRuntimeConfig: AppRuntimeConfig = { ...initialConfig.app };

/** Validated qxp.2 section, `null` when the server does not offer qxp.2. */
export const qxp2RuntimeConfig = ref<Qxp2RuntimeConfig | null>(null);

/**
 * Loads `runtime-config.json` from the serving origin (validated data, never
 * executed code). Failures keep safe defaults and are reported through
 * `runtimeConfigStatus`.
 */
export async function initializeRuntimeConfig(): Promise<void> {
  if (runtimeInitPromise) return runtimeInitPromise;

  runtimeInitPromise = (async () => {
    const local = await loadRuntimeConfigDocument(localRuntimeConfigUrl());
    recordRejected(local);
    applyRuntimeConfig(local.usable ? local.config : {});
    if (local.usable) runtimeConfigStatus.source = "local";
    else runtimeConfigStatus.error = local.errors.join("; ");
  })();

  return runtimeInitPromise;
}
