/**
 * A personal invitation to sign up, `https://<host>/app/signup#<token>`:
 * 32 bytes in base64url. Single use, so it stays in memory only: the link can
 * be opened again until an account was made with it.
 * The contact link (`#/join?invite=`, invite.ts) is another thing.
 */
import { ref } from "vue";

/** 43 characters; the last one carries four bits, so a cut or altered link shows. */
const TOKEN = "[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]";
const LINK_RE = new RegExp(`/signup/?#(${TOKEN})(?![A-Za-z0-9_-])`);
const TOKEN_RE = new RegExp(`^${TOKEN}$`);

/** The token of the invitation in hand, or "". */
export const signupInvite = ref("");
/** What the link that opened this page held, until the sign-up pages have said so. */
export const signupLink = ref<"" | "good" | "bad">("");

/** The token in a pasted link, a message around one, or the token alone; "" when there is none. */
export function readSignupInvite(text: string): string {
  const typed = text.trim();
  return TOKEN_RE.test(typed) ? typed : (LINK_RE.exec(typed)?.[1] ?? "");
}

export const inviteBytes = (token: string): Uint8Array | null =>
  token ? Uint8Array.from(atob(`${token.replace(/-/g, "+").replace(/_/g, "/")}=`), (c) => c.charCodeAt(0)) : null;

/** Not for now: the person has an account here. */
export const dropSignupInvite = (): void => {
  signupInvite.value = signupLink.value = "";
};

/** The page was opened by an invitation link: kept here, taken out of the address bar and of the history. */
export function takeSignupLink(): void {
  const { pathname, hash } = window.location;
  const app = /^(.*\/)signup\/?$/.exec(pathname)?.[1];
  if (app === undefined) return;
  signupInvite.value = readSignupInvite(`/signup${hash}`);
  signupLink.value = signupInvite.value ? "good" : "bad";
  window.history.replaceState(null, "", app);
}
