/**
 * "Sign in with QxChat": what the authorization server sends the consent
 * pages and what they send back. Shapes and decoders only; the pages get
 * their data as props.
 *
 * The server's authorize endpoint sends the browser to
 * `/app/#/oauth/consent?req=<request_id>` or `/app/#/oauth/error?error=<code>`:
 * both sit after the `#`, so the web server never sees or logs them. Every
 * POST carries a `Qxp-Session-Proof` header made by the core over the method,
 * path and body; `ts` (unix seconds) bounds its replay.
 */
import { DecodeError } from "@/qxp2/decode";

export type Scope = "openid" | "profile";
export type Claim = "sub" | "name" | "picture" | "pronouns";
/** The profile fields a person can give an app, each one chosen on its own. */
export type ProfileClaim = Exclude<Claim, "sub">;
export const PROFILE_CLAIMS: readonly ProfileClaim[] = ["name", "picture", "pronouns"];

export type AuthorizeError = "unknown_client" | "bad_redirect" | "bad_request";

/** GET /oauth2/request/<request_id> */
export interface AuthRequest {
  readonly clientId: string;
  readonly clientName: string;
  /**
   * Where the app's redirect URI points, matched exactly by the server: its
   * host (`notes.example`, `127.0.0.1`, `[::1]`), or for an app scheme
   * without a host, the scheme itself (`com.example.notes`).
   */
  readonly redirectHost: string;
  readonly scopes: readonly Scope[];
  readonly expiresIn: number;
}

/** POST /oauth2/consent. `picture` is base64url PNG, JPEG or WebP, at most 60 KiB. */
export interface ConsentBody {
  readonly request_id: string;
  readonly approve: boolean;
  readonly claims: { readonly name?: string; readonly picture?: string; readonly pronouns?: string };
  readonly ts: number;
}

/** POST /oauth2/grants/revoke */
export interface RevokeBody {
  readonly grant_id: string;
  readonly ts: number;
}

/** One app the account signed in to (POST /oauth2/grants {ts}). */
export interface Grant {
  readonly grantId: string;
  readonly clientName: string;
  readonly claims: readonly Claim[];
  /** Days since 1970-01-01 UTC: the server keeps no finer time. */
  readonly createdDay: number;
  /** Weeks since 1970-01-01 UTC. */
  readonly lastUsedWeek: number;
}

type Fields = { readonly [key: string]: unknown };

function isFields(value: unknown): value is Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fields(value: unknown, path: string): Fields {
  if (!isFields(value)) throw new DecodeError(path);
  return value;
}

function text(o: Fields, key: string, path: string, max: number): string {
  const v = o[key];
  if (typeof v !== "string" || v.length === 0 || v.length > max) throw new DecodeError(`${path}.${key}`);
  return v;
}

function count(o: Fields, key: string, path: string): number {
  const v = o[key];
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) throw new DecodeError(`${path}.${key}`);
  return v;
}

function members<T extends string>(o: Fields, key: string, allowed: readonly T[], path: string): T[] {
  const v = o[key];
  if (!Array.isArray(v) || v.length > allowed.length) throw new DecodeError(`${path}.${key}`);
  return v.map((item, i) => {
    const found = allowed.find((a) => a === item);
    if (found === undefined) throw new DecodeError(`${path}.${key}[${i}]`);
    return found;
  });
}

const ID_RE = /^[A-Za-z0-9_-]{16,128}$/;
// A DNS name (or a reverse-DNS app scheme, same shape), or the IPv6
// loopback; no port, user info, path or scheme separator.
const HOST_RE = /^(?:(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*|\[::1\])$/;
const LOOPBACK = new Set(["127.0.0.1", "[::1]"]);

export function decodeAuthRequest(value: unknown): AuthRequest {
  const o = fields(value, "request");
  const clientId = text(o, "client_id", "request", 128);
  const redirectHost = text(o, "redirect_host", "request", 260);
  if (!HOST_RE.test(redirectHost)) throw new DecodeError("request.redirect_host");
  const scopes = members(o, "scopes", ["openid", "profile"] as const, "request");
  if (!scopes.includes("openid")) throw new DecodeError("request.scopes");
  return { clientId, clientName: text(o, "client_name", "request", 64), redirectHost, scopes, expiresIn: count(o, "expires_in", "request") };
}

/**
 * The reply to a consent: where to send the browser. It must point where the
 * consent page said (https on that host, loopback http, or the app's own
 * scheme), so a tampered reply cannot send the person somewhere they did not
 * agree to.
 */
export function decodeRedirect(value: unknown, request: AuthRequest): URL {
  const raw = text(fields(value, "consent"), "redirect_to", "consent", 4096);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new DecodeError("consent.redirect_to");
  }
  const scheme = url.protocol.slice(0, -1);
  const shown = request.redirectHost;
  const ok =
    url.username === "" &&
    url.password === "" &&
    ((scheme === "https" && url.hostname === shown) ||
      (scheme === "http" && LOOPBACK.has(url.hostname) && url.hostname === shown) ||
      (scheme.includes(".") && url.hostname === "" && scheme === shown));
  if (!ok) throw new DecodeError("consent.redirect_to");
  return url;
}

export function decodeGrants(value: unknown): Grant[] {
  const grants = fields(value, "reply").grants;
  if (!Array.isArray(grants) || grants.length > 1000) throw new DecodeError("reply.grants");
  return grants.map((item, i) => {
    const path = `grants[${i}]`;
    const o = fields(item, path);
    return {
      grantId: text(o, "grant_id", path, 128),
      clientName: text(o, "client_name", path, 64),
      claims: members(o, "claims", ["sub", "name", "picture", "pronouns"] as const, path),
      createdDay: count(o, "created_day", path),
      lastUsedWeek: count(o, "last_used_week", path),
    };
  });
}

export function decodeRevoked(value: unknown): boolean {
  const revoked = fields(value, "revoke").revoked;
  if (typeof revoked !== "boolean") throw new DecodeError("revoke.revoked");
  return revoked;
}

/** The `req` query of the consent route; anything malformed → null. */
export function requestIdOf(value: unknown): string | null {
  return typeof value === "string" && ID_RE.test(value) ? value : null;
}

/** The `error` query of the error route; an unknown code reads as a bad request. */
export function authorizeErrorOf(value: unknown): AuthorizeError {
  return value === "unknown_client" || value === "bad_redirect" ? value : "bad_request";
}
