/**
 * Code for the "Sign in with QxChat" guide: authorization code with PKCE
 * (S256) and DPoP-bound tokens. Code is not translated; the prose around it
 * is. `{issuer}`, `{client}` and `{redirect}` are filled in per app.
 */
export type DocLanguage = "rust" | "typescript" | "kotlin";

/** The docs' pages, grouped as the sidebar shows them. */
export const DOC_GROUPS = {
  start: ["overview", "signin", "botQuickstart"],
  reference: ["tokens", "botApi", "errors"],
} as const;
export type DocPage = (typeof DOC_GROUPS)[keyof typeof DOC_GROUPS][number];
export const DOC_PAGES: readonly DocPage[] = ["signin", "botQuickstart", "tokens", "botApi"];
export type DocStep = "authorize" | "token";

export const DOC_LANGUAGES: readonly { readonly id: DocLanguage; readonly label: string }[] = [
  { id: "rust", label: "Rust" },
  { id: "typescript", label: "TypeScript" },
  { id: "kotlin", label: "Kotlin" },
];

const SAMPLES: Readonly<Record<DocLanguage, Record<DocStep, string>>> = {
  rust: {
    authorize: `use openidconnect::core::{CoreClient, CoreProviderMetadata, CoreResponseType};
use openidconnect::{AuthenticationFlow, ClientId, CsrfToken, IssuerUrl, Nonce,
    PkceCodeChallenge, RedirectUrl, Scope};

let http = reqwest::Client::new();
let metadata = CoreProviderMetadata::discover_async(
    IssuerUrl::new("{issuer}".into())?, &http).await?;
let client = CoreClient::from_provider_metadata(
        metadata, ClientId::new("{client}".into()), None)
    .set_redirect_uri(RedirectUrl::new("{redirect}".into())?);

// Keep the verifier, the state and the nonce for the callback.
let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
let (url, state, nonce) = client
    .authorize_url(AuthenticationFlow::<CoreResponseType>::AuthorizationCode,
        CsrfToken::new_random, Nonce::new_random)
    .add_scope(Scope::new("profile".into()))
    .set_pkce_challenge(challenge)
    .url();`,
    token: `// \`dpop_key\` is a P-256 key that never leaves this device. Each proof
// is a JWT it signs over the method and URL; the tokens only work
// together with that key (RFC 9449).
let proof = dpop_key.proof("POST", "{issuer}/oauth2/token", None)?;
let tokens: serde_json::Value = http
    .post("{issuer}/oauth2/token")
    .header("DPoP", proof)
    .form(&[
        ("grant_type", "authorization_code"),
        ("code", code.as_str()),
        ("redirect_uri", "{redirect}"),
        ("client_id", "{client}"),
        ("code_verifier", verifier.secret().as_str()),
    ])
    .send().await?
    .error_for_status()?
    .json().await?;
// Check the ID token against {issuer}/oauth2/jwks and the nonce you kept.`,
  },
  typescript: {
    authorize: `import * as oauth from "oauth4webapi";

const issuer = new URL("{issuer}");
const as = await oauth.processDiscoveryResponse(issuer, await oauth.discoveryRequest(issuer));
const client: oauth.Client = { client_id: "{client}" };

// Keep the verifier and the nonce for the callback.
const verifier = oauth.generateRandomCodeVerifier();
const nonce = oauth.generateRandomNonce();
const url = new URL(as.authorization_endpoint!);
url.search = new URLSearchParams({
  client_id: client.client_id,
  redirect_uri: "{redirect}",
  response_type: "code",
  scope: "openid profile",
  code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
  code_challenge_method: "S256",
  nonce,
}).toString();
location.assign(url);`,
    token: `// A non-extractable key in this browser: the tokens are bound to it.
const DPoP = oauth.DPoP(client, await oauth.generateKeyPair("ES256"));

const params = oauth.validateAuthResponse(as, client, new URL(location.href));
const response = await oauth.authorizationCodeGrantRequest(
  as, client, oauth.None(), params, "{redirect}", verifier, { DPoP },
);
// Checks the ID token signature (JWKS), the issuer, the audience and the nonce.
const tokens = await oauth.processAuthorizationCodeResponse(as, client, response, {
  expectedNonce: nonce,
  requireIdToken: true,
});
const { sub } = oauth.getValidatedIdTokenClaims(tokens)!;`,
  },
  kotlin: {
    authorize: `import android.content.Intent
import android.net.Uri
import com.nimbusds.oauth2.sdk.*
import com.nimbusds.oauth2.sdk.id.*
import com.nimbusds.oauth2.sdk.pkce.*
import com.nimbusds.openid.connect.sdk.*
import java.net.URI

// Keep the verifier, the state and the nonce for the callback.
val verifier = CodeVerifier()
val request = AuthenticationRequest.Builder(
        ResponseType.CODE, Scope("openid", "profile"),
        ClientID("{client}"), URI("{redirect}"))
    .endpointURI(URI("{issuer}/oauth2/authorize"))
    .state(State())
    .nonce(Nonce())
    .codeChallenge(verifier, CodeChallengeMethod.S256)
    .build()

startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(request.toURI().toString())))`,
    token: `import com.nimbusds.jose.JWSAlgorithm
import com.nimbusds.jose.jwk.gen.ECKeyGenerator
import com.nimbusds.jose.jwk.Curve
import com.nimbusds.oauth2.sdk.dpop.DefaultDPoPProofFactory

// Generate once and keep it in the Android Keystore in a real app.
val dpopKey = ECKeyGenerator(Curve.P_256).generate()
val dpop = DefaultDPoPProofFactory(dpopKey, JWSAlgorithm.ES256)

val grant = AuthorizationCodeGrant(code, URI("{redirect}"), verifier)
val http = TokenRequest(URI("{issuer}/oauth2/token"), ClientID("{client}"), grant)
    .toHTTPRequest()
http.dPoP = dpop.createDPoPJWT(http.method.name, http.uri)

val tokens = OIDCTokenResponseParser.parse(http.send()).toSuccessResponse()
// Check the ID token with IDTokenValidator against {issuer}/oauth2/jwks.`,
  },
};

export function docSample(language: DocLanguage, step: DocStep, values: { issuer: string; client: string; redirect: string }): string {
  return SAMPLES[language][step].replaceAll("{issuer}", values.issuer).replaceAll("{client}", values.client).replaceAll("{redirect}", values.redirect);
}
