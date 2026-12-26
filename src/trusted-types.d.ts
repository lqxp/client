/**
 * The part of the Trusted Types API this app uses (not in TypeScript's DOM
 * library yet). Production enforces `require-trusted-types-for 'script'`.
 */
interface TrustedScriptURL {
  toJSON(): string;
}

interface TrustedTypePolicy {
  readonly name: string;
  createScriptURL(input: string): TrustedScriptURL;
}

interface TrustedTypePolicyOptions {
  createScriptURL?: (input: string) => string;
}

interface TrustedTypePolicyFactory {
  createPolicy(name: string, options: TrustedTypePolicyOptions): TrustedTypePolicy;
}

interface Window {
  readonly trustedTypes?: TrustedTypePolicyFactory;
}
