// A verified contact whose key changed: the core refuses to send, and every request of the page asks, here.
// Run: bun test src/qxp2/client.test.ts
import "../test-shim";
import { plugin } from "bun";
import { beforeEach, expect, test } from "bun:test";
import { contactKeyId, conversationId, messageId, refusalOf } from "./decode";
import type { ContactKeyId, ConversationId } from "./protocol";

plugin({
  name: "worker-url",
  setup(build) {
    build.onResolve({ filter: /\?worker&url$/ }, () => ({ path: "url", namespace: "worker-url" }));
    build.onLoad({ filter: /.*/, namespace: "worker-url" }, () => ({ contents: 'export default "worker.js"', loader: "js" }));
  }
});

const BOB = conversationId("bob");
const CAROL = conversationId("carol");
const key = (letter: string) => contactKeyId(letter.repeat(43));

/** The core's rule, as `crates/qxp-planes/tests/key_confirmation.rs` pins it. */
const held = new Map<ConversationId, ContactKeyId>();
const log: string[] = [];
let duringConfirm = (): void => undefined;

type Request = { id: number; op: string; contact?: ConversationId; targets?: ConversationId[]; key?: ContactKeyId };

class CoreWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  postMessage(req: Request): void {
    queueMicrotask(() => this.onmessage?.({ data: { id: req.id, op: req.op, ...this.answer(req) } }));
  }
  private answer(req: Request): object {
    if (req.op === "contacts.confirmKey" && req.contact) {
      // The worker refuses a request that names no account.
      if (!("account" in req)) return { ok: false, error: { code: "invalid" } };
      duringConfirm();
      if (held.get(req.contact) !== req.key) return { ok: false, error: { code: "conflict" } };
      held.delete(req.contact);
      log.push(`confirmed ${req.contact}`);
      return { ok: true, result: null };
    }
    for (const contact of req.targets ?? (req.contact ? [req.contact] : [])) {
      const changed = held.get(contact);
      if (changed) return { ok: false, error: refusalOf({ error: { code: "keyUnconfirmed", contact, key: changed } }) };
    }
    log.push(`${req.op} left`);
    return { ok: true, result: req.op === "conversations.forward" ? [] : req.op.startsWith("calls.") ? null : "m1" };
  }
}
Object.assign(globalThis, { Worker: CoreWorker });

const { call, errorCode, startWorker } = await import("./client");
const { keyQuestion } = await import("./keyQuestion");
startWorker();

const settled = () => new Promise((resolve) => setTimeout(resolve, 5));
const say = (contact: ConversationId, silent = false) => call("conversations.send", { account: null, onScreen: contact, contact, content: { type: "text", body: "hi" }, ...(silent ? { silent: true } : {}) });
const codeOf = (request: Promise<unknown>) => request.then(() => "sent", errorCode);

beforeEach(() => {
  held.clear();
  log.length = 0;
  duringConfirm = () => undefined;
});

test("every way of sending asks before anything leaves", async () => {
  const file = { kind: "file" as const, mime: "text/plain", name: "a", bytes: new Uint8Array([1]) };
  const ways = [
    () => say(BOB),
    () => say(BOB, true),
    () => call("attachments.send", { account: null, onScreen: BOB, contact: BOB, draft: file }),
    () => call("conversations.forward", { account: null, message: messageId("m1"), targets: [CAROL, BOB] })
  ];
  for (const send of ways) {
    held.set(BOB, key("a"));
    const sent = codeOf(send());
    await settled();
    expect(keyQuestion.value?.contact).toBe(BOB);
    expect(log).toEqual([]);
    keyQuestion.value?.answer(false);
    expect(await sent).toBe("keyUnconfirmed");
    expect(log).toEqual([]);
  }
});

test("a yes covers the contact and the key it was given for, and nothing else", async () => {
  held.set(BOB, key("a")).set(CAROL, key("c"));
  const both = [codeOf(say(BOB)), codeOf(say(BOB)), codeOf(say(CAROL))];
  await settled();
  expect(keyQuestion.value?.contact).toBe(BOB);
  keyQuestion.value?.answer(true);
  await settled();
  expect(log).toEqual(["confirmed bob", "conversations.send left", "conversations.send left"]);
  expect(keyQuestion.value?.contact).toBe(CAROL);
  keyQuestion.value?.answer(false);
  expect(await Promise.all(both)).toEqual(["sent", "sent", "keyUnconfirmed"]);
  expect(held.get(CAROL)).toBe(key("c"));

  held.set(BOB, key("b"));
  const later = codeOf(say(BOB));
  await settled();
  expect(keyQuestion.value?.key).toBe(key("b"));
  keyQuestion.value?.answer(false);
  expect(await later).toBe("keyUnconfirmed");
});

test("a key that changes while the user answers asks again", async () => {
  held.set(BOB, key("a"));
  duringConfirm = () => {
    held.set(BOB, key("b"));
    duringConfirm = () => undefined;
  };
  const sent = codeOf(say(BOB));
  await settled();
  keyQuestion.value?.answer(true);
  await settled();
  expect(log).toEqual([]);
  expect(keyQuestion.value?.key).toBe(key("b"));
  keyQuestion.value?.answer(true);
  expect(await sent).toBe("sent");
});
