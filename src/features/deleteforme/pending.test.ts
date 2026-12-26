// Delete for me: the core call waits until the undo snackbar closes without an undo.
// Run: bun test src/features/deleteforme/pending.test.ts
import { describe, expect, test } from "bun:test";
import { createPendingDeletes } from "./pending";

function setup(commit: (conversation: string, ids: string[]) => Promise<number> = async (_c, ids) => ids.length) {
  const calls: [string, string[]][] = [];
  const timers: (() => void)[] = [];
  const errors: string[] = [];
  const p = createPendingDeletes({
    account: () => null,
    commit: (c, ids) => {
      calls.push([c, ids]);
      return commit(c, ids);
    },
    onError: (e) => errors.push(String(e)),
    delayMs: 6000,
    schedule: (fn) => {
      timers.push(fn);
      return timers.length;
    },
    cancel: (handle) => {
      timers[handle - 1] = () => undefined;
    }
  });
  return { p, calls, timers, errors };
}

describe("pending deletes", () => {
  test("a message hides at once and the core is not called yet", () => {
    const { p, calls } = setup();
    p.start("c1", "m1");
    expect(p.hidden.has("m1")).toBe(true);
    expect(p.open.value).toBe(true);
    expect(calls).toEqual([]);
  });

  test("undo shows the message again and never calls the core", async () => {
    const { p, calls, timers } = setup();
    p.start("c1", "m1");
    p.undo();
    timers.forEach((t) => t());
    await p.settled();
    expect(p.hidden.has("m1")).toBe(false);
    expect(p.open.value).toBe(false);
    expect(calls).toEqual([]);
  });

  test("when the snackbar closes the core is called once with every message of the batch", async () => {
    const { p, calls, timers } = setup();
    p.start("c1", "m1");
    p.start("c1", "m2");
    timers.forEach((t) => t());
    await p.settled();
    expect(calls).toEqual([["c1", ["m1", "m2"]]]);
    expect(p.hidden.has("m1")).toBe(false);
    expect(p.open.value).toBe(false);
  });

  test("closing with the close button commits too", async () => {
    const { p, calls } = setup();
    p.start("c1", "m1");
    p.close();
    await p.settled();
    expect(calls).toEqual([["c1", ["m1"]]]);
  });

  test("a message of another conversation commits the earlier batch first", async () => {
    const { p, calls } = setup();
    p.start("c1", "m1");
    p.start("c2", "m9");
    await p.settled();
    expect(calls).toEqual([["c1", ["m1"]]]);
    expect(p.hidden.has("m9")).toBe(true);
  });

  test("a refusal shows the message again and reports the error", async () => {
    const { p, errors } = setup(async () => {
      throw new Error("notEditable");
    });
    p.start("c1", "m1");
    p.close();
    await p.settled();
    expect(p.hidden.has("m1")).toBe(false);
    expect(errors).toEqual(["Error: notEditable"]);
  });
});
