/**
 * A call this device is in, without a relay: from the message `{ op: "call" }`
 * on, the core lists one, and one that still rings. Hanging one up is told to
 * the harness among what the page is sent. Test only.
 */
import { QxpClient } from "../wasm/qxp_core_wasm.js";

let calls: { call: string; state: { state: string } }[] = [];
self.addEventListener("message", (event: MessageEvent<{ op?: string }>) => {
  if (event.data.op === "call") calls = [{ call: "joined", state: { state: "active" } }, { call: "ringing", state: { state: "ringing" } }];
});

Reflect.set(QxpClient.prototype, "callList", () => calls);
Reflect.set(QxpClient.prototype, "hangUp", (call: string) => {
  calls = calls.filter((c) => c.call !== call);
  self.postMessage({ snapshot: { hungUp: call } });
  return Promise.resolve();
});
