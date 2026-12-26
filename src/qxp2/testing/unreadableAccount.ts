/** The account of the core's `p2/alice.state` fixture in a real vault, its real worker, and the damage done to it on disk. */

import init, { QxpClient } from "../wasm/qxp_core_wasm.js";
import { conversationId } from "../decode";
import { VAULT_DB } from "../vault";
import { OpenAccount, VaultStore } from "../vaultStore";

/** Only stored bytes are damaged, never the device key: `flip` a bit rot, `newer` a format of a later version. */
export type Damage = "none" | "flip" | "newer";

export interface Setup {
  config: string;
  state: number[];
  page: number[];
  conversation: string;
  damage: { state: Damage; page: Damage };
  passphrase: string | null;
  /** Bit rot in the passphrase's wrap, with an erasure asked after five wrong ones. */
  wrap?: Damage;
  /** The key slot as a later version of the app may write it. */
  slot?: "newer";
  /** What the browser refuses the worker (`faulty.worker.ts`), from its start; a step `fault` changes it. */
  fault?: Fault;
  /** A second account of this browser, not the current one: `empty`, never logged in; `refused`, one the core does not open with this configuration. */
  other?: "empty" | "refused";
  /** This many more accounts of this browser, all empty. */
  more?: number;
}

export type Fault = "none" | "read" | "full" | "registry" | "state" | "session" | "config";

/**
 * Requests sent to the worker in order, after `init`. Five are for the
 * harness and have no answer: `fail` (`failedSync.ts`), `fault` (what storage refuses from now on),
 * `call` (this device is in a call, `runningCall.ts`), `saved` (waits, 10 s at
 * most, until every account has a saved state) and `wait` (`ms`).
 */
export type Step = { op: string } & Record<string, unknown>;

export interface Outcome {
  /** The answer to `init`, then to each step. */
  answers: { ok: boolean; result?: unknown; error?: unknown; /** Snapshots pushed to the page before this answer. */ pushed: unknown[] }[];
  account: string;
  other: string | null;
  before: Record<string, string[]>;
  after: Record<string, string[]>;
  /** Every snapshot the last worker pushed, those between two answers too. */
  seen: unknown[];
}

/** Keys of each store with the length and first bytes of each value: any change of a record shows. */
export async function stored(): Promise<Record<string, string[]>> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(VAULT_DB);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("open failed"));
  });
  const names = Array.from(db.objectStoreNames);
  const tx = db.transaction(names, "readonly");
  const out: Record<string, string[]> = {};
  await Promise.all(
    names.map(async (name) => {
      const [keys, values] = await Promise.all([asked(tx.objectStore(name).getAllKeys()), asked<unknown[]>(tx.objectStore(name).getAll())]);
      out[name] = keys.map((key, i) => {
        const value = values[i];
        const name = typeof key === "string" ? key : JSON.stringify(key);
        return value instanceof Uint8Array ? `${name}=${value.length}:${Array.from(value.slice(0, 40)).join(".")}` : name;
      });
    })
  );
  db.close();
  return out;
}

function asked<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("request failed"));
  });
}

function damaged(sealed: Uint8Array, how: Damage): Uint8Array {
  const out = new Uint8Array(sealed);
  if (how === "newer") out[0] = 9;
  if (how === "flip") out[out.length - 1] = (out[out.length - 1] ?? 0) ^ 1;
  return out;
}

async function seedOther(store: VaultStore, setup: Setup): Promise<string | null> {
  if (!setup.other) return null;
  await init();
  const config: unknown = JSON.parse(setup.config);
  const client = new QxpClient(JSON.stringify(setup.other === "refused" ? Object.assign({}, config, { feedId: 77 }) : config), undefined);
  const account = await OpenAccount.create(store);
  await account.save({ coreState: client.exportState(), savedAtMs: Date.now(), label: "bob" });
  client.free();
  return account.id;
}

async function seed(setup: Setup): Promise<{ account: string; other: string | null }> {
  await asked(indexedDB.deleteDatabase(VAULT_DB));
  const store = await VaultStore.open();
  const other = await seedOther(store, setup);
  for (let i = 0; i < (setup.more ?? 0); i++) (await OpenAccount.create(store)).close();
  const account = await OpenAccount.create(store);
  const conversation = conversationId(setup.conversation);
  const contents = { coreState: new Uint8Array(setup.state), savedAtMs: Date.now(), label: "alice" };
  await account.save(contents, [{ conversation, index: 0, bytes: new Uint8Array(setup.page) }]);
  if (setup.passphrase !== null) await account.setPassphrase(contents, setup.passphrase);
  if (setup.wrap === "flip") {
    await account.setMaxFailures(5);
    const slot = await store.slot(account.id);
    if (slot.mode !== "sealed") throw new Error("not sealed");
    await store.write(account.id, { ...slot, wraps: slot.wraps.map((w) => ({ ...w, sealed: damaged(w.sealed, "flip") })) }, null);
  }
  if (setup.slot === "newer") {
    const slot = { ...(await store.slot(account.id)) };
    Reflect.set(slot, "v", 2);
    await store.write(account.id, slot, null);
  }
  const state = await store.sealedState(account.id);
  const page = (await store.sealedPages(account.id))[0]?.sealed;
  if (!state || !page) throw new Error("nothing sealed");
  await store.writeState(account.id, damaged(state, setup.damage.state), [{ conversation, index: 0, sealed: damaged(page, setup.damage.page) }]);
  account.close();
  store.close();
  return { account: account.id, other };
}

/** Every account has a saved state, or 10 s have passed (the test then shows what is missing). */
async function saved(): Promise<void> {
  for (let tries = 0; tries < 100; tries++) {
    const now = await stored();
    if (now["state"]?.length === now["keys"]?.length) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Writes the account, then `runs` times: starts the worker, sends `init` and `steps`, stops it (a reload). */
export async function openDamaged(setup: Setup, steps: Step[], runs = 1): Promise<Outcome> {
  const { account, other } = await seed(setup);
  const names = new Map<unknown, string | null>([["$account", account], ["$other", other]]);
  const before = await stored();
  let answers: Outcome["answers"] = [];
  const seen: unknown[] = [];
  for (let run = 0; run < runs; run++) {
    const worker = setup.fault
      ? new Worker(new URL("./faulty.worker.ts", import.meta.url), { type: "module", name: setup.fault })
      : new Worker(new URL("../qxp2.worker.ts", import.meta.url), { type: "module" });
    const waiting = new Map<number, (answer: Outcome["answers"][number]) => void>();
    let pushed: unknown[] = [];
    worker.onmessage = (event: MessageEvent<{ id?: number; ok: boolean; result?: unknown; error?: unknown; snapshot?: unknown }>) => {
      if (event.data.id !== undefined) waiting.get(event.data.id)?.({ ...event.data, pushed });
      else if (event.data.snapshot) {
        pushed.push(event.data.snapshot);
        seen.push(event.data.snapshot);
      }
    };
    answers = [];
    const all: Step[] = [{ op: "init", config: JSON.parse(setup.config), signedConfig: null }, ...steps];
    for (const [id, step] of all.entries()) {
      if (step.op === "saved") {
        await saved();
        continue;
      }
      if (step.op === "wait") {
        await new Promise((resolve) => setTimeout(resolve, Number(step["ms"])));
        continue;
      }
      if (step.op === "fault" || step.op === "call" || step.op === "fail") {
        worker.postMessage(step);
        continue;
      }
      pushed = [];
      const answer = await new Promise<Outcome["answers"][number]>((resolve, reject) => {
        waiting.set(id, resolve);
        worker.onerror = (event) => reject(new Error(`worker: ${event.message}`));
        worker.postMessage({ id, ...step, ...(names.has(step["account"]) ? { account: names.get(step["account"]) } : {}) });
      });
      answers.push(answer);
    }
    worker.terminate();
    // The lock of the terminated worker is released by the browser, not at once.
    await navigator.locks.request("qxp2-client", () => undefined);
  }
  return { answers, account, other, before, after: await stored(), seen };
}
