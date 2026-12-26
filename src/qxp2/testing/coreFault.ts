/**
 * Two states of the core that need a server or the passing of time, from the
 * message `{ op: "fault", fault }` on: `session`, the session of the open
 * account has ended (its login is still known); `config`, a new client is
 * refused because of its signed configuration. Test only.
 */
import { QxpClient } from "../wasm/qxp_core_wasm.js";

let fault = "none";
self.addEventListener("message", (event: MessageEvent<{ op?: string; fault?: string }>) => {
  if (event.data.op === "fault") fault = event.data.fault ?? "none";
});

/** `method` answers through `instead` while `when` is the fault. */
function during(when: string, method: "isLoggedIn" | "setNetwork", instead: () => unknown): void {
  const real: unknown = Reflect.get(QxpClient.prototype, method);
  if (typeof real !== "function") throw new Error(method);
  Reflect.set(QxpClient.prototype, method, function (this: QxpClient, ...args: unknown[]): unknown {
    if (fault === when) return instead();
    const out: unknown = Reflect.apply(real, this, args);
    return out;
  });
}

during("session", "isLoggedIn", () => false);
// The first thing asked of a client the core has just made; here the core itself refuses a configuration.
during("config", "setNetwork", () => QxpClient.fromSignedConfig(new Uint8Array(1), null));
