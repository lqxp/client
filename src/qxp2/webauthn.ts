/**
 * Security keys and passkeys for the vault: WebAuthn with
 * the PRF extension. The authenticator computes a secret from a salt kept
 * in the vault; the worker derives the key-encryption key from it (HKDF)
 * and unwraps the vault's data key. Nothing that opens the vault is stored.
 *
 * Runs on the page (WebAuthn is not available in workers). The relying
 * party is this origin's host; the user handle is random and says nothing
 * about the account.
 */

import type { WebAuthnParams } from "./protocol";

export class WebAuthnError extends Error {
  constructor(readonly reason: "unsupported" | "noPrf" | "cancelled") {
    super(`webauthn: ${reason}`);
    this.name = "WebAuthnError";
  }
}

export function webauthnAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function" && typeof navigator.credentials?.create === "function";
}

function prfFirst(credential: PublicKeyCredential): Uint8Array | null {
  const first = credential.getClientExtensionResults().prf?.results?.first;
  if (first === undefined) return null;
  const bytes = first instanceof ArrayBuffer ? new Uint8Array(first) : new Uint8Array(first.buffer, first.byteOffset, first.byteLength);
  return bytes.length >= 32 ? new Uint8Array(bytes) : null;
}

function rawId(credential: PublicKeyCredential): Uint8Array {
  return new Uint8Array(credential.rawId);
}

async function getCredential(options: CredentialRequestOptions): Promise<PublicKeyCredential> {
  let credential: Credential | null;
  try {
    credential = await navigator.credentials.get(options);
  } catch {
    throw new WebAuthnError("cancelled");
  }
  if (!(credential instanceof PublicKeyCredential)) throw new WebAuthnError("cancelled");
  return credential;
}

/**
 * The PRF output of the credential in `params` (asks the user to touch the
 * key). `preferred`, so that a key registered before a check of the user was
 * required still opens its vault.
 */
export async function webauthnSecret(params: WebAuthnParams, userVerification: UserVerificationRequirement = "preferred"): Promise<Uint8Array> {
  if (!webauthnAvailable()) throw new WebAuthnError("unsupported");
  const credential = await getCredential({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: window.location.hostname,
      allowCredentials: [{ type: "public-key", id: new Uint8Array(params.credentialId) }],
      userVerification,
      timeout: 120_000,
      extensions: { prf: { eval: { first: new Uint8Array(params.prfSalt) } } }
    }
  });
  const secret = prfFirst(credential);
  if (!secret) throw new WebAuthnError("noPrf");
  return secret;
}

export interface NewPasskey {
  credentialId: Uint8Array;
  prfSalt: Uint8Array;
  secret: Uint8Array;
}

/**
 * Creates a credential with the PRF extension and evaluates it once. The
 * authenticator must check its user (Face ID, a fingerprint, its PIN):
 * having the phone in hand is not enough. Call it straight from a click:
 * Safari wants one.
 */
export async function webauthnCreate(accountName: string): Promise<NewPasskey> {
  if (!webauthnAvailable()) throw new WebAuthnError("unsupported");
  const prfSalt = crypto.getRandomValues(new Uint8Array(32));
  let created: Credential | null;
  try {
    created = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { id: window.location.hostname, name: "QxChat" },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: accountName.slice(0, 64) || "QxChat", displayName: "QxChat" },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 }
        ],
        authenticatorSelection: { userVerification: "required", residentKey: "discouraged" },
        timeout: 120_000,
        attestation: "none",
        extensions: { prf: { eval: { first: prfSalt } } }
      }
    });
  } catch {
    throw new WebAuthnError("cancelled");
  }
  if (!(created instanceof PublicKeyCredential)) throw new WebAuthnError("cancelled");
  const enabled = created.getClientExtensionResults().prf?.enabled;
  if (enabled === false) throw new WebAuthnError("noPrf");
  const credentialId = rawId(created);
  // Some authenticators only evaluate the PRF on an assertion.
  const secret = prfFirst(created) ?? (await webauthnSecret({ credentialId, prfSalt }, "required"));
  return { credentialId, prfSalt, secret };
}
