/** Rules of user-created channels the screens share. */

const B64URL = /^[A-Za-z0-9_-]+$/;

/** Most channels one account follows (the core's bound). */
export const MAX_FOLLOWED = 64;

/** The core's bounds on a channel's or a moderator's name and on a description, in UTF-8 bytes. */
export const MAX_NAME_BYTES = 64;
export const MAX_DESCRIPTION_BYTES = 1400;

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** Whether `text` is a channel link as the core writes it: `https://<server>/ch/#channel=<43 characters>`. */
export function isChannelLink(text: string): boolean {
  const hash = text.trim().split("/ch/#channel=")[1];
  return hash !== undefined && hash.length === 43 && B64URL.test(hash);
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

function toBase64Url(data: Uint8Array): string {
  return btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The id a moderator key has in the log: base64url of the SHA-256 of the key. */
export async function moderatorIdOf(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", fromBase64Url(key));
  return toBase64Url(new Uint8Array(digest));
}
