/**
 * Strict validation of the server runtime configuration
 * (`GET /app/runtime-config.json`): data, never executable code.
 *
 * Every known field is type-checked and bounded; an invalid field is dropped
 * (the caller falls back to a safe default) and reported in `errors`.
 * Unknown fields are ignored so newer servers can add fields.
 */

export const RUNTIME_CONFIG_SCHEMA = 1;
export const MAX_RUNTIME_CONFIG_BYTES = 64 * 1024;

const MAX_URL_LENGTH = 2048;
const MAX_VERSION_LENGTH = 64;

/**
 * qxp.2 endpoints and pinned public keys. The keys are pinned by
 * the client: a server answering with another key is refused. Delivered by
 * the server operator; invalid → the whole section is ignored (qxp.2 off).
 */
export interface Qxp2RuntimeConfig {
  enabled: boolean;
  guichetUrl: string;
  posteRpcUrl: string;
  posteFeedUrl: string;
  vitrineUrl: string;
  guichetStatic: string;
  posteStatic: string;
  checkpointKey: string;
  logKey: string;
  issuer: string;
  origin: string;
  feedId: number;
  /**
   * Witness keys (base64 ML-DSA-65) and how many distinct cosignatures a
   * transparency log head or a feed checkpoint needs: at least one, or
   * the operator's signature alone would vouch for every checkpoint.
   */
  witnesses?: string[];
  witnessThreshold?: number;
  /**
   * The signed configuration file (`qxp-planes sign-config`, base64): the
   * client is created from it and refuses an older or unlogged one.
   * Absent: the fields above, unsigned.
   */
  signedConfig?: string;
  /**
   * Feed tuning, absent unless the operator sets it: decoy labels watched
   * besides the real ones, the delay before a skipped message raises the
   * withheld-message alarm (ms), and the Poste's `max_watch_labels` (must
   * match the Poste when changed there).
   */
  decoyLabels?: number;
  gapAlarmMs?: number;
  maxWatchLabels?: number;
}

const TUNING_FIELDS = ["decoyLabels", "gapAlarmMs", "maxWatchLabels"] as const;
type TuningField = (typeof TUNING_FIELDS)[number];

/** Bounds of the feed tuning fields: the core's integer types, a floor of 64 labels, at most the feed's 7-day retention. */
const QXP2_TUNING: Readonly<Record<TuningField, { min: number; max: number }>> = {
  decoyLabels: { min: 0, max: 0xffff },
  gapAlarmMs: { min: 1_000, max: 7 * 86_400_000 },
  maxWatchLabels: { min: 64, max: 0xffffffff }
};

export interface ValidatedRuntimeConfig {
  schema?: number;
  /** Instance origin. */
  serverOrigin?: string;
  latestVersion?: string;
  qxp2?: Qxp2RuntimeConfig;
}

export interface RuntimeConfigValidation {
  /** False when the document itself is unusable (not an object, unsupported schema). */
  usable: boolean;
  config: ValidatedRuntimeConfig;
  errors: string[];
}

const VERSION_RE = /^v?\d{1,9}\.\d{1,9}\.\d{1,9}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function own(object: Record<string, unknown>, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(object, key) ? object[key] : undefined;
}

/** `http(s)://host[:port][/path]`, no credentials, query or fragment. Empty string allowed. */
export function validateHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return "";
  if (text.length > MAX_URL_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password || url.search || url.hash || !url.hostname) return null;
  return url.toString().replace(/\/+$/, "");
}

/** `ws(s)://host[:port]/path`, no credentials or fragment. Empty string allowed. */
export function validateWebSocketUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return "";
  if (text.length > MAX_URL_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "ws:" && url.protocol !== "wss:") return null;
  if (url.username || url.password || url.hash || !url.hostname) return null;
  return url.toString();
}

/** Decoded byte lengths of the pinned keys. */
export const QXP2_KEY_LENGTHS = {
  // X25519 (32) + ML-KEM-768 encapsulation key (1184).
  guichetStatic: 1216,
  posteStatic: 1216,
  // ML-DSA-65 public key.
  checkpointKey: 1952,
  // SLH-DSA-SHA2-128s public key.
  logKey: 32
} as const;

/** ML-DSA-65 witness key length and bound (as the server, qxp-web `MAX_WITNESSES`). */
const QXP2_WITNESS_KEY_LENGTH = 1952;
const QXP2_MAX_WITNESSES = 16;

const HOST_NAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function base64Length(value: unknown): number | null {
  if (typeof value !== "string" || value.length > 4096 || value.length % 4 !== 0 || !BASE64_RE.test(value)) {
    return null;
  }
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return (value.length / 4) * 3 - padding;
}

/** Bound of a signed configuration in base64 (the file is a few KiB: header, JSON, SLH-DSA signature). */
const SIGNED_CONFIG_MAX_CHARS = 88 * 1024;

function isSignedConfig(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= SIGNED_CONFIG_MAX_CHARS && value.length % 4 === 0 && BASE64_RE.test(value);
}

function validateQxp2(value: unknown, errors: string[]): Qxp2RuntimeConfig | undefined {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) {
    errors.push("qxp2: not an object");
    return undefined;
  }
  const fail = (field: string) => {
    errors.push(`qxp2.${field}: invalid`);
    return undefined;
  };
  const enabled = own(value, "enabled");
  if (typeof enabled !== "boolean") return fail("enabled");
  const guichetUrl = validateWebSocketUrl(own(value, "guichetUrl"));
  if (!guichetUrl) return fail("guichetUrl");
  const posteRpcUrl = validateWebSocketUrl(own(value, "posteRpcUrl"));
  if (!posteRpcUrl) return fail("posteRpcUrl");
  const posteFeedUrl = validateWebSocketUrl(own(value, "posteFeedUrl"));
  if (!posteFeedUrl) return fail("posteFeedUrl");
  const vitrineUrl = validateHttpUrl(own(value, "vitrineUrl"));
  if (!vitrineUrl) return fail("vitrineUrl");
  const key = (name: keyof typeof QXP2_KEY_LENGTHS): string | null => {
    const raw = own(value, name);
    return typeof raw === "string" && base64Length(raw) === QXP2_KEY_LENGTHS[name] ? raw : null;
  };
  const guichetStatic = key("guichetStatic");
  if (!guichetStatic) return fail("guichetStatic");
  const posteStatic = key("posteStatic");
  if (!posteStatic) return fail("posteStatic");
  const checkpointKey = key("checkpointKey");
  if (!checkpointKey) return fail("checkpointKey");
  const logKey = key("logKey");
  if (!logKey) return fail("logKey");
  const hostName = (name: "issuer" | "origin"): string | null => {
    const raw = own(value, name);
    return typeof raw === "string" && HOST_NAME_RE.test(raw) ? raw : null;
  };
  const issuer = hostName("issuer");
  if (!issuer) return fail("issuer");
  const origin = hostName("origin");
  if (!origin) return fail("origin");
  const feedId = own(value, "feedId");
  if (typeof feedId !== "number" || !Number.isInteger(feedId) || feedId < 1 || feedId > 0xffffffff) {
    return fail("feedId");
  }
  const rawWitnesses = own(value, "witnesses");
  const rawThreshold = own(value, "witnessThreshold");
  let witnesses: string[] = [];
  if (rawWitnesses !== undefined) {
    if (!Array.isArray(rawWitnesses) || rawWitnesses.length > QXP2_MAX_WITNESSES) return fail("witnesses");
    const keys = rawWitnesses.filter((w): w is string => base64Length(w) === QXP2_WITNESS_KEY_LENGTH);
    if (keys.length !== rawWitnesses.length || new Set(keys).size !== keys.length) return fail("witnesses");
    witnesses = keys;
  }
  let witnessThreshold = 0;
  if (rawThreshold !== undefined) {
    if (typeof rawThreshold !== "number" || !Number.isInteger(rawThreshold) || rawThreshold < 0 || rawThreshold > witnesses.length) {
      return fail("witnessThreshold");
    }
    witnessThreshold = rawThreshold;
  }
  if (witnessThreshold < 1) return fail("witnessThreshold");
  const rawSigned = own(value, "signedConfig");
  if (rawSigned !== undefined && !isSignedConfig(rawSigned)) return fail("signedConfig");
  const tuning: Partial<Record<TuningField, number>> = {};
  for (const name of TUNING_FIELDS) {
    const raw = own(value, name);
    if (raw === undefined) continue;
    const { min, max } = QXP2_TUNING[name];
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < min || raw > max) return fail(name);
    tuning[name] = raw;
  }
  return {
    ...(typeof rawSigned === "string" ? { signedConfig: rawSigned } : {}),
    ...tuning,
    ...(witnesses.length ? { witnesses, witnessThreshold } : {}),
    enabled,
    guichetUrl,
    posteRpcUrl,
    posteFeedUrl,
    vitrineUrl,
    guichetStatic,
    posteStatic,
    checkpointKey,
    logKey,
    issuer,
    origin,
    feedId
  };
}

/** Validates a parsed runtime-config document. Never throws. */
export function validateRuntimeConfig(raw: unknown): RuntimeConfigValidation {
  const errors: string[] = [];
  const config: ValidatedRuntimeConfig = {};
  if (!isPlainObject(raw)) {
    return { usable: false, config, errors: ["document is not a JSON object"] };
  }

  const schema = own(raw, "schema");
  if (schema !== undefined) {
    if (typeof schema !== "number" || !Number.isInteger(schema) || schema < 1) {
      return { usable: false, config, errors: ["schema: not a positive integer"] };
    }
    if (schema > RUNTIME_CONFIG_SCHEMA) {
      return { usable: false, config, errors: [`schema ${schema} is newer than supported ${RUNTIME_CONFIG_SCHEMA}`] };
    }
    config.schema = schema;
  }

  const serverOrigin = own(raw, "serverOrigin");
  if (serverOrigin !== undefined) {
    const url = validateHttpUrl(serverOrigin);
    if (url === null) errors.push("serverOrigin: not an http(s) URL");
    else if (url) config.serverOrigin = url;
  }
  const latestVersion = own(raw, "latestVersion");
  if (latestVersion !== undefined) {
    if (typeof latestVersion !== "string" || latestVersion.length > MAX_VERSION_LENGTH) {
      errors.push("latestVersion: invalid");
    } else if (latestVersion === "" || VERSION_RE.test(latestVersion)) {
      config.latestVersion = latestVersion;
    } else {
      errors.push("latestVersion: not a version");
    }
  }
  const qxp2 = validateQxp2(own(raw, "qxp2"), errors);
  if (qxp2) config.qxp2 = qxp2;
  return { usable: true, config, errors };
}

/** Parses and validates the text of a runtime-config document. Never throws. */
export function parseRuntimeConfigText(text: string): RuntimeConfigValidation {
  if (text.length > MAX_RUNTIME_CONFIG_BYTES) {
    return { usable: false, config: {}, errors: ["document too large"] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { usable: false, config: {}, errors: ["document is not valid JSON"] };
  }
  return validateRuntimeConfig(parsed);
}
