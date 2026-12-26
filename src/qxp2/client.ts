/**
 * Page side of the qxp.2 worker: starts it, sends typed requests and routes
 * typed answers and pushes. The only module that talks to the worker.
 */

import workerUrl from "./qxp2.worker.ts?worker&url";
import { decodeWorkerMessage } from "./decode";
import { askKey } from "./keyQuestion";
import { shownAccount } from "./store/shown";
import {
  isOkResponse,
  type ArgsOf,
  type ErrorCode,
  type HeldKey,
  type Op,
  type ResultOf,
  type WorkerPush,
  type WorkerResponse
} from "./protocol";

/** A rejected operation; `code` is one of the closed `ErrorCode`s. */
export class Qxp2Error extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly held?: HeldKey
  ) {
    super(code);
    this.name = "Qxp2Error";
  }
}

export function errorCode(error: unknown): ErrorCode {
  return error instanceof Qxp2Error ? error.code : "internal";
}

type Settle = (response: WorkerResponse) => void;

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Settle>();
const pushListeners = new Set<(push: WorkerPush) => void>();
let failureListener: (() => void) | null = null;

function onMessage(event: MessageEvent<unknown>): void {
  const message = decodeWorkerMessage(event.data);
  if (!message) return;
  if ("push" in message) {
    for (const listener of pushListeners) listener(message);
    return;
  }
  const settle = pending.get(message.id);
  if (!settle) return;
  pending.delete(message.id);
  settle(message);
}

/** Sends one request; resolves with the result type of `op` only. */
function request<K extends Op>(op: K, args: ArgsOf<K>): Promise<ResultOf<K>> {
  const target = worker;
  if (!target) return Promise.reject(new Qxp2Error("notStarted"));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, (response) => {
      if (isOkResponse(response, op)) resolve(response.result);
      else reject(response.ok ? new Qxp2Error("internal") : new Qxp2Error(response.error.code, response.error.held));
    });
    target.postMessage({ ...args, id, op });
  });
}

/**
 * One request of the page. When the core refuses it because the key of a
 * verified contact changed, the user is asked, here and nowhere else, so
 * that no way of sending can forget it. A yes confirms the key the core
 * named, for its contact only, and the request goes again: another held
 * contact, or a key that changed meanwhile, asks again.
 */
export async function call<K extends Op>(op: K, args: ArgsOf<K>): Promise<ResultOf<K>> {
  for (;;) {
    try {
      return await request(op, args);
    } catch (error) {
      if (!(error instanceof Qxp2Error) || !error.held || !(await askKey(error.held))) throw error;
      // For the account that asked: the worker refuses it once another is shown.
      const account = "account" in args ? args.account : shownAccount();
      await request("contacts.confirmKey", { ...error.held, account }).catch((failure: unknown) => {
        if (errorCode(failure) !== "conflict") throw failure;
      });
    }
  }
}

export function onPush(listener: (push: WorkerPush) => void): () => void {
  pushListeners.add(listener);
  return () => pushListeners.delete(listener);
}

export function onWorkerFailure(listener: () => void): void {
  failureListener = listener;
}

let workerPolicy: TrustedTypePolicy | null = null;

/**
 * `new Worker()` is a Trusted Types sink: the worker URL goes through a
 * policy that only accepts the bundled worker (enforced in production by
 * `require-trusted-types-for 'script'`).
 */
function newWorker(): Worker {
  const options: WorkerOptions = { type: "module", name: "qxp2" };
  const factory = window.trustedTypes;
  if (!factory) return new Worker(workerUrl, options);
  workerPolicy ??= factory.createPolicy("qxp2-worker", {
    createScriptURL: (input: string) => {
      if (input !== workerUrl) throw new TypeError("unexpected worker URL");
      return input;
    }
  });
  // The constructor must receive the TrustedScriptURL object itself, which
  // TypeScript's DOM types do not list yet.
  const created: unknown = Reflect.construct(Worker, [workerPolicy.createScriptURL(workerUrl), options]);
  if (!(created instanceof Worker)) throw new TypeError("Worker");
  return created;
}

/**
 * Stops the worker for good (a release refused by the core: nothing of the
 * account may keep running). Pending calls reject; the vault was saved
 * after the last change.
 */
export function terminateWorker(): void {
  worker?.terminate();
  worker = null;
  for (const settle of pending.values()) settle({ id: 0, op: "snapshot", ok: false, error: { code: "notStarted" } });
  pending.clear();
}

/** Starts the worker once (idempotent); returns false when already started. */
export function startWorker(): boolean {
  if (worker) return false;
  worker = newWorker();
  worker.onmessage = onMessage;
  worker.onerror = () => failureListener?.();
  return true;
}

/**
 * The worker, for `new RTCRtpScriptTransform(worker, …)`: a call's frames
 * are encrypted there, next to its keys. `null` before the start.
 */
export function transformWorker(): Worker | null {
  return worker;
}
