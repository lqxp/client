/**
 * Code integrity as the page can see it. The
 * server publishes what it serves at `.well-known/qxchat-web.json`
 * (qxp-web: version, manifest hash, source, minimum version). The page
 * compares it with the version it is running:
 *
 *   - below the minimum the server allows → refused (the app does not
 *     start; an old copy may be served from a cache or by a rollback);
 *   - not a signed release (a build or a development directory) → banner;
 *   - not in the public log → banner (the core checks the served version
 *     and manifest against the transparency log once the worker runs;
 *     until then "unknown", never "verified");
 *   - another version served than the one running → "reload" notice.
 */

export type ReleaseSource = "release" | "build" | "development";

export interface ReleaseInfo {
  version: string;
  source: ReleaseSource;
  manifestSha256: string | null;
  minVersion: string | null;
}

/** Whether the running release is in the public transparency log. */
export type LogCheck = "logged" | "notLogged" | "unknown";

export type ReleaseStatus =
  | { kind: "ok"; info: ReleaseInfo; log: LogCheck; newer: boolean }
  | { kind: "unsigned"; info: ReleaseInfo | null }
  | { kind: "unlogged"; info: ReleaseInfo }
  /** `minimum`: `null` when the signed configuration set it (checked by the core). */
  | { kind: "belowMinimum"; running: string; minimum: string | null };

const VERSION_RE = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-([0-9A-Za-z.-]{1,32}))?(?:\+[0-9A-Za-z.-]{1,32})?$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const MAX_VERSION = 64;

interface Parsed {
  core: [number, number, number];
  pre: string[] | null;
}

function parse(version: string): Parsed | null {
  const text = version.trim().replace(/^[vV]/, "");
  if (text.length > MAX_VERSION) return null;
  const m = VERSION_RE.exec(text);
  if (!m) return null;
  return { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split(".") : null };
}

export function isVersion(value: string): boolean {
  return parse(value) !== null;
}

/** Semantic-version order (build metadata ignored); `null` when either is not a version. */
export function compareVersions(a: string, b: string): number | null {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) {
    const d = (x.core[i] ?? 0) - (y.core[i] ?? 0);
    if (d) return Math.sign(d);
  }
  if (!x.pre || !y.pre) return x.pre ? -1 : y.pre ? 1 : 0;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Math.sign(Number(p) - Number(q));
    if (pn !== qn) return pn ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

type Fields = { readonly [key: string]: unknown };

function isFields(value: unknown): value is Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const SOURCES: readonly ReleaseSource[] = ["release", "build", "development"];

/** The server's provenance document, or `null` when it is not one. */
export function decodeReleaseInfo(value: unknown): ReleaseInfo | null {
  if (!isFields(value)) return null;
  const { version, source, manifestSha256, minVersion } = value;
  const known = SOURCES.find((s) => s === source);
  if (typeof version !== "string" || version.length > MAX_VERSION || !known) return null;
  if (manifestSha256 !== undefined && manifestSha256 !== null && (typeof manifestSha256 !== "string" || !HEX64_RE.test(manifestSha256))) return null;
  if (minVersion !== undefined && minVersion !== null && (typeof minVersion !== "string" || !isVersion(minVersion))) return null;
  if (known === "release" && (!isVersion(version) || typeof manifestSha256 !== "string")) return null;
  return {
    version,
    source: known,
    manifestSha256: typeof manifestSha256 === "string" ? manifestSha256 : null,
    minVersion: typeof minVersion === "string" ? minVersion : null
  };
}

/** What the page shows, from what the server published and the running version. */
export function releaseStatus(info: ReleaseInfo | null, running: string, log: LogCheck): ReleaseStatus {
  if (info?.minVersion) {
    const order = compareVersions(running, info.minVersion);
    // A running version that is not even a version cannot prove it is recent enough.
    if (order === null || order < 0) return { kind: "belowMinimum", running, minimum: info.minVersion };
  }
  if (!info || info.source !== "release") return { kind: "unsigned", info };
  if (log === "notLogged") return { kind: "unlogged", info };
  const order = compareVersions(info.version, running);
  return { kind: "ok", info, log, newer: order !== null && order > 0 };
}

const MAX_DOCUMENT_BYTES = 4096;

/** Fetches the provenance document next to the app (same origin, no credentials). */
export async function fetchReleaseInfo(base: string = document.baseURI): Promise<ReleaseInfo | null> {
  try {
    const response = await fetch(new URL(".well-known/qxchat-web.json", base), { cache: "no-store", credentials: "omit" });
    if (!response.ok) return null;
    const text = await response.text();
    if (text.length > MAX_DOCUMENT_BYTES) return null;
    const value: unknown = JSON.parse(text);
    return decodeReleaseInfo(value);
  } catch {
    return null;
  }
}
