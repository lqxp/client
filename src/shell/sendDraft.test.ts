// The send queue behind the composer. Run: bun test src/shell/sendDraft.test.ts
import { describe, expect, test } from "bun:test";
import { MAX_QUEUED, sendQueue } from "./sendDraft";

/** Where a text was typed. */
const typedIn = (draft = "") => ({ draft });

/** A send that resolves (or fails) when the test says so. */
function gate(): { send: () => Promise<void>; open: () => void; fail: (error: Error) => void } {
  let open = (): void => {};
  let fail = (_error: Error): void => {};
  const done = new Promise<void>((resolve, reject) => {
    open = resolve;
    fail = reject;
  });
  return { send: () => done, open, fail };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("sendQueue", () => {
  test("sends one at a time, in the order entered, without waiting for the network", async () => {
    const chat = typedIn();
    const order: string[] = [];
    const gates = ["m1", "m2", "m3"].map((text) => ({ text, ...gate() }));
    const queue = sendQueue(() => {});
    for (const g of gates) expect(queue.push(chat, g.text, () => (order.push(g.text), g.send()))).toBe(true);
    await settle();
    expect(order).toEqual(["m1"]);
    expect(queue.waiting.value).toBe(3);
    gates[0]?.open();
    await settle();
    expect(order).toEqual(["m1", "m2"]);
    gates[1]?.open();
    gates[2]?.open();
    await settle();
    await settle();
    expect(order).toEqual(["m1", "m2", "m3"]);
    expect(queue.waiting.value).toBe(0);
  });

  test("never touches what is typed while a send is pending", async () => {
    const chat = typedIn();
    const slow = gate();
    const queue = sendQueue(() => {});
    queue.push(chat, "m0009", slow.send);
    chat.draft = "m0010 half typ";
    slow.open();
    await settle();
    expect(chat.draft).toBe("m0010 half typ");
  });

  test("a failure stops the queue and puts its texts back in front of the field, in order", async () => {
    const chat = typedIn();
    const errors: unknown[] = [];
    const first = gate();
    const sent: string[] = [];
    const queue = sendQueue((error) => errors.push(error));
    queue.push(chat, "one", first.send);
    queue.push(chat, "two", async () => void sent.push("two"));
    queue.push(chat, "three", async () => void sent.push("three"));
    chat.draft = "typed since";
    first.fail(new Error("quota"));
    await settle();
    expect(sent).toEqual([]);
    expect(chat.draft).toBe("one\ntwo\nthree\ntyped since");
    expect(errors).toHaveLength(1);
    expect(queue.waiting.value).toBe(0);
  });

  test("a failure gives each text back to its own chat and lets the other chats' texts go", async () => {
    const ana = typedIn("typed since");
    const leo = typedIn("half");
    const first = gate();
    const sent: string[] = [];
    const queue = sendQueue(() => {});
    queue.push(ana, "one", first.send);
    queue.push(leo, "two", async () => void sent.push("two"));
    queue.push(ana, "three", async () => void sent.push("three"));
    first.fail(new Error("quota"));
    await settle();
    expect(ana.draft).toBe("one\nthree\ntyped since");
    expect(leo.draft).toBe("half");
    expect(sent).toEqual(["two"]);
  });

  test("bounded: past MAX_QUEUED the text stays in the field", () => {
    const chat = typedIn();
    const queue = sendQueue(() => {});
    const never = gate();
    for (let i = 0; i < MAX_QUEUED; i++) expect(queue.push(chat, `m${i}`, never.send)).toBe(true);
    expect(queue.push(chat, "one more", never.send)).toBe(false);
  });
});
