// What is typed, picked, recorded or asked in a chat acts on that chat, even
// when another one opens meanwhile, and waits there. The real ChatLayout and
// GroupConversation run on a bare renderer; the components they place are
// stand-ins that only hold what they were given.
// Run: bun test src/shell/chatSwitch.test.ts
import "../test-shim";
import "../test-vue";
import { afterEach, expect, mock, test } from "bun:test";
import { createRenderer, h, nextTick, type App, type Component, type ComponentInternalInstance } from "vue";
import { accountId, contactKeyId, conversationId } from "@/qxp2/decode";
import type { Recording } from "@/features/voice/recorder";
import en from "@/i18n/en.json";
import type { ContactView, GroupView, MemberRef, Snapshot } from "@/qxp2/protocol";

// Set by the build (vite.config.ts).
Object.assign(globalThis, { __APP_VERSION__: "test" });

const ANA = conversationId("a".repeat(32));
const LEO = conversationId("b".repeat(32));
const CLUB = conversationId("c".repeat(32));
const CHOIR = conversationId("d".repeat(32));

interface Asked {
  op: string;
  args: Record<string, unknown>;
  settle: (value?: unknown) => void;
  fail: (code?: string) => void;
}
const asked: Asked[] = [];
/** The core's refusal; any other error is "internal", as in client.ts. */
class Refused extends Error {}
let push: (message: unknown) => void = () => undefined;
await mock.module("@/qxp2/client", () => ({
  Qxp2Error: class extends Error {},
  call: (op: string, args: Record<string, unknown>) =>
    op === "conversations.page"
      ? Promise.resolve([])
      : new Promise((resolve, reject) => {
          asked.push({ op, args, settle: resolve, fail: (code = "internal") => reject(new Refused(code)) });
        }),
  errorCode: (error: unknown) => (error instanceof Refused ? error.message : "internal"),
  onPush: (listener: typeof push) => ((push = listener), () => undefined),
  onWorkerFailure: () => undefined,
  startWorker: () => false,
  terminateWorker: () => undefined,
  transformWorker: () => null
}));
await mock.module("vue-router", () => ({ useRouter: () => ({ replace: () => Promise.resolve() }), useRoute: () => ({ query: {} }), onBeforeRouteLeave: () => undefined }));

/** Ends the encoding of the note being sent. */
let encoded: (recording: Recording) => void = () => undefined;
/** Ends the decoding of the note being opened. */
let decoded: (note: { samples: Float32Array; rate: number }) => void = () => undefined;
await mock.module("@/features/voice/recorder", () => ({
  decodeNote: () => new Promise((resolve) => (decoded = resolve)),
  startRecorder: () => Promise.resolve({ stop: () => new Promise<Recording>((resolve) => (encoded = resolve)), cancel: () => undefined })
}));

// The registry gathers its modules with a build-time glob: only the groups' one matters here.
const { collectFeatures } = await import("@/features/registry");
const { feature: rooms } = await import("@/features/rooms/feature");
await mock.module("@/features", () => ({ featureRegistry: collectFeatures({ "./rooms/feature.ts": rooms }) }));

/** The arguments of every call of `op`, and the last call itself. */
const argsOf = (op: string) => asked.filter((a) => a.op === op).map((a) => a.args);
function last(op: string): Asked {
  const found = asked.findLast((a) => a.op === op);
  if (!found) throw new Error(`${op} was not called`);
  return found;
}

interface FakeNode {
  parent: FakeNode | null;
  children: FakeNode[];
  text: string;
}
const node = (text = ""): FakeNode => ({ parent: null, children: [], text });
const { createApp } = createRenderer<FakeNode, FakeNode>({
  insert(child, parent, anchor) {
    child.parent = parent;
    const at = anchor ? parent.children.indexOf(anchor) : -1;
    if (at < 0) parent.children.push(child);
    else parent.children.splice(at, 0, child);
  },
  remove(child) {
    child.parent?.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = null;
  },
  // AppShell covers the page through a Teleport to the body.
  querySelector: () => node(),
  patchProp: () => undefined,
  createElement: (tag) => node(tag),
  createText: (text) => node(text),
  createComment: (text) => node(text),
  setText: (n, text) => void (n.text = text),
  setElementText: (n, text) => void (n.text = text),
  parentNode: (n) => n.parent,
  nextSibling: (n) => n.parent?.children[n.parent.children.indexOf(n) + 1] ?? null
});

const REAL = new Set(["ChatLayout", "GroupConversation", "PollComposer", "SafetyNumberDialog"]);
const live = new Map<string, Set<ComponentInternalInstance>>();

/** Makes every component `file` imports a stand-in that renders its slots and keeps what it was given. */
async function standIns(file: string): Promise<void> {
  const source = await Bun.file(new URL(`../${file}`, import.meta.url).pathname).text();
  for (const [, name = "", path = ""] of source.matchAll(/^import (\w+) from "(.+\.vue)";/gm)) {
    if (REAL.has(name)) continue;
    const from = path.startsWith("@/") ? `../${path.slice(2)}` : `../${file.slice(0, file.lastIndexOf("/"))}/${path}`;
    const { default: component } = (await import(from)) as { default: Component };
    Object.assign(component, {
      props: undefined,
      emits: undefined,
      inheritAttrs: false,
      setup: (_: unknown, { slots }: { slots: Record<string, ((scope: object) => unknown) | undefined> }) => () => Object.values(slots).map((slot) => h("slot", slot?.({}) as never)),
      beforeCreate(this: { $: ComponentInternalInstance }) {
        live.set(name, (live.get(name) ?? new Set()).add(this.$));
      },
      unmounted(this: { $: ComponentInternalInstance }) {
        live.get(name)?.delete(this.$);
      }
    });
  }
}

type Given = Record<string, unknown>;
const all = (name: string): Given[] => [...(live.get(name) ?? [])].map((instance) => instance.attrs);
function one(name: string, where: (given: Given) => boolean = () => true): Given {
  const found = all(name).filter(where);
  if (found.length !== 1 || !found[0]) throw new Error(`${found.length} ${name} on screen`);
  return found[0];
}
/** Raises an event of a stand-in, as the person's gesture would. */
async function raise(given: Given, event: string, ...args: unknown[]): Promise<void> {
  const listeners = [given[event]].flat().filter((l): l is (...args: unknown[]) => void => typeof l === "function");
  if (!listeners.length) throw new Error(`nothing listens to ${event}`);
  for (const listener of listeners) listener(...args);
  await settled();
}
async function settled(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 5));
  await nextTick();
}
const composer = () => one("ComposerBar");
const type = (text: string) => raise(composer(), "onUpdate:modelValue", text);
const submit = () => raise(composer(), "onSend", composer()["modelValue"]);
const open = (id: string) => raise(one("ConversationList"), "onSelect", id);
const dialogs = () => all("Sheet").filter((s) => s["open"] === true);

const contact = (conversation: typeof ANA, displayName: string): ContactView => ({ conversation, displayName, state: "active", verified: false, blocked: false, createdMs: 1 }) as ContactView;
const group = (conversation: typeof CLUB, name: string): GroupView => ({ conversation, name, members: 2, ownRole: "owner", locked: false, removed: false, timer: "off" }) as GroupView;

let app: App<FakeNode> | null = null;
const shown = () => session.state.snapshot.vault.account;
// Compiles every component of the chat: done as the file loads, since a hook
// has five seconds and a busy machine needs more.
await standIns("shell/AppShell.vue");
await standIns("shell/ChatLayout.vue");
await standIns("features/rooms/GroupConversation.vue");
await standIns("features/rooms/PollComposer.vue");
await standIns("shell/SafetyNumberDialog.vue");
await import("./ChatLayout.vue");
const { session } = await import("@/qxp2/store/session");
afterEach(async () => {
  app?.unmount();
  const { conversations } = await import("@/qxp2/store/conversations");
  conversations.reset();
  for (const chat of [ANA, LEO]) session.clearKeyChange(chat);
  // Work is kept by account, past the screen: none goes to the next test.
  (await import("@/features/chat/chatWork")).clearWork();
});

async function start(): Promise<void> {
  asked.length = 0;
  session.setSnapshot({ ...session.state.snapshot, loggedIn: true, login: "me", contacts: [contact(ANA, "Ana"), contact(LEO, "Leo")], groups: [group(CLUB, "Club"), group(CHOIR, "Choir")] } as Snapshot);
  const { default: ChatLayout } = await import("./ChatLayout.vue");
  const { useI18n } = await import("@/composables/useI18n");
  app = createApp(ChatLayout);
  app.provide("i18n", useI18n());
  app.config.warnHandler = () => undefined;
  app.mount(node());
  await settled();
}

/** A bare app that only watches for the lock. */
const autoLockApp = (watch: () => void) => createApp({ setup: () => (watch(), () => null) });

test("the text of a failed send goes back to its own chat, not to the open one", async () => {
  await start();
  await open(ANA);
  await type("only for Ana");
  await submit();
  await type("and more");
  await open(LEO);
  await type("hi Leo");
  last("conversations.send").fail();
  await settled();
  expect(composer()["modelValue"]).toBe("hi Leo");
  await open(ANA);
  expect(composer()["modelValue"]).toBe("only for Ana\nand more");
});

test("in a group too, and what was typed since stays", async () => {
  await start();
  await open(CLUB);
  await type("for the club");
  await submit();
  await type("typed since");
  await open(CHOIR);
  expect(composer()["modelValue"]).toBe("");
  last("conversations.send").fail();
  await settled();
  expect(composer()["modelValue"]).toBe("");
  await open(CLUB);
  expect(composer()["modelValue"]).toBe("for the club\ntyped since");
});

test("a thread keeps its unsent text when another chat opens", async () => {
  await start();
  await open(ANA);
  await raise(one("MessageList"), "onOpenThread", "1".repeat(32));
  await raise(one("ThreadPanel"), "onUpdate:modelValue", "in the thread");
  await open(LEO);
  await open(ANA);
  await raise(one("MessageList"), "onOpenThread", "1".repeat(32));
  expect(one("ThreadPanel")["modelValue"]).toBe("in the thread");
});

test("text refused for a changed key goes back to its own chat, and the refusal says nothing in another", async () => {
  await start();
  await open(ANA);
  await type("secret for Ana");
  await submit();
  await open(LEO);
  await type("hello Leo");
  // The question (KeyQuestionSheet) was answered no: the send fails as the core refused it.
  last("conversations.send").fail("keyUnconfirmed");
  await settled();
  expect(composer()["modelValue"]).toBe("hello Leo");
  expect(argsOf("conversations.send").map((a) => a["contact"])).toEqual([ANA]);
  await open(ANA);
  expect(composer()["modelValue"]).toBe("secret for Ana");
});

test("a refused file waits in its own chat with those behind it, and leaves from there", async () => {
  await start();
  await open(ANA);
  const photo = (name: string) => new File(["x"], name, { type: "image/png" });
  const take = (composer()["take-files"] ?? composer()["onAttach"]) as (files: File[]) => void;
  take([photo("one.png"), photo("two.png")]);
  await settled();
  await open(LEO);
  last("attachments.send").fail("keyUnconfirmed");
  await settled();
  const again = () => all("Button").filter((b) => "data-unsent-send" in b);
  expect(argsOf("attachments.send")).toHaveLength(1);
  expect(again()).toHaveLength(0);
  await open(ANA);
  expect(again()).toHaveLength(1);
  await raise(again()[0] ?? {}, "onClick");
  last("attachments.send").settle();
  await settled();
  last("attachments.send").settle();
  await settled();
  expect(argsOf("attachments.send").map((a) => a["contact"])).toEqual([ANA, ANA, ANA]);
  expect(again()).toHaveLength(0);
});

test("They match approves the key of the number shown; changed meanwhile, the comparison closes and the new number waits to be asked for", async () => {
  await start();
  await open(ANA);
  const safety = (key: string, digit: string) => ({ key: contactKeyId(key.repeat(43)), digits: digit.repeat(60), words: [], qr: `QXSN:${key}` });
  await raise(one("ConversationHeader"), "onCheck");
  last("contacts.safety").settle(safety("k", "1"));
  await settled();
  expect(one("VerifyPane")["digits"]).toBe("1".repeat(60));
  await raise(one("VerifyPane"), "onConfirm");
  expect(argsOf("contacts.setVerified")).toEqual([{ account: shown(), contact: ANA, key: contactKeyId("k".repeat(43)) }]);
  last("contacts.setVerified").fail("conflict");
  await settled();
  expect(all("VerifyPane")).toHaveLength(0);
  expect(argsOf("contacts.safety")).toHaveLength(1);
  await raise(one("KeyChangedAgain"), "onShow");
  last("contacts.safety").settle(safety("n", "2"));
  await settled();
  expect(one("VerifyPane")["digits"]).toBe("2".repeat(60));
  await raise(one("VerifyPane"), "onConfirm");
  expect(last("contacts.setVerified").args).toEqual({ account: shown(), contact: ANA, key: contactKeyId("n".repeat(43)) });
});

const keyBanner = () => all("NoticeCard").filter((card) => "data-key-banner" in card);
/** The core's mark on Ana, as its snapshots carry it: kept with the state, gone once she is verified again. */
const mark = (more: Partial<ContactView>) => session.setSnapshot({ ...session.state.snapshot, contacts: [{ ...contact(ANA, "Ana"), ...more }, contact(LEO, "Leo")] } as Snapshot);

test("a key that changes while its chat is open shows there at once, and until the contact is verified again", async () => {
  await start();
  await open(ANA);
  expect(keyBanner()).toHaveLength(0);
  mark({ keyChanged: true, keyChangedMs: 2 });
  await settled();
  expect(keyBanner()).toHaveLength(1);
  await open(LEO);
  expect(keyBanner()).toHaveLength(0);
  await open(ANA);
  // Another snapshot, as after "Continue anyway": the core keeps the mark.
  mark({ keyChanged: true, keyChangedMs: 2 });
  await settled();
  expect(keyBanner()).toHaveLength(1);
  await raise(one("Button", (b) => "data-key-verify" in b), "onClick");
  expect(argsOf("contacts.safety")).toEqual([{ account: shown(), contact: ANA }]);
  mark({ verified: true });
  await settled();
  expect(keyBanner()).toHaveLength(0);
});

test("a key that changed while its chat was closed shows when it opens, never in a group, and again after a restart", async () => {
  await start();
  await open(CLUB);
  mark({ keyChanged: true, keyChangedMs: 2 });
  await settled();
  expect(keyBanner()).toHaveLength(0);
  await open(ANA);
  expect(keyBanner()).toHaveLength(1);
  app?.unmount();
  session.clearKeyChange(ANA);
  await start();
  mark({ keyChanged: true, keyChangedMs: 2 });
  await open(ANA);
  expect(keyBanner()).toHaveLength(1);
});

test("They don't match, of a verified contact, is recorded for the key of the number shown; closing the comparison is not an answer", async () => {
  await start();
  mark({ verified: true });
  await open(ANA);
  const compare = async () => {
    await raise(one("ConversationHeader"), "onCheck");
    last("contacts.safety").settle({ key: contactKeyId("k".repeat(43)), digits: "1".repeat(60), words: [], qr: "QXSN:k" });
    await settled();
  };
  await compare();
  await raise(one("Sheet", (s) => s["open"] === true), "onClose");
  expect(argsOf("contacts.checkFailed")).toEqual([]);
  expect(keyBanner()).toHaveLength(0);
  await compare();
  await raise(one("VerifyPane"), "onDeny");
  expect(argsOf("contacts.checkFailed")).toEqual([{ account: shown(), contact: ANA, key: contactKeyId("k".repeat(43)) }]);
  last("contacts.checkFailed").settle({ ...session.state.snapshot, contacts: [{ ...contact(ANA, "Ana"), keyChanged: true, keyChangedMs: 2 }, contact(LEO, "Leo")] });
  await settled();
  expect(one("VerifyPane")["result"]).toBe("saidNo");
  expect(one("VerifyPane")["verified"]).toBe(false);
  expect(keyBanner()).toHaveLength(1);
});

test("numbers that did not match are not called a changed key, for a contact never verified too (D-425)", async () => {
  await start();
  await open(ANA);
  mark({ keyChanged: true, keyChangedMs: 2, checkFailed: true });
  await settled();
  expect(keyBanner().map((card) => card["title"])).toEqual([en.conversation.keyGate.failed.replace("{name}", "Ana")]);
  expect(one("ConversationHeader")["trust"]).toBe("checkFailed");
  // A key that changes after that is another matter: that check was of the old one.
  mark({ keyChanged: true, keyChangedMs: 3, checkFailed: false });
  await settled();
  expect(keyBanner().map((card) => card["title"])).toEqual([en.conversation.keyGate.title.replace("{name}", "Ana")]);
});

test("a send names the chat on screen when it was pressed, even once another opened before it left", async () => {
  await start();
  await open(ANA);
  await type("one");
  await submit();
  await type("two");
  await submit();
  await open(CLUB);
  await type("three");
  await submit();
  for (let round = 0; round < 3; round++) {
    for (const send of asked.filter((a) => a.op === "conversations.send")) send.settle("m");
    await settled();
  }
  const sends = argsOf("conversations.send").map((a) => [a["contact"], a["onScreen"]]);
  expect(sends).toContainEqual([ANA, ANA]);
  expect(sends).toContainEqual([CLUB, CLUB]);
  expect(sends.filter(([to, shown]) => to !== shown)).toEqual([]);
  expect(sends).toHaveLength(3);
});

test("a delete to confirm closes with its chat", async () => {
  await start();
  await open(ANA);
  await raise(one("MessageList"), "onAction", "1".repeat(32), "delete");
  expect(dialogs()).toHaveLength(1);
  await open(LEO);
  expect(dialogs()).toEqual([]);
});

test("a poll stays with the group it was started in", async () => {
  await start();
  await open(CLUB);
  await raise(composer(), "onTray", "poll");
  await raise(one("TextField", (f) => "data-poll-question" in f), "onUpdate:modelValue", "Which day?");
  expect(dialogs()).toHaveLength(1);
  await open(CHOIR);
  expect(dialogs()).toEqual([]);
  await open(CLUB);
  expect(dialogs()).toHaveLength(1);
  expect(one("TextField", (f) => "data-poll-question" in f)["modelValue"]).toBe("Which day?");
});

test("a file goes to the chat its picker was opened in", async () => {
  await start();
  await open(ANA);
  const take = (composer()["take-files"] ?? composer()["onAttach"]) as (files: File[]) => void;
  await open(LEO);
  take([new File(["x"], "photo.png", { type: "image/png" })]);
  await settled();
  expect(argsOf("attachments.send").map((a) => a["contact"])).toEqual([ANA]);
  last("attachments.send").settle();
  await settled();
});

test("a voice note goes to the chat where Send was pressed, even if its encoding ends in another", async () => {
  await start();
  await open(ANA);
  await raise(composer(), "onRecord");
  last("settings.get").settle({ account: { voiceBitrate: "kbps16" }, device: {} });
  await settled();
  await raise(composer(), "onRecord");
  await open(LEO);
  encoded({ frames: new Uint8Array(40), lengths: new Uint8Array([40]), waveform: [200], durationMs: 3000 });
  await settled();
  expect(argsOf("attachments.send").map((a) => a["contact"])).toEqual([ANA]);
  last("attachments.send").settle();
  await settled();
});

test("what was sent, recorded or deleted on one account names it to the end, even once another is shown", async () => {
  const MINE = accountId("1".repeat(32));
  const NEXT = accountId("2".repeat(32));
  const shows = (account: typeof MINE | null) => session.setSnapshot({ ...session.state.snapshot, vault: { ...session.state.snapshot.vault, account } } as Snapshot);
  const { groups } = await import("@/qxp2/store/groups");
  const { pending } = await import("@/features/deleteforme/store");
  shows(MINE);
  await start();
  await open(ANA);
  await type("one");
  await submit();
  await type("two");
  await submit();
  await raise(composer(), "onRecord");
  last("settings.get").settle({ account: { voiceBitrate: "kbps16" }, device: {} });
  await settled();
  await raise(composer(), "onRecord");
  void groups.setVerified(CLUB, "k".repeat(43) as MemberRef, true);
  pending.start(ANA, "1".repeat(32));
  shows(NEXT);
  pending.close();
  encoded({ frames: new Uint8Array(40), lengths: new Uint8Array([40]), waveform: [200], durationMs: 3000 });
  last("conversations.send").settle();
  last("groups.setVerified").settle(null);
  await settled();
  const later = ["conversations.send", "attachments.send", "groups.detail", "conversations.deleteLocal"].map((op) => [op, argsOf(op).at(-1)?.["account"]]);
  expect(later).toEqual([["conversations.send", MINE], ["attachments.send", MINE], ["groups.detail", MINE], ["conversations.deleteLocal", MINE]]);
  expect(argsOf("conversations.send").map((a) => a["content"])).toEqual([{ type: "text", body: "one" }, { type: "text", body: "two" }]);
  for (const op of ["conversations.send", "attachments.send", "conversations.deleteLocal"]) last(op).settle(1);
  await settled();
  shows(null);
});

test("a message deleted for me and a text just sent are done before the vault locks", async () => {
  await start();
  await open(ANA);
  const { pending } = await import("@/features/deleteforme/store");
  await type("one");
  await submit();
  await type("two");
  await submit();
  pending.start(ANA, "1".repeat(32));
  const before = asked.length;
  const locking = session.vault.lock();
  await settled();
  expect(asked.slice(before).map((a) => a.op)).toEqual(["conversations.deleteLocal"]);
  last("conversations.deleteLocal").settle(1);
  asked.find((a) => a.op === "conversations.send")?.settle();
  await settled();
  last("conversations.send").settle();
  await settled();
  expect(argsOf("conversations.send").map((a) => a["content"])).toEqual([{ type: "text", body: "one" }, { type: "text", body: "two" }]);
  expect(asked.at(-1)?.op).toBe("vault.lock");
  last("vault.lock").settle(session.state.snapshot);
  await locking;
});

test("work that never ends does not keep the vault open", async () => {
  const { LOCK_WAIT_MS } = await import("@/qxp2/store/unfinished");
  await start();
  await open(ANA);
  await type("stuck");
  await submit();
  const locking = session.vault.lock();
  await settled();
  expect(argsOf("vault.lock")).toEqual([]);
  await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
  expect(argsOf("vault.lock")).toHaveLength(1);
  last("conversations.send").settle();
  last("vault.lock").settle(session.state.snapshot);
  await locking;
});

test("unsent text is dropped at lock, and a send that fails after it brings nothing back", async () => {
  const { clearWork, draftOf } = await import("@/features/chat/chatWork");
  await start();
  await open(ANA);
  await type("sent");
  await submit();
  await type("unsent");
  clearWork();
  last("conversations.send").fail();
  await settled();
  expect(draftOf(ANA)).toBe("");
});

// Two accounts of this browser in the same group: its conversation id is the same in both.
const ONE = accountId("1".repeat(32));
const TWO = accountId("2".repeat(32));
const of = (account: typeof ONE, more: Partial<Snapshot["vault"]> = {}, loggedIn = true): Snapshot =>
  ({
    ...session.state.snapshot, loggedIn, login: loggedIn ? `login-${account}` : null, recoveryRequired: false, contacts: [contact(ANA, "Ana"), contact(LEO, "Leo")], groups: [group(CLUB, "Club")],
    vault: { ...session.state.snapshot.vault, account, locked: false, passphrase: false, webauthn: null, accounts: [{ id: ONE }, { id: TWO }], ...more }
  }) as Snapshot;

/** The whole shell, as the browser runs it, with account ONE open. */
async function startShell(): Promise<void> {
  asked.length = 0;
  const { clearWork } = await import("@/features/chat/chatWork");
  clearWork();
  session.setSnapshot(of(ONE));
  const { qxp2RuntimeConfig } = await import("@/config/runtime");
  qxp2RuntimeConfig.value = { enabled: true } as typeof qxp2RuntimeConfig.value;
  const { default: AppShell } = await import("./AppShell.vue");
  const { useI18n } = await import("@/composables/useI18n");
  app = createApp(AppShell);
  app.provide("i18n", useI18n());
  app.config.warnHandler = () => undefined;
  app.mount(node());
  await settled();
  asked.find((a) => a.op === "init")?.settle(of(ONE));
  await settled();
}
/** `asks`: something here waits for the person, who leaves it. */
async function switchTo(snapshot: Snapshot, asks = false): Promise<void> {
  void session.accounts.switchTo(snapshot.vault.account as typeof ONE);
  await settled();
  if (asks) {
    expect(asksToLeave()).toBe(true);
    answerLeaving(true);
    await settled();
  }
  last("accounts.switch").settle(snapshot);
  await settled();
}
const retry = () => all("Button").filter((b) => "data-unsent-send" in b);
const photo = (name: string) => new File(["x"], name, { type: "image/png" });
const take = (files: File[]) => ((composer()["take-files"] ?? composer()["onAttach"]) as (files: File[]) => void)(files);

test("refused text and files wait in their chat of their account while another account is open", async () => {
  await startShell();
  await open(ANA);
  take([photo("one.png")]);
  await settled();
  last("attachments.send").fail("keyUnconfirmed");
  await settled();
  await open(CLUB);
  await type("for the club");
  await submit();
  last("conversations.send").fail("keyUnconfirmed");
  await settled();
  await switchTo(of(TWO), true);
  for (const chat of [CLUB, ANA]) {
    await open(chat);
    expect(composer()["modelValue"]).toBe("");
    expect(retry()).toHaveLength(0);
  }
  await switchTo(of(ONE));
  await open(CLUB);
  expect(composer()["modelValue"]).toBe("for the club");
  await open(ANA);
  expect(retry()).toHaveLength(1);
});

test("a send still waiting when the account changes is never made by the other one, and its text goes back", async () => {
  await startShell();
  await open(LEO);
  await type("stuck");
  await submit();
  await open(ANA);
  await type("behind it");
  await submit();
  const { LOCK_WAIT_MS } = await import("@/qxp2/store/unfinished");
  void session.accounts.switchTo(TWO);
  await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
  await settled();
  expect(asksToLeave()).toBe(true);
  answerLeaving(true);
  await settled();
  last("accounts.switch").settle(of(TWO));
  await settled();
  last("conversations.send").fail("notFound");
  await settled();
  expect(argsOf("conversations.send")).toHaveLength(1);
  await open(LEO);
  expect(composer()["modelValue"]).toBe("");
  await switchTo(of(ONE));
  await open(LEO);
  expect(composer()["modelValue"]).toBe("stuck");
  await open(ANA);
  expect(composer()["modelValue"]).toBe("behind it");
});

test("leaving an account that has a lock closes it, and a lock forgets: nothing typed stays in memory", async () => {
  await startShell();
  session.setSnapshot(of(ONE, { passphrase: true }));
  await settled();
  await open(ANA);
  await type("secret");
  await switchTo(of(TWO));
  await open(ANA);
  await type("of two");
  session.setSnapshot(of(TWO, { locked: true }, false));
  await settled();
  session.setSnapshot(of(TWO));
  await settled();
  await open(ANA);
  expect(composer()["modelValue"]).toBe("");
  await switchTo(of(ONE));
  await open(ANA);
  expect(composer()["modelValue"]).toBe("");
});

// The account leaves the screen: what was shown, asked or under way in it.

const MINE = accountId("1".repeat(32));
const NEXT = accountId("2".repeat(32));
const snap = (account: typeof MINE | null, more: object = {}): Snapshot =>
  ({ ...session.state.snapshot, loggedIn: account !== null, vault: { ...session.state.snapshot.vault, account }, ...more }) as Snapshot;

let listening = false;
/** The page on `account`, with the worker's pushes heard. */
async function startOn(account: typeof MINE): Promise<void> {
  if (!listening) {
    listening = true;
    const { startSession } = await import("@/qxp2/store/session");
    void startSession({} as never).catch(() => undefined);
    await settled();
  }
  await start();
  session.setSnapshot(snap(account));
}
const pushEvent = (event: object): void => push({ push: "events", events: [event], snapshot: snap(MINE) });
const ring = (conversation: typeof ANA): void => pushEvent({ type: "callIncoming", call: "c".repeat(43), conversation, media: { audio: true, video: false, screen: false } });

const WAYS_OUT: { name: string; op: string; leave: () => Promise<unknown>; then: () => Snapshot }[] = [
  { name: "a switch", op: "accounts.switch", leave: () => session.accounts.switchTo(NEXT), then: () => snap(NEXT) },
  { name: "a new account", op: "accounts.add", leave: () => session.accounts.add(), then: () => snap(null) },
  { name: "a lock", op: "vault.lock", leave: () => session.vault.lock(), then: () => snap(MINE, { loggedIn: false }) },
  { name: "a log-out", op: "account.logout", leave: () => session.logout(), then: () => snap(null) },
  { name: "a deletion", op: "account.delete", leave: () => session.deleteAccount("p"), then: () => snap(null) }
];

class FakeNotification {
  static permission = "granted";
  static made: FakeNotification[] = [];
  onclick: (() => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  constructor(
    readonly title: string,
    readonly options: { body: string }
  ) {
    FakeNotification.made.push(this);
  }
  close(): void {
    this.closed = true;
    this.onclose?.();
  }
}
/** A notification the system shows for a chat of the account on screen. */
function notified(conversation: typeof CLUB): FakeNotification {
  Reflect.set(globalThis, "Notification", FakeNotification);
  Reflect.set(globalThis, "focus", () => undefined);
  pushEvent({ type: "notification", conversation, content: { type: "senderAndText", name: "Ana", text: "a secret of the first account" }, silent: false });
  const made = FakeNotification.made.at(-1);
  if (!made || made.closed) throw new Error("no notification");
  return made;
}

for (const { name, op, leave, then } of WAYS_OUT) {
  test(`${name}: a call that rings meanwhile, the notifications, the pins and the operator's list go with the account`, async () => {
    const { calls } = await import("@/features/calls/callStore");
    const { pins } = await import("@/features/pin/store");
    const { adminCatalogue } = await import("@/qxp2/store/admin");
    await startOn(MINE);
    void pins.follow(ANA);
    last("pins.list").settle([{ id: "1".repeat(32), conversation: ANA, content: { type: "text", body: "a pinned secret" } }]);
    adminCatalogue.value = ["early"];
    const before = notified(CLUB);
    await settled();
    expect(pins.state.list).toHaveLength(1);
    const left = leave();
    await settled();
    // The worker ends its turn on this account before it takes the request.
    ring(ANA);
    const between = notified(CLUB);
    expect(calls.state.phase).toBe("incoming");
    last(op).settle(then());
    await left;
    await settled();
    expect({ call: calls.state.phase, pins: pins.state.list.length, admin: adminCatalogue.value, closed: [before.closed, between.closed] }).toEqual({ call: "idle", pins: 0, admin: null, closed: [true, true] });
    session.setSnapshot(snap(null));
  });
}

test("a way out that fails leaves the operator's list and the pins of the account shown", async () => {
  const { pins } = await import("@/features/pin/store");
  const { adminCatalogue } = await import("@/qxp2/store/admin");
  await startOn(MINE);
  void pins.follow(ANA);
  last("pins.list").settle([{ id: "1".repeat(32), conversation: ANA, content: { type: "text", body: "pinned" } }]);
  adminCatalogue.value = ["early"];
  await settled();
  const left = session.accounts.switchTo(NEXT).catch(() => "failed");
  await settled();
  last("accounts.switch").fail();
  expect(await left).toBe("failed");
  expect([pins.state.list.length, adminCatalogue.value]).toEqual([1, ["early"]]);
  session.setSnapshot(snap(null));
});

test("the next account's calls ring, whatever rang on the one before", async () => {
  const { calls } = await import("@/features/calls/callStore");
  await startOn(MINE);
  const switching = session.accounts.switchTo(NEXT);
  await settled();
  ring(ANA);
  last("accounts.switch").settle(snap(NEXT));
  await switching;
  push({ push: "events", events: [{ type: "callIncoming", call: "d".repeat(43), conversation: LEO, media: { audio: true, video: false, screen: false } }], snapshot: snap(NEXT) });
  expect([calls.state.phase, calls.state.conversation]).toEqual(["incoming", LEO]);
  calls.dismiss();
  session.setSnapshot(snap(null));
});

test("a notification clicked opens its chat in its own account; in another one it offers to switch and opens nothing", async () => {
  const { conversations } = await import("@/qxp2/store/conversations");
  const elsewhere = Reflect.get(await import("@/shell/notifications"), "otherAccount") as { value: unknown } | undefined;
  await startOn(MINE);
  notified(CLUB).onclick?.();
  await settled();
  await settled();
  expect(conversations.state.active).toBe(CLUB);
  await open(ANA);
  const late = notified(CLUB);
  const switching = session.accounts.switchTo(NEXT);
  await settled();
  last("accounts.switch").settle(snap(NEXT));
  await switching;
  app?.unmount();
  conversations.reset();
  await startOn(NEXT);
  // The system may still deliver the click of one just closed. A group both accounts are in has the same id in both.
  late.onclick?.();
  await settled();
  await settled();
  expect(conversations.state.active).toBeNull();
  expect(elsewhere?.value).toBe(MINE);
  session.setSnapshot(snap(null));
});

test("the pins of one chat never show in the next, however long its own take", async () => {
  const { pins } = await import("@/features/pin/store");
  await startOn(MINE);
  void pins.follow(ANA);
  last("pins.list").settle([{ id: "1".repeat(32), conversation: ANA, content: { type: "text", body: "pinned" } }]);
  await settled();
  // Pinned in Ana's chat, answered once Leo's is open.
  void pins.pin(ANA, "2".repeat(32));
  void pins.follow(LEO);
  expect(pins.state.list).toEqual([]);
  last("pins.pin").settle(null);
  await settled();
  expect(argsOf("pins.list").at(-1)?.["conversation"]).toBe(LEO);
  expect(pins.state.conversation).toBe(LEO);
  void pins.follow(null);
  session.setSnapshot(snap(null));
});

test("a voice note still being decoded when everything is forgotten is not kept, and can be opened again", async () => {
  const { attachments } = await import("@/qxp2/store/attachments");
  const message = "3".repeat(32);
  const media = "4".repeat(32);
  const ready = { full: { state: "ready", media, pieces: 1, render: { policy: "voiceMemo", blobType: "audio/ogg" } }, thumbnail: null };
  const urls = (): string | null => attachments.lookup.urls(media as never);
  const opened = async (): Promise<void> => {
    void attachments.fetch(message, "full");
    last("attachments.fetch").settle(ready);
    await settled();
    last("attachments.voice").settle([]);
    await settled();
  };
  await startOn(MINE);
  await opened();
  const first = decoded;
  attachments.reset();
  await opened();
  first({ samples: new Float32Array(8), rate: 16000 });
  await settled();
  expect(urls()).toBeNull();
  decoded({ samples: new Float32Array(8), rate: 16000 });
  await settled();
  expect(urls()).toMatch(/^blob:/);
  attachments.reset();
  session.setSnapshot(snap(null));
});

/** Texts sent to Ana: the first is in the worker's hands, the others wait behind it. */
async function texts(...bodies: string[]): Promise<void> {
  await startOn(MINE);
  await open(ANA);
  for (const body of bodies) {
    await type(body);
    await submit();
  }
}
const photos = (count: number): File[] => Array.from({ length: count }, (_, i) => new File(["x"], `${i}.png`, { type: "image/png" }));
const waitOver = async (): Promise<void> => {
  const { LOCK_WAIT_MS } = await import("@/qxp2/store/unfinished");
  await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS + 50));
};
const asksToLeave = (): unknown => Reflect.get(session.state, "leaving");
const answerLeaving = (leave: boolean): void => void Reflect.apply(Reflect.get(session, "answerLeaving") as () => void, undefined, [leave]);

test("texts still waiting after two seconds: a switch asks first; to stay changes nothing and they go on", async () => {
  await texts("one", "two", "three");
  const switching = session.accounts.switchTo(NEXT);
  await waitOver();
  expect(argsOf("accounts.switch")).toEqual([]);
  expect(asksToLeave()).toBe(true);
  answerLeaving(false);
  await switching;
  expect(asksToLeave()).toBe(false);
  for (let sent = 0; sent < 3; sent++) {
    last("conversations.send").settle();
    await settled();
  }
  expect(argsOf("conversations.send").map((a) => a["content"])).toEqual(["one", "two", "three"].map((body) => ({ type: "text", body })));
  expect(argsOf("accounts.switch")).toEqual([]);
  session.setSnapshot(snap(null));
});

test("photos still being read or sent after two seconds: the switch goes by itself once the last one is out", async () => {
  await startOn(MINE);
  await open(ANA);
  (composer()["take-files"] as (files: File[]) => void)(photos(3));
  await settled();
  const switching = session.accounts.switchTo(NEXT);
  await waitOver();
  expect(asksToLeave()).toBe(true);
  for (let sent = 0; sent < 3; sent++) {
    last("attachments.send").settle();
    await settled();
  }
  expect(argsOf("attachments.send")).toHaveLength(3);
  expect([asksToLeave(), argsOf("accounts.switch").length]).toEqual([false, 1]);
  last("accounts.switch").settle(snap(NEXT));
  await switching;
  session.setSnapshot(snap(null));
});

test("a text refused while the account is about to be left is told too, and a log-out asks like a switch", async () => {
  await texts("one");
  const leaving = session.logout();
  await settled();
  last("conversations.send").fail();
  await settled();
  expect([asksToLeave(), argsOf("account.logout").length]).toEqual([true, 0]);
  answerLeaving(true);
  await settled();
  expect(argsOf("account.logout")).toHaveLength(1);
  last("account.logout").settle(snap(null));
  await leaving;
});

test("a lock waits for nobody: it closes after two seconds, and says that something was not sent", async () => {
  await texts("one", "two");
  const locking = session.vault.lock();
  await waitOver();
  expect(argsOf("vault.lock")).toHaveLength(1);
  last("vault.lock").settle(snap(MINE, { loggedIn: false }));
  await locking;
  expect(Reflect.get(session.state, "leftUnsent")).toBe(MINE);
  last("conversations.send").fail();
  await settled();
  session.setSnapshot(snap(null));
});

test("an automatic lock that failed is tried again, even once the page is touched", async () => {
  const { useAutoLock } = await import("@/shell/autoLock");
  const real = globalThis.setInterval;
  let check: (() => void) | null = null;
  const now = Date.now;
  await startOn(MINE);
  session.setSnapshot(snap(MINE, { vault: { ...session.state.snapshot.vault, account: MINE, passphrase: true, autoLockMinutes: 1 } }));
  Reflect.set(globalThis, "setInterval", (task: () => void) => ((check = task), 0));
  const watcher = autoLockApp(useAutoLock);
  watcher.mount(node());
  Reflect.set(globalThis, "setInterval", real);
  const tries = async (): Promise<number> => {
    check?.();
    await settled();
    return argsOf("vault.lock").length;
  };
  try {
    expect(await tries()).toBe(0);
    Date.now = () => now() + 61_000;
    expect(await tries()).toBe(1);
    // Under way: not asked twice.
    expect(await tries()).toBe(1);
    last("vault.lock").fail();
    await settled();
    // Back in time: the page was touched since.
    Date.now = now;
    expect(await tries()).toBe(2);
    last("vault.lock").settle(snap(MINE, { loggedIn: false }));
    await settled();
    expect(session.state.snapshot.loggedIn).toBe(false);
  } finally {
    Date.now = now;
    watcher.unmount();
    session.setSnapshot(snap(null));
  }
});

test("a lock pressed while a switch waits leaves no question behind on the lock screen", async () => {
  await texts("one", "two");
  void session.accounts.switchTo(NEXT);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const locking = session.vault.lock();
  await waitOver();
  await settled();
  last("vault.lock").settle(snap(MINE, { loggedIn: false }));
  await locking;
  await settled();
  const left = asksToLeave();
  answerLeaving(false);
  last("conversations.send").fail();
  await settled();
  session.setSnapshot(snap(null));
  expect(left).toBe(false);
});

test("texts sent while a switch waits for a photo are not lost without a word", async () => {
  await startOn(MINE);
  await open(ANA);
  (composer()["take-files"] as (files: File[]) => void)(photos(1));
  await settled();
  void session.accounts.switchTo(NEXT);
  await settled();
  for (const body of ["one", "two", "three"]) {
    await type(body);
    await submit();
  }
  last("attachments.send").settle();
  await settled();
  await settled();
  const seen = { asked: asksToLeave(), switched: argsOf("accounts.switch").length, sent: argsOf("conversations.send").length };
  if (seen.switched) last("accounts.switch").settle(snap(NEXT));
  answerLeaving(false);
  last("conversations.send").fail();
  await settled();
  session.setSnapshot(snap(null));
  expect(seen).toEqual({ asked: false, switched: 0, sent: 1 });
});

test("the notice of ten pins goes with the account", async () => {
  const { pins } = await import("@/features/pin/store");
  await startOn(MINE);
  void pins.follow(ANA);
  Reflect.set(pins.state, "full", true);
  const switching = session.accounts.switchTo(NEXT);
  await settled();
  last("accounts.switch").settle(snap(NEXT));
  await switching;
  const full = pins.state.full;
  pins.clearFull();
  session.setSnapshot(snap(null));
  expect(full).toBe(false);
});

/** A note recorded in Ana's chat whose send fails: it waits there for a retry. */
async function failedNote(): Promise<void> {
  await raise(composer(), "onRecord");
  last("settings.get").settle({ account: { voiceBitrate: "kbps16" }, device: {} });
  await settled();
  await raise(composer(), "onRecord");
  encoded({ frames: new Uint8Array(40), lengths: new Uint8Array([40]), waveform: [200], durationMs: 3000 });
  await settled();
  last("attachments.send").fail();
  await settled();
}
/** A note being recorded in Ana's chat, held or locked. */
async function recording(press: "onRecord" | "onRecordPress" = "onRecord"): Promise<void> {
  await raise(composer(), press, 0, 0);
  last("settings.get").settle({ account: { voiceBitrate: "kbps16" }, device: {} });
  await settled();
}
const WAITING: { what: string; wait: () => Promise<void> }[] = [
  { what: "a voice note still being recorded, locked", wait: () => recording() },
  { what: "a voice note still being recorded, held", wait: () => recording("onRecordPress") },
  {
    what: "a photo whose send was refused",
    wait: async () => {
      (composer()["take-files"] as (files: File[]) => void)(photos(1));
      await settled();
      last("attachments.send").fail();
      await settled();
    }
  },
  { what: "a voice note whose send failed", wait: failedNote },
  { what: "one that failed in a chat left since", wait: async () => (await failedNote(), await open(LEO)) },
  {
    what: "a file nobody has said to send anyway",
    wait: async () => {
      (composer()["take-files"] as (files: File[]) => void)([new File(["x"], "plan.pdf", { type: "application/pdf" })]);
      await settled();
    }
  }
];
for (const { what, wait } of WAITING) {
  test(`${what} is unsent work: a switch and a log-out ask, a lock tells`, async () => {
    await startOn(MINE);
    await open(ANA);
    await wait();
    const seen: unknown[] = [];
    for (const [leave, op] of [[() => session.accounts.switchTo(NEXT), "accounts.switch"], [() => session.logout(), "account.logout"]] as const) {
      const leaving = leave();
      await settled();
      seen.push([asksToLeave(), argsOf(op).length]);
      answerLeaving(false);
      if (argsOf(op).length) last(op).settle(session.state.snapshot);
      await leaving;
    }
    const locking = session.vault.lock();
    await settled();
    last("vault.lock").settle(snap(MINE, { loggedIn: false }));
    await locking;
    seen.push(session.state.leftUnsent);
    session.dismissLeftUnsent();
    session.setSnapshot(snap(null));
    expect(seen).toEqual([[true, 0], [true, 0], MINE]);
  });
}

test("the page stays covered from the press to the end of a lock, also when it replaces a log-out", async () => {
  const covered = (): unknown => Reflect.get(session.state, "covered");
  await texts("one");
  void session.logout();
  const seen = [covered()];
  const locking = session.vault.lock();
  last("conversations.send").settle();
  await settled();
  seen.push(argsOf("vault.lock").length, covered());
  last("vault.lock").fail();
  await locking.catch(() => undefined);
  seen.push(covered(), argsOf("account.logout").length);
  if (argsOf("account.logout").length) last("account.logout").settle(snap(null));
  session.setSnapshot(snap(null));
  expect(seen).toEqual([true, 1, true, false, 0]);
});

/** The text each file sent so far holds. */
const sentFiles = (): string[] => argsOf("attachments.send").map((a) => new TextDecoder().decode((a["draft"] as { bytes: Uint8Array }).bytes));
const press = (mark: string) => raise(one("Button", (b) => mark in b), "onClick");

for (const { what, type: mime, start: first, again } of [
  { what: "photos", type: "image/png", start: null, again: "data-unsent-send" },
  { what: "files sent anyway", type: "application/pdf", start: "data-unclean-send", again: "data-unclean-send" }
]) {
  for (const refused of [0, 1]) {
    test(`${what}: number ${refused + 1} of 3 refused, what was not sent stays in order and nothing goes twice`, async () => {
      await start();
      await open(ANA);
      (composer()["take-files"] as (files: File[]) => void)(["one", "two", "three"].map((body) => new File([body], body, { type: mime })));
      await settled();
      if (first) await press(first);
      for (let sent = 0; sent < refused; sent++) {
        last("attachments.send").settle();
        await settled();
      }
      last("attachments.send").fail();
      await settled();
      expect(all("NoticeCard").filter((c) => c["role"] === "alert")).toHaveLength(1);
      const before = sentFiles().length;
      await press(again);
      for (let sent = refused; sent < 3; sent++) {
        last("attachments.send").settle();
        await settled();
      }
      expect(sentFiles().slice(before)).toEqual(["one", "two", "three"].slice(refused));
      expect(all("Button").filter((b) => again in b)).toEqual([]);
    });
  }
}

for (const { code, anyway } of [{ code: "notAnImage", anyway: 1 }, { code: "invalid", anyway: 0 }]) {
  test(`a photo refused as ${code}: "Send anyway", which sends the original, is ${anyway ? "offered" : "not offered"}`, async () => {
    await start();
    await open(ANA);
    (composer()["take-files"] as (files: File[]) => void)([new File(["one"], "one", { type: "image/png" })]);
    await settled();
    last("attachments.send").fail(code);
    await settled();
    expect(all("Button").filter((b) => "data-unclean-send" in b)).toHaveLength(anyway);
    expect(all("Button").filter((b) => "data-unsent-send" in b)).toHaveLength(1 - anyway);
  });
}

test("a text refused after its thread was closed: the thread opened again says why, beside the text", async () => {
  await start();
  await open(ANA);
  const thread = "1".repeat(32);
  await raise(one("MessageList"), "onOpenThread", thread);
  await raise(one("ThreadPanel"), "onUpdate:modelValue", "in the thread");
  await raise(one("ThreadPanel"), "onSend", "in the thread");
  await raise(one("Sheet", (s) => s["open"] === true), "onClose");
  last("conversations.send").fail();
  await settled();
  await raise(one("MessageList"), "onOpenThread", thread);
  last("conversations.thread").settle([]);
  await settled();
  expect(one("ThreadPanel")["modelValue"]).toBe("in the thread");
  expect(one("ThreadPanel")["error"]).toBeTruthy();
});

test("the automatic lock waits for the end of a recording, and counts again from there", async () => {
  const { useAutoLock } = await import("@/shell/autoLock");
  const real = globalThis.setInterval;
  let check: (() => void) | null = null;
  const now = Date.now;
  const after = (seconds: number) => (Date.now = () => now() + seconds * 1000);
  await startOn(MINE);
  await open(ANA);
  session.setSnapshot(snap(MINE, { vault: { ...session.state.snapshot.vault, account: MINE, passphrase: true, autoLockMinutes: 1 } }));
  Reflect.set(globalThis, "setInterval", (task: () => void) => ((check = task), 0));
  const watcher = autoLockApp(useAutoLock);
  watcher.mount(node());
  Reflect.set(globalThis, "setInterval", real);
  const tries = async (): Promise<number> => {
    check?.();
    await settled();
    return argsOf("vault.lock").length;
  };
  try {
    await recording();
    after(61);
    expect(await tries()).toBe(0);
    after(200);
    expect(await tries()).toBe(0);
    await raise(composer(), "onRecord");
    encoded({ frames: new Uint8Array(40), lengths: new Uint8Array([40]), waveform: [200], durationMs: 3000 });
    await settled();
    last("attachments.send").settle();
    await settled();
    after(230);
    expect(await tries()).toBe(0);
    after(261);
    expect(await tries()).toBe(1);
    last("vault.lock").settle(snap(MINE, { loggedIn: false }));
    await settled();
  } finally {
    Date.now = now;
    watcher.unmount();
    session.setSnapshot(snap(null));
  }
});
