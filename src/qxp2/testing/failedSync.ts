/**
 * A call that fails after the core has moved on, without a server: from the
 * message `{ op: "fail", call }` on, `call` throws and the core says it has
 * unsaved changes. The first state written after such a failure is told to the
 * harness as `{ savedAfter: call }`. Test only.
 */
import { QxpClient } from "../wasm/qxp_core_wasm.js";

let failing = "";
let failed = false;
self.addEventListener("message", (event: MessageEvent<{ op?: string; call?: string }>) => {
  if (event.data.op === "fail") failing = event.data.call ?? "";
});

/** `method` answers through `instead` while the failing call is one of `when`. */
function during(when: readonly string[], method: string, instead: (...args: unknown[]) => unknown): void {
  const real: unknown = Reflect.get(QxpClient.prototype, method);
  if (typeof real !== "function") throw new Error(method);
  Reflect.set(QxpClient.prototype, method, function (this: QxpClient, ...args: unknown[]): unknown {
    if (when.includes(failing)) return instead(...args);
    const out: unknown = Reflect.apply(real, this, args);
    return out;
  });
}
const fails = (): Promise<never> => {
  failed = true;
  return Promise.reject(new Error("refused by the test"));
};
const ok = (): Promise<void> => Promise.resolve();

for (const call of ["createInvite", "connectFeed", "waitFeed"]) during([call], call, fails);
// The call loop goes straight on after a failure: it fails once, then the call is over.
let synced = false;
during(["syncCall"], "syncCall", () => {
  if (synced) {
    failed = false;
    return Promise.resolve("ended");
  }
  synced = true;
  return fails();
});
// Maintenance saves too: a state written after it says nothing about the failed call.
during(["createInvite", "connectFeed", "waitFeed", "syncCall"], "maintenance", () => {
  failed = false;
  return Promise.resolve();
});
during(["createInvite", "connectFeed", "waitFeed", "syncCall"], "isDirty", () => true);
// The feed loop stands still where it is not what is being tried.
during(["createInvite", "syncCall"], "feedSplitView", () => true);
during(["waitFeed"], "connectFeed", ok);
during(["waitFeed"], "closeFeed", ok);
during(["waitFeed"], "feedConnected", () => true);
during(["syncCall"], "startCall", () => Promise.resolve("a".repeat(43)));
during(["syncCall"], "connectCall", ok);
during(["syncCall"], "callFrames", () => ({ takeStatements: () => [], free: () => undefined }));

const put: unknown = Reflect.get(IDBObjectStore.prototype, "put");
if (typeof put !== "function") throw new Error("put");
Reflect.set(IDBObjectStore.prototype, "put", function (this: IDBObjectStore, ...args: unknown[]): unknown {
  if (failed && this.name === "state") {
    failed = false;
    self.postMessage({ snapshot: { savedAfter: failing } });
  }
  const out: unknown = Reflect.apply(put, this, args);
  return out;
});
