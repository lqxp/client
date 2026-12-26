/**
 * A browser that refuses its storage to the worker, chosen by the worker's
 * name, then by a message `{ op: "fault", fault }`: `read`, the messages
 * cannot be read this time; `full`, no room for any write; `registry`, the
 * list of accounts cannot be written; `state`, no state can be. Test only.
 */
let fault = self.name;
self.addEventListener("message", (event: MessageEvent<{ op?: string; fault?: string }>) => {
  if (event.data.op === "fault") fault = event.data.fault ?? "none";
});

const REFUSED: Readonly<Record<string, string>> = { registry: "meta", state: "state" };

/** `method` of every store throws `name` while `when` holds. */
function refuse(method: "put" | "getAll", name: string, when: (store: string) => boolean): void {
  const real: unknown = Reflect.get(IDBObjectStore.prototype, method);
  if (typeof real !== "function") throw new Error(method);
  Reflect.set(IDBObjectStore.prototype, method, function (this: IDBObjectStore, ...args: unknown[]): unknown {
    if (when(this.name)) throw new DOMException("refused by the test", name);
    const out: unknown = Reflect.apply(real, this, args);
    return out;
  });
}

refuse("put", "QuotaExceededError", (store) => fault === "full" || REFUSED[fault] === store);
refuse("getAll", "UnknownError", () => fault === "read");

export {};
