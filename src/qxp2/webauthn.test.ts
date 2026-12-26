import { afterEach, expect, test } from "bun:test";
import { webauthnCreate, webauthnSecret } from "./webauthn";

const saved = { window: Reflect.get(globalThis, "window"), credentials: Reflect.get(navigator, "credentials"), type: Reflect.get(globalThis, "PublicKeyCredential") };
afterEach(() => {
  Reflect.set(globalThis, "window", saved.window);
  Reflect.set(globalThis, "PublicKeyCredential", saved.type);
  Object.defineProperty(navigator, "credentials", { value: saved.credentials, configurable: true });
});

/** An authenticator that evaluates the PRF on an assertion only; keeps what it was asked. */
function fakeAuthenticator() {
  class FakeCredential {
    rawId = new Uint8Array([1, 2, 3]).buffer;
    constructor(private readonly results: object) {}
    getClientExtensionResults() {
      return this.results;
    }
  }
  const asked: { create: CredentialCreationOptions[]; get: CredentialRequestOptions[] } = { create: [], get: [] };
  Reflect.set(globalThis, "PublicKeyCredential", FakeCredential);
  Reflect.set(globalThis, "window", { PublicKeyCredential: FakeCredential, location: { hostname: "localhost" } });
  const credentials = {
    create: async (options: CredentialCreationOptions) => {
      asked.create.push(options);
      return new FakeCredential({ prf: { enabled: true } });
    },
    get: async (options: CredentialRequestOptions) => {
      asked.get.push(options);
      return new FakeCredential({ prf: { results: { first: new Uint8Array(32).fill(7).buffer } } });
    }
  };
  Object.defineProperty(navigator, "credentials", { value: credentials, configurable: true });
  return asked;
}

test("a new passkey must check its user; an older one still opens its vault", async () => {
  const asked = fakeAuthenticator();
  const { credentialId, prfSalt, secret } = await webauthnCreate("erin");
  expect(secret).toEqual(new Uint8Array(32).fill(7));
  expect(asked.create[0]?.publicKey?.authenticatorSelection?.userVerification).toBe("required");
  expect(asked.get[0]?.publicKey?.userVerification).toBe("required");
  await webauthnSecret({ credentialId, prfSalt });
  expect(asked.get[1]?.publicKey?.userVerification).toBe("preferred");
});
