/** Browser entry of the vault scenarios (bundled by `vault.browser.test.ts`). */
import { runVaultScenarios } from "./vaultScenarios";

declare global {
  interface Window {
    __vaultScenarios?: () => Promise<Record<string, string>>;
  }
}

window.__vaultScenarios = runVaultScenarios;
