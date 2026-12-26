/**
 * A server that accepts every log-in, without one: the client the worker
 * logs in then holds the session of the core's `alice.state`, as the real
 * exchange replaces the login and the session of the client it runs on. One
 * that ran a log-in before is told to the harness: `{ reused: true }` among
 * what the page is sent. Test only.
 */
import { QxpClient } from "../wasm/qxp_core_wasm.js";
import aliceState from "./fixtures/alice.state?url";

let config = "";
self.addEventListener("message", (event: MessageEvent<{ op?: string; config?: unknown }>) => {
  if (event.data.op === "init") config = JSON.stringify(event.data.config);
});

const used = new WeakSet<QxpClient>();

async function accept(this: QxpClient): Promise<void> {
  if (used.has(this)) self.postMessage({ snapshot: { reused: true } });
  used.add(this);
  const state = new Uint8Array(await (await fetch(aliceState)).arrayBuffer());
  const session = new QxpClient(config, state);
  const mine: unknown = Reflect.get(this, "__wbg_ptr");
  const theirs: unknown = Reflect.get(session, "__wbg_ptr");
  Reflect.set(this, "__wbg_ptr", theirs);
  Reflect.set(session, "__wbg_ptr", mine);
  session.free();
}

QxpClient.prototype.login = accept;
QxpClient.prototype.register = accept;
QxpClient.prototype.recoveryLogin = accept;
