/** The developer portal: apps registered for "Sign in with QxChat". */

export type ClientType = "public" | "confidential";
/** ID token signature: RS256 for the libraries everyone has, ML-DSA-65 for clients that verify post-quantum signatures. */
export type SignatureAlg = "RS256" | "ML-DSA-65";
/** Active users, as the server counts them: a bucket, never a number or a name. */
export type UserBucket = "<10" | "10-99" | "100-999" | "1000-9999" | "10000+";
export const USER_BUCKET_KEYS: Readonly<Record<UserBucket, string>> = {
  "<10": "lt10",
  "10-99": "lt100",
  "100-999": "lt1000",
  "1000-9999": "lt10000",
  "10000+": "many",
};

export type PortalPage = "home" | "apps" | "bots" | "docs";
export type AppTab = "general" | "signin" | "bot" | "keys" | "danger";
export const APP_TABS: readonly AppTab[] = ["general", "signin", "bot", "keys", "danger"];

/** A secret of the app, as the portal lists it: never the secret, only its last characters. */
export interface AppKey {
  readonly id: string;
  readonly kind: "clientSecret" | "registration" | "botToken";
  readonly end: string;
  /** Days since 1970-01-01 UTC. */
  readonly createdDay: number;
}

/** The bot that belongs to an app, if any. */
export interface AppBot {
  readonly id: string;
  readonly name: string;
  readonly handle: string;
  readonly avatarSrc: string;
  readonly certified: boolean;
  readonly places: number;
}

export interface DevApp {
  readonly id: string;
  readonly name: string;
  readonly iconSrc: string;
  readonly description: string;
  readonly clientId: string;
  readonly signIn: boolean;
  readonly type: ClientType;
  readonly alg: SignatureAlg;
  readonly redirects: readonly string[];
  readonly profile: boolean;
  readonly users: UserBucket;
  readonly privacyUrl: string;
  readonly termsUrl: string;
  /** Days since 1970-01-01 UTC. */
  readonly createdDay: number;
  readonly bot: AppBot | null;
  readonly keys: readonly AppKey[];
}

/** Places a bot invite link may be used in. */
export type InviteScope = "group" | "channel" | "ker";
export const INVITE_SCOPES: readonly InviteScope[] = ["group", "channel", "ker"];
export type InviteExpiry = "h1" | "h24" | "d7";
/** How long a rotated secret keeps working. */
export type Grace = "now" | InviteExpiry;

/**
 * The bot invite link. Everything after the `#` stays in the browser: the
 * single-use key, the places and the permissions, so no server log or
 * referrer ever carries them.
 */
export function inviteLink(origin: string, botId: string, key: string, scopes: readonly InviteScope[], permissions: readonly string[], expiry: InviteExpiry, singleUse: boolean): string {
  const q = new URLSearchParams({ k: key, places: scopes.join(","), can: permissions.join(","), exp: expiry });
  if (singleUse) q.set("once", "1");
  return `${origin}/app/#/bot/${encodeURIComponent(botId)}?${q.toString()}`;
}

export type RedirectProblem = "invalid" | "fragment" | "wildcard" | "userinfo" | "http" | "scheme";

const LOOPBACK = new Set(["127.0.0.1", "[::1]"]);
// A private-use scheme must be a reverse domain name (RFC 8252 §7.1): com.example.app
const APP_SCHEME_RE = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+:$/;

/**
 * Why a redirect URI cannot be registered, or null. The server matches it
 * exactly, so anything a wildcard or a fragment could widen is refused:
 * https, plain http only on the loopback address, or the app's own
 * reverse-DNS scheme.
 */
export function redirectProblem(raw: string): RedirectProblem | null {
  if (raw.includes("*")) return "wildcard";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "invalid";
  }
  if (raw.includes("#")) return "fragment";
  if (url.username || url.password) return "userinfo";
  if (url.protocol === "https:") return url.hostname ? null : "invalid";
  if (url.protocol === "http:") return LOOPBACK.has(url.hostname) ? null : "http";
  return APP_SCHEME_RE.test(url.protocol) ? null : "scheme";
}
