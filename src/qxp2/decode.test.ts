// The typed boundary: requests reaching the worker and messages
// reaching the page (contacts, messages, events and feed head in the shapes
// of the generated core types) are decoded and validated; hostile or
// malformed input is refused, never cast.
// Run: bun test src/qxp2/decode.test.ts
import { describe, expect, test } from "bun:test";
import { DecodeError, accountId, callId, contactKeyId, conversationId, decodeRequest as decodeNamed, decodeWorkerMessage, inviteCode, inviteLink, messageId as messageIdOf, qrContent, recoveryChallenge, restoredBackup, safetyNumber, safetyQr, profile, stalledUpload } from "./decode";
import { decodeShown as decodeRequest } from "./testing/requests";
import { ALARM_KINDS, errorCodeOf, errorOf, isOkResponse, type Diagnostics, type LoopCounts, type MessageView, type WorkerMessage, type WorkerResponse } from "./protocol";

const CONTACT = { conversation: "c_1-AZ", displayName: "Alice", verified: false, blocked: false, keyChanged: false, checkFailed: false, state: "active", createdMs: 1 };
const MESSAGE = { id: "m1", conversation: "c_1-AZ", author: "me", content: { type: "text", body: "hi" }, sentAtMs: 5, status: "sent", delivery: { state: "included", seq: 4 }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 };
const PEER = { peer: { leaf: 1, contactKey: "k".repeat(43) } };
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const VAULT = {
  account: ACCOUNT,
  locked: false,
  unreadable: null,
  refused: null,
  repairs: { repaired: 1, lostMessages: 0, unreadablePages: 2 },
  passphrase: true,
  webauthn: { credentialId: new Uint8Array([1, 2]), prfSalt: new Uint8Array(32) },
  autoLockMinutes: 5,
  maxFailures: 10,
  failures: 1,
  accounts: [{ id: ACCOUNT, label: "alice", protected: true, createdMs: 3 }]
};
const SNAPSHOT = {
  vault: VAULT,
  loggedIn: true,
  login: "alice",
  fingerprint: "ab",
  contacts: [CONTACT],
  pending: 0,
  feed: { initialized: true, epoch: 0, firstSeq: 0, treeSize: 3 },
  badges: ["early"],
  recoveryRequired: false,
  backupEnabled: true,
  configSeq: 7,
  configOutdated: false,
  feedSplitView: false,
  channel: null,
  unread: [{ conversation: "c_1-AZ", unread: 2 }],
  chatFlags: [{ conversation: "c_1-AZ", flags: { pinned: true, archived: false, markedUnread: true, nickname: "Bobby" } }],
  groups: [{ conversation: "g_1", name: "Hikers", kind: "classic", timer: "off", members: 3, devices: 3, ownRole: "owner", epoch: 2, removed: false, locked: false, slowModeS: 0 }]
};

function snapshotOf(message: WorkerMessage | null): unknown {
  return message && "id" in message && message.ok && message.op === "snapshot" ? message.result : null;
}

function messagesOf(result: unknown): WorkerMessage | null {
  return decodeWorkerMessage({ id: 9, op: "conversations.page", ok: true, result });
}

describe("core values posted to the page", () => {
  test("contacts, messages, feed head and events decode to the generated shapes", () => {
    expect(snapshotOf(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result: SNAPSHOT }))).toEqual({
      ...SNAPSHOT,
      contacts: [{ ...CONTACT, conversation: conversationId("c_1-AZ") }]
    });
    const list = messagesOf([MESSAGE, { ...MESSAGE, id: "m2", delivery: { state: "acked", seq: undefined } }, { ...MESSAGE, id: "m3", status: "sending", delivery: { state: "queued" } }]);
    expect(list && "id" in list && list.ok && list.op === "conversations.page" ? list.result.map((m) => m.delivery) : null).toEqual([
      { state: "included", seq: 4 },
      { state: "acked", seq: undefined },
      { state: "queued" }
    ]);
    const typed = messagesOf([
      { ...MESSAGE, author: PEER, content: { type: "text", body: "re", format: "plain", replyTo: "m1" } },
      { ...MESSAGE, id: "m4", author: PEER, content: { type: "unsupported", contentType: 40, schema: 3 } }
    ]);
    expect(typed && "id" in typed && typed.ok && typed.op === "conversations.page" ? typed.result.map((m) => [m.author, m.content]) : null).toEqual([
      [PEER, { type: "text", body: "re", format: "plain", replyTo: "m1" }],
      [PEER, { type: "unsupported", contentType: 40, schema: 3 }]
    ]);
    const push = decodeWorkerMessage({
      push: "events",
      snapshot: SNAPSHOT,
      events: [
        { type: "conversationAdded", conversation: "c1" },
        { type: "message", conversation: "c1", message: "m1" },
        { type: "messageStatus", message: "m1", status: { state: "acked", seq: 2 } },
        { type: "alarm", alarm: "feed-split-view" },
        { type: "alarm", alarm: "from-a-newer-core" },
        { type: "alarm", alarm: "vault-unreadable" },
        { type: "messagesLost", fromSlot: 3, toSlot: 9 },
        { type: "alarm", alarm: "message-withheld", conversation: "c1" },
        { type: "alarm", alarm: "message-withheld" }
      ]
    });
    const events = push && "push" in push && push.push === "events" ? push.events : [];
    expect(events.map((e) => e.type)).toEqual(["conversationAdded", "message", "messageStatus", "alarm", "alarm", "alarm", "messagesLost", "alarm", "alarm"]);
    expect(events[4]).toEqual({ type: "alarm", alarm: "unknown" });
    expect(events[5]).toEqual({ type: "alarm", alarm: "vault-unreadable" });
    expect(events[7]).toEqual({ type: "alarm", alarm: "message-withheld", conversation: conversationId("c1") });
    expect(events[8]).toEqual({ type: "alarm", alarm: "message-withheld" });
    expect(events[8] && "conversation" in events[8]).toBe(false);
  });

  test("key-transparency alarms keep their conversation; typing changes decode", () => {
    const push = decodeWorkerMessage({
      push: "events",
      snapshot: SNAPSHOT,
      events: [
        { type: "alarm", alarm: "contact-key-changed", conversation: "c1" },
        { type: "alarm", alarm: "device-cert-unknown", conversation: "c1" },
        { type: "alarm", alarm: "contact-key-mismatch" },
        { type: "typingChanged", conversation: "c1", typing: true }
      ]
    });
    const events = push && "push" in push && push.push === "events" ? push.events : [];
    expect(events).toEqual([
      { type: "alarm", alarm: "contact-key-changed", conversation: conversationId("c1") },
      { type: "alarm", alarm: "device-cert-unknown", conversation: conversationId("c1") },
      { type: "alarm", alarm: "contact-key-mismatch" },
      { type: "typingChanged", conversation: conversationId("c1"), typing: true }
    ]);
    expect(decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: [{ type: "typingChanged", conversation: "c1", typing: "yes" }] })).toBeNull();
  });

  test("an alarm naming a hostile conversation id is refused", () => {
    for (const conversation of ["../c1", "<b>", 7, null]) {
      expect(decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: [{ type: "alarm", alarm: "message-withheld", conversation }] })).toBeNull();
    }
  });

  test("every generated alarm kind is known to the page", () => {
    for (const kind of ["token-key-duplicate", "transparency-log-split-view", "feed-proof-refused", "deposit-omitted", "feed-split-view", "message-withheld", "unknown", "vault-unreadable", "state-corrupted"]) {
      expect(ALARM_KINDS).toContain(kind);
    }
  });

  test("what became of the recovery words reaches the page", () => {
    const result = { ...SNAPSHOT, recoveryChange: "waiting", backupNeedsWords: true };
    expect(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result })).toMatchObject({ result: { recoveryChange: "waiting", backupNeedsWords: true } });
    expect(decodeRequest({ id: 2, op: "recovery.changeSeen", account: ACCOUNT })).toMatchObject({ op: "recovery.changeSeen" });
  });

  test("hostile or malformed values are refused", () => {
    const snapshots = [
      { ...SNAPSHOT, recoveryChange: "done" },
      { ...SNAPSHOT, recoveryUnknown: 1 },
      { ...SNAPSHOT, profileChoiceDue: "no" },
      { ...SNAPSHOT, backupNeedsWords: "yes" },
      { ...SNAPSHOT, contacts: { length: 1 } },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, conversation: "../../etc" }] },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, conversation: "<script>" }] },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, state: "Active" }] },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, state: "admin" }] },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, verified: "yes" }] },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, blocked: undefined }] },
      { ...SNAPSHOT, recoveryRequired: "no" },
      { ...SNAPSHOT, configSeq: -1 },
      { ...SNAPSHOT, configOutdated: undefined },
      { ...SNAPSHOT, feedSplitView: undefined },
      { ...SNAPSHOT, feedSplitView: "true" },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, createdMs: -1 }] },
      { ...SNAPSHOT, contacts: [{ ...CONTACT, displayName: "x".repeat(300) }] },
      { ...SNAPSHOT, feed: null },
      { ...SNAPSHOT, feed: { initialized: true, epoch: 0, treeSize: 3 } },
      { ...SNAPSHOT, badges: ["Early"] },
      { ...SNAPSHOT, badges: ["a b"] },
      { ...SNAPSHOT, badges: Array.from({ length: 18 }, (_, i) => `b${i}`) }
    ];
    for (const result of snapshots) expect(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result })).toBeNull();
    for (const message of [
      { ...MESSAGE, status: "Delivered" },
      { ...MESSAGE, status: { state: "delivered" } },
      { ...MESSAGE, delivery: { state: "delivered" } },
      { ...MESSAGE, delivery: { state: "acked", seq: 1.5 } },
      { ...MESSAGE, delivery: undefined },
      { ...MESSAGE, content: { type: "text", body: 42 } },
      { ...MESSAGE, content: { type: "text", body: "x", format: "html" } },
      { ...MESSAGE, content: { type: "text", body: "x", replyTo: "../m" } },
      { ...MESSAGE, content: { type: "html", body: "<b>" } },
      { ...MESSAGE, content: { type: "unsupported", contentType: -1, schema: 1 } },
      { ...MESSAGE, author: "Me" },
      { ...MESSAGE, author: { peer: { leaf: 1, contactKey: "short" } } },
      { ...MESSAGE, author: { peer: { leaf: -1, contactKey: "k".repeat(43) } } },
      { ...MESSAGE, fromMe: true, text: "old shape", author: undefined, content: undefined },
      { ...MESSAGE, conversation: undefined }
    ]) {
      expect(messagesOf([message])).toBeNull();
    }
    for (const events of [[{ type: "rootShell" }], [{ type: "messagesLost", fromSlot: "1", toSlot: 2 }], [{ type: "messagesLost", from: 1, to: 2 }], [{ type: "lost", from: 1, to: 2 }]]) {
      expect(decodeWorkerMessage({ push: "events", events, snapshot: SNAPSHOT })).toBeNull();
    }
    const bad: Array<() => unknown> = [
      () => safetyNumber("1".repeat(59)),
      () => safetyNumber(`${"1".repeat(59)}a`),
      () => inviteLink("javascript:alert(1)#/join?invite=AAAAAAAAAAAAAAAAAAAA"),
      () => inviteLink("https://a.example/?x=1#/join?invite=AAAAAAAAAAAAAAAAAAAA"),
      () => inviteLink("https://a.example/#/join?invite=short")
    ];
    for (const run of bad) expect(run).toThrow(DecodeError);
    expect(inviteLink("https://a.example/app/#/join?invite=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")).toContain("invite=");
    const decoded = decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result: { ...SNAPSHOT, badges: ["early", "bug_hunter"] } });
    expect(decoded && "id" in decoded && decoded.ok && decoded.op === "snapshot" ? decoded.result.badges : null).toEqual(["early", "bug_hunter"]);
  });
});

const CONFIG = {
  guichetUrl: "wss://g.example",
  posteRpcUrl: "wss://p.example/rpc",
  posteFeedUrl: "wss://p.example/feed",
  vitrineUrl: "https://v.example",
  guichetStatic: "AA==",
  posteStatic: "AA==",
  checkpointKey: "AA==",
  logKey: "AA==",
  issuer: "g.example",
  origin: "p.example",
  feedId: 1,
  inviteBase: "https://a.example/#/join?invite=",
  witnesses: ["AA=="],
  witnessThreshold: 1
};

describe("worker requests", () => {
  test("every operation decodes with its own arguments only", () => {
    expect(decodeRequest({ id: 1, op: "account.login", account: null, login: "a", password: "p", extra: "dropped" })).toEqual({ id: 1, op: "account.login", account: null, login: "a", password: "p" });
    expect(decodeRequest({ id: 2, op: "conversations.send", contact: "c1", content: { type: "text", body: "hi", extra: 1 } })).toEqual({
      id: 2,
      op: "conversations.send",
      contact: conversationId("c1"),
      content: { type: "text", body: "hi" }
    });
    expect(decodeRequest({ id: 16, op: "conversations.page", contact: "c1", before: null, limit: 200 })).toEqual({ id: 16, op: "conversations.page", contact: conversationId("c1"), before: null, limit: 200 });
    expect(decodeRequest({ id: 17, op: "conversations.page", contact: "c1", before: "m1", limit: 1 })?.op).toBe("conversations.page");
    expect(decodeRequest({ id: 18, op: "conversations.thread", contact: "c1", root: "m1" })).toEqual({ id: 18, op: "conversations.thread", contact: conversationId("c1"), root: messageIdOf("m1") });
    // What the contact will never read; a word this page does not know is refused.
    const lost = (notSent: string) => decodeWorkerMessage({ id: 19, op: "conversations.thread", ok: true, result: [{ ...MESSAGE, notSent }] });
    const got = lost("edit");
    expect(got && "id" in got && got.ok && got.op === "conversations.thread" ? got.result[0]?.notSent : null).toBe("edit");
    for (const word of ["maybeMessage", "unknown"]) expect(lost(word)).not.toBeNull();
    expect(lost("maybe")).toBeNull();
    const thread = decodeWorkerMessage({ id: 19, op: "conversations.thread", ok: true, result: [{ ...MESSAGE, threadReplies: 2 }] });
    expect(thread && "id" in thread && thread.ok && thread.op === "conversations.thread" ? thread.result[0]?.threadReplies : null).toBe(2);
    expect(decodeRequest({ id: 3, op: "contacts.setVerified", contact: "c1", key: null })).toEqual({ id: 3, op: "contacts.setVerified", contact: conversationId("c1"), key: null });
    expect(decodeRequest({ id: 3, op: "contacts.rotateKey", contact: "c1", verified: true })).toEqual({ id: 3, op: "contacts.rotateKey", contact: conversationId("c1") });
    expect(decodeRequest({ id: 3, op: "contacts.rotateKey" })).toBeNull();
    expect(decodeRequest({ id: 4, op: "init", config: CONFIG, signedConfig: null })).toEqual({ id: 4, op: "init", config: CONFIG, signedConfig: null });
    const signed = new Uint8Array(100).fill(3);
    expect(decodeRequest({ id: 5, op: "init", config: CONFIG, signedConfig: signed })).toEqual({ id: 5, op: "init", config: CONFIG, signedConfig: signed });
    expect(decodeRequest({ id: 6, op: "recovery.confirm", password: "p", answers: ["a", "b", "c"] })).toEqual({ id: 6, op: "recovery.confirm", password: "p", answers: ["a", "b", "c"] });
    expect(decodeRequest({ id: 7, op: "recovery.login", account: null, login: "a", words: "w", newPassword: "n" })?.op).toBe("recovery.login");
    expect(decodeRequest({ id: 8, op: "account.changePassword", account: null, current: "a", next: "b" })?.op).toBe("account.changePassword");
    expect(decodeRequest({ id: 9, op: "account.delete", account: null, password: "a" })?.op).toBe("account.delete");
    for (const op of ["contacts.block", "contacts.unblock", "contacts.remove", "contacts.safety"]) expect(decodeRequest({ id: 10, op, contact: "c1" })?.op).toBe(op);
    expect(decodeRequest({ id: 11, op: "contacts.verifyQr", contact: "c1", scanned: "QXSN:AQ" })?.op).toBe("contacts.verifyQr");
    expect(decodeRequest({ id: 12, op: "release.check", version: "1.2.3", manifestSha256: "a".repeat(64) })?.op).toBe("release.check");
    for (const reason of ["online", "offline", "visibility"]) expect(decodeRequest({ id: 13, op: "feed.reconnect", reason })).toEqual({ id: 13, op: "feed.reconnect", reason });
    expect(decodeRequest({ id: 14, op: "feed.acknowledgeSplitView" })).toEqual({ id: 14, op: "feed.acknowledgeSplitView" });
    const tuned = { ...CONFIG, decoyLabels: 0, gapAlarmMs: 600_000, maxWatchLabels: 4096 };
    expect(decodeRequest({ id: 15, op: "init", config: tuned, signedConfig: null })).toEqual({ id: 15, op: "init", config: tuned, signedConfig: null });
  });

  test("conversations.send preserves silent and normal sends stay false", () => {
    for (const silent of [true, false]) {
      expect(decodeRequest({ id: 20, op: "conversations.send", contact: "c1", content: { type: "text", body: "hi" }, silent })).toEqual({
        id: 20,
        op: "conversations.send",
        contact: conversationId("c1"),
        content: { type: "text", body: "hi" },
        silent
      });
    }
    const normal = decodeRequest({ id: 21, op: "conversations.send", contact: "c1", content: { type: "text", body: "hi" } });
    expect(normal?.op === "conversations.send" ? (normal.silent ?? false) : null).toBe(false);
    for (const silent of [null, 0, "true"]) expect(decodeRequest({ id: 22, op: "conversations.send", contact: "c1", content: { type: "text", body: "hi" }, silent })).toBeNull();
  });

  test("unknown operations, wrong types and oversized values are dropped", () => {
    for (const raw of [
      null,
      "init",
      { op: "snapshot" },
      { id: "1", op: "snapshot" },
      { id: 1.5, op: "snapshot" },
      { id: 1, op: "eval", code: "x" },
      { id: 1, op: "__proto__" },
      { id: 1, op: "account.login", account: null, login: "a" },
      { id: 1, op: "account.login", account: null, login: "a", password: "p".repeat(2000) },
      { id: 1, op: "conversations.send", contact: "../x", content: { type: "text", body: "hi" } },
      { id: 1, op: "conversations.send", contact: "c1", text: "hi" },
      { id: 1, op: "conversations.send", contact: "c1", content: { type: "file", body: "hi" } },
      { id: 1, op: "conversations.page", contact: "c1", before: null, limit: 0 },
      { id: 1, op: "conversations.page", contact: "c1", before: null, limit: 201 },
      { id: 1, op: "conversations.page", contact: "c1", before: "../m", limit: 10 },
      { id: 1, op: "conversations.page", contact: "c1", limit: 10 },
      { id: 1, op: "contacts.setVerified", contact: "c1", verified: true },
      { id: 1, op: "contacts.setVerified", contact: "c1", key: "not a key" },
      { id: 1, op: "contacts.setVerified", contact: "c1" },
      { id: 1, op: "init", config: { guichetUrl: 1 } },
      { id: 1, op: "init", config: { ...CONFIG, witnesses: "k" } },
      { id: 1, op: "init", config: { ...CONFIG, witnesses: Array.from({ length: 17 }, () => "k") } },
      { id: 1, op: "init", config: { ...CONFIG, witnessThreshold: -1 }, signedConfig: null },
      { id: 1, op: "init", config: CONFIG },
      { id: 1, op: "init", config: CONFIG, signedConfig: "QXCF" },
      { id: 1, op: "init", config: CONFIG, signedConfig: new Uint8Array(0) },
      { id: 1, op: "init", config: CONFIG, signedConfig: new Uint8Array(64 * 1024 + 1) },
      { id: 1, op: "recovery.confirm", password: "p", answers: ["a", "b", "c", "d"] },
      { id: 1, op: "recovery.confirm", password: "p", answers: [1, 2, 3] },
      { id: 1, op: "contacts.block", contact: "../c1" },
      { id: 1, op: "release.check", version: "1.2.3", manifestSha256: "A".repeat(64) },
      { id: 1, op: "release.check", version: "1.2.3", manifestSha256: "a".repeat(63) },
      { id: 1, op: "feed.reconnect" },
      { id: 1, op: "feed.reconnect", reason: "focus" },
      { id: 1, op: "init", config: { ...CONFIG, decoyLabels: -1 }, signedConfig: null },
      { id: 1, op: "init", config: { ...CONFIG, gapAlarmMs: "600000" }, signedConfig: null },
      { id: 1, op: "init", config: { ...CONFIG, maxWatchLabels: 1.5 }, signedConfig: null }
    ]) {
      expect(decodeRequest(raw)).toBeNull();
    }
  });
});

describe("vault and accounts", () => {
  test("requests carry their own arguments only, bytes stay bytes", () => {
    expect(decodeRequest({ id: 1, op: "vault.unlockPassphrase", account: accountId(ACCOUNT), passphrase: "x" })).toEqual({ id: 1, op: "vault.unlockPassphrase", account: accountId(ACCOUNT), passphrase: "x" });
    const secret = new Uint8Array(32).fill(7);
    expect(decodeRequest({ id: 2, op: "vault.unlockWebAuthn", account: accountId(ACCOUNT), secret })).toEqual({ id: 2, op: "vault.unlockWebAuthn", account: accountId(ACCOUNT), secret });
    expect(decodeRequest({ id: 3, op: "vault.setAutoLock", account: accountId(ACCOUNT), minutes: null })).toEqual({ id: 3, op: "vault.setAutoLock", account: accountId(ACCOUNT), minutes: null });
    expect(decodeRequest({ id: 4, op: "accounts.switch", account: ACCOUNT })?.op).toBe("accounts.switch");
    expect(decodeRequest({ id: 5, op: "vault.removeProtection", account: ACCOUNT, kind: "webauthn", current: null })?.op).toBe("vault.removeProtection");
    for (const raw of [
      { id: 1, op: "vault.unlockWebAuthn", account: ACCOUNT, secret: Array.from(secret) },
      { id: 1, op: "vault.unlockWebAuthn", account: ACCOUNT, secret: new Uint8Array(8) },
      // A request that may erase an account says which.
      { id: 1, op: "account.logout" },
      { id: 1, op: "account.logout", account: "x" },
      { id: 1, op: "account.delete", password: "x" },
      { id: 1, op: "vault.unlockPassphrase", passphrase: "x" },
      { id: 1, op: "vault.unlockWebAuthn", secret },
      // So does one that changes how an account is protected.
      { id: 1, op: "account.changePassword", current: "a", next: "b" },
      // And one that puts a session in it.
      { id: 1, op: "account.login", login: "a", password: "p" },
      { id: 1, op: "account.register", login: "a", password: "p", displayName: "A" },
      { id: 1, op: "recovery.login", login: "a", words: "w", newPassword: "n" },
      { id: 1, op: "backup.restore", words: "w" },
      { id: 1, op: "vault.setPassphrase", passphrase: "x", current: null },
      { id: 1, op: "vault.setWebAuthn", credentialId: new Uint8Array(1), prfSalt: new Uint8Array(32), secret, current: { kind: "passphrase", passphrase: "x" } },
      { id: 1, op: "vault.removeProtection", kind: "webauthn", current: null },
      // One that removes a protection says whether it brings the current secret.
      { id: 1, op: "vault.removeProtection", account: ACCOUNT, kind: "passphrase" },
      { id: 1, op: "vault.setAutoLock", minutes: 5 },
      { id: 1, op: "vault.setMaxFailures", max: 5 },
      { id: 1, op: "vault.setWebAuthn", account: ACCOUNT, credentialId: new Uint8Array(0), prfSalt: new Uint8Array(32), secret, current: { kind: "passphrase", passphrase: "x" } },
      { id: 1, op: "vault.setWebAuthn", account: ACCOUNT, credentialId: new Uint8Array(1), prfSalt: new Uint8Array(31), secret, current: { kind: "passphrase", passphrase: "x" } },
      { id: 1, op: "vault.removeProtection", account: ACCOUNT, kind: "device", current: null },
      { id: 1, op: "vault.setAutoLock", account: ACCOUNT, minutes: -5 },
        { id: 1, op: "vault.setWebAuthn", account: ACCOUNT, credentialId: new Uint8Array(1), prfSalt: new Uint8Array(32), secret },
        { id: 1, op: "vault.setWebAuthn", account: ACCOUNT, credentialId: new Uint8Array(1), prfSalt: new Uint8Array(32), secret, current: null },
        { id: 1, op: "vault.setPassphrase", account: ACCOUNT, passphrase: "x" },
        { id: 1, op: "vault.setPassphrase", account: ACCOUNT, passphrase: "x", current: { kind: "webauthn", secret: new Uint8Array(8) } },
      { id: 1, op: "accounts.switch", account: "../other" },
      { id: 1, op: "accounts.switch", account: ACCOUNT.toUpperCase() }
    ]) {
      expect(decodeNamed(raw)).toBeNull();
    }
  });

  test("unlock results and vault views decode; hostile vault views are dropped", () => {
    const decoded = decodeWorkerMessage({ id: 1, op: "vault.unlockPassphrase", ok: true, result: { outcome: "wrong", snapshot: SNAPSHOT } });
    expect(decoded && "id" in decoded && decoded.ok && decoded.op === "vault.unlockPassphrase" ? decoded.result.outcome : null).toBe("wrong");
    const view = snapshotOf(decodeWorkerMessage({ id: 2, op: "snapshot", ok: true, result: SNAPSHOT }));
    expect(view).toEqual({ ...SNAPSHOT, contacts: [{ ...CONTACT, conversation: conversationId("c_1-AZ") }] });
    for (const vault of [
      { ...VAULT, account: "x" },
      { ...VAULT, webauthn: { credentialId: [1], prfSalt: new Uint8Array(32) } },
      { ...VAULT, accounts: [{ id: ACCOUNT, label: 5, protected: true, createdMs: 3 }] },
      { ...VAULT, failures: -1 },
      { ...VAULT, accounts: Array.from({ length: 17 }, () => VAULT.accounts[0]) }
    ]) {
      expect(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result: { ...SNAPSHOT, vault } })).toBeNull();
    }
    expect(decodeWorkerMessage({ id: 1, op: "vault.unlockPassphrase", ok: true, result: { outcome: "maybe", snapshot: SNAPSHOT } })).toBeNull();
    expect(errorCodeOf("locked")).toBe("locked");
    expect(errorCodeOf("weak passphrase")).toBe("weakPassphrase");
    expect(errorCodeOf("old store")).toBe("oldStore");
  });
});

describe("worker messages", () => {
  test("answers are typed by their operation", () => {
    const ok = decodeWorkerMessage({ id: 4, op: "snapshot", ok: true, result: SNAPSHOT });
    expect(ok && "id" in ok && ok.ok && ok.op === "snapshot" ? ok.result.badges : null).toEqual(["early"]);
    const sent = decodeWorkerMessage({ id: 5, op: "conversations.send", ok: true, result: "m9" });
    expect(sent).toEqual({ id: 5, op: "conversations.send", ok: true, result: "m9" });
    expect(decodeWorkerMessage({ id: 6, op: "account.login", ok: false, error: { code: "credentials" } })).toEqual({
      id: 6,
      op: "account.login",
      ok: false,
      error: { code: "credentials" }
    });
    // Dropped, it would leave the page waiting for its answer for ever.
    expect(decodeWorkerMessage({ id: 7, op: "accounts.switch", ok: false, error: { code: "storage" } })).toEqual({ id: 7, op: "accounts.switch", ok: false, error: { code: "storage" } });
    expect(decodeWorkerMessage({ push: "feed", state: "connected" })).toEqual({ push: "feed", state: "connected" });
  });

  test("an answer whose result does not match its operation is dropped", () => {
    for (const raw of [
      { id: 1, op: "conversations.send", ok: true, result: SNAPSHOT },
      { id: 1, op: "contacts.safetyNumber", ok: true, result: "123" },
      { id: 1, op: "snapshot", ok: true, result: { ...SNAPSHOT, badges: [1] } },
      { id: 1, op: "nope", ok: false, error: { code: "busy" } },
      { id: 1, op: "snapshot", ok: false, error: { code: "pwned" } },
      { id: 1, op: "snapshot", ok: "yes" },
      { push: "feed", state: "hacked" },
      { push: "events", events: [{ type: "x" }], snapshot: SNAPSHOT }
    ]) {
      expect(decodeWorkerMessage(raw)).toBeNull();
    }
  });

  test("isOkResponse narrows to the asked operation only", () => {
    const response: WorkerResponse = { id: 1, op: "invites.accept", ok: true, result: conversationId("c1") };
    expect(isOkResponse(response, "invites.accept")).toBe(true);
    expect(isOkResponse(response, "conversations.send")).toBe(false);
  });
});

describe("P1 values", () => {
  const WORDS = Array.from({ length: 24 }, (_, i) => ["abandon", "zoo", "legal"][i % 3] ?? "zoo");

  test("recovery challenges, QR contents and safety codes decode", () => {
    expect(recoveryChallenge({ words: WORDS, confirm: [0, 7, 23] })).toEqual({ words: WORDS, confirm: [0, 7, 23] });
    expect(qrContent({ kind: "safetyNumber", version: 1 })).toEqual({ kind: "safetyNumber", version: 1 });
    expect(qrContent({ kind: "invite", link: "https://a.example/#/join?invite=AAAAAAAAAAAAAAAAAAAA" }).kind).toBe("invite");
    expect(safetyQr("QXSN:AQ_-x")).toBe("QXSN:AQ_-x");
    const verified = decodeWorkerMessage({ id: 1, op: "contacts.verifyQr", ok: true, result: { verification: "match", snapshot: SNAPSHOT } });
    expect(verified && "id" in verified && verified.ok && verified.op === "contacts.verifyQr" ? verified.result.verification : null).toBe("match");
    expect(decodeWorkerMessage({ id: 1, op: "release.check", ok: true, result: "notLogged" })).toEqual({ id: 1, op: "release.check", ok: true, result: "notLogged" });
    expect(decodeWorkerMessage({ id: 1, op: "recovery.check", ok: true, result: false })).toEqual({ id: 1, op: "recovery.check", ok: true, result: false });
  });

  test("malformed P1 values are refused", () => {
    const bad: Array<() => unknown> = [
      () => recoveryChallenge({ words: WORDS.slice(1), confirm: [0, 1, 2] }),
      () => recoveryChallenge({ words: [...WORDS.slice(1), "Zoo"], confirm: [0, 1, 2] }),
      () => recoveryChallenge({ words: WORDS, confirm: [2, 1, 3] }),
      () => recoveryChallenge({ words: WORDS, confirm: [0, 1, 24] }),
      () => recoveryChallenge({ words: WORDS, confirm: [0, 1] }),
      () => qrContent({ kind: "invite", link: "javascript:alert(1)" }),
      () => qrContent({ kind: "safetyNumber", version: -1 }),
      () => qrContent({ kind: "eval" }),
      () => safetyQr("QXSN:"),
      () => safetyQr("qxchat-safety:1:123"),
      () => safetyQr(`QXSN:${"A".repeat(513)}`)
    ];
    for (const run of bad) expect(run).toThrow(DecodeError);
    for (const raw of [
      { id: 1, op: "contacts.verifyQr", ok: true, result: { verification: "maybe", snapshot: SNAPSHOT } },
      { id: 1, op: "release.check", ok: true, result: "logged!" },
      { id: 1, op: "recovery.check", ok: true, result: "true" },
      { id: 1, op: "recovery.generate", ok: true, result: { words: [], confirm: [] } }
    ]) {
      expect(decodeWorkerMessage(raw)).toBeNull();
    }
  });

  test("blocked and refused-configuration errors keep their meaning", () => {
    expect(errorOf({ error: { code: "blocked" } })).toBe("blocked");
    expect(errorOf({ error: { code: "config", reason: "rollback" } })).toBe("configRollback");
    expect(errorOf({ error: { code: "config", reason: "notLogged" } })).toBe("configNotLogged");
    expect(errorOf({ error: { code: "config", reason: "__proto__" } })).toBe("configInvalid");
    expect(decodeWorkerMessage({ id: 1, op: "init", ok: false, error: { code: "configRollback" } })).toEqual({ id: 1, op: "init", ok: false, error: { code: "configRollback" } });
  });

  test("a corrupted client state keeps its typed code, the old error text does not take it", () => {
    expect(errorOf({ error: { code: "stateCorrupted" } })).toBe("stateCorrupted");
    expect(errorOf(new Error("client state corrupted"))).toBe("internal");
    expect(errorOf({ error: { code: "internal" } })).toBe("internal");
    expect(decodeWorkerMessage({ id: 1, op: "init", ok: false, error: { code: "stateCorrupted" } })).toEqual({ id: 1, op: "init", ok: false, error: { code: "stateCorrupted" } });
    expect(decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: [{ type: "alarm", alarm: "state-corrupted" }] })).toEqual({
      push: "events",
      snapshot: SNAPSHOT,
      events: [{ type: "alarm", alarm: "state-corrupted" }]
    });
  });

  test("the new alarm kinds of the core are known to the page", () => {
    for (const kind of ["config-rollback", "config-split-view", "release-not-logged", "release-below-minimum"]) expect(ALARM_KINDS).toContain(kind);
  });
});

describe("P2 values: short invite codes (D-15) and account backups (D-16)", () => {
  const NOW = 1_800_000_000_000;
  const RESTORED = {
    version: 3,
    writtenDay: 20_757,
    displayName: "Grace",
    contacts: [{ displayName: "Alice", verified: true }],
    identityRestored: true, wordsValid: true,
    freshness: "unverifiable"
  };

  test("codes, restored backups and their operations decode", () => {
    expect(inviteCode({ code: "0A1C-XY29", expiresAtMs: NOW + 600_000 }, "c", NOW)).toEqual({ code: "0A1C-XY29", expiresAtMs: NOW + 600_000 });
    // Crockford base32: B, S and Z are letters of the code.
    expect(inviteCode({ code: "B5SZ-0000", expiresAtMs: NOW }, "c", NOW).code).toBe("B5SZ-0000");
    expect(restoredBackup(RESTORED)).toEqual({ ...RESTORED, freshness: "unverifiable" });
    expect(restoredBackup({ ...RESTORED, freshness: "logged" }).freshness).toBe("logged");
    expect(decodeWorkerMessage({ id: 1, op: "invites.acceptCode", ok: true, result: "c_1-AZ" })).toEqual({ id: 1, op: "invites.acceptCode", ok: true, result: conversationId("c_1-AZ") });
    expect(decodeWorkerMessage({ id: 1, op: "backup.now", ok: true, result: 4 })).toEqual({ id: 1, op: "backup.now", ok: true, result: 4 });
    const restore = decodeWorkerMessage({ id: 1, op: "backup.restore", ok: true, result: { restored: RESTORED, snapshot: SNAPSHOT } });
    expect(restore && "id" in restore && restore.ok && restore.op === "backup.restore" ? restore.result.snapshot.backupEnabled : null).toBe(true);
    expect(decodeRequest({ id: 2, op: "invites.acceptCode", code: "abcd 1234", extra: 1 })).toEqual({ id: 2, op: "invites.acceptCode", code: "abcd 1234" });
    expect(decodeRequest({ id: 2, op: "backup.restore", account: null, words: "w" })).toEqual({ id: 2, op: "backup.restore", account: null, words: "w" });
    expect(decodeRequest({ id: 2, op: "invites.createCode" })).toEqual({ id: 2, op: "invites.createCode" });
    expect(decodeRequest({ id: 2, op: "backup.now" })).toEqual({ id: 2, op: "backup.now" });
  });

  test("hostile codes, backups and answers are refused", () => {
    const bad: Array<() => unknown> = [
      () => inviteCode({ code: "0A1C-XY2I", expiresAtMs: NOW }, "c", NOW),
      () => inviteCode({ code: "0a1c-xy29", expiresAtMs: NOW }, "c", NOW),
      () => inviteCode({ code: "0A1CXY29", expiresAtMs: NOW }, "c", NOW),
      () => inviteCode({ code: "0A1U-XY29", expiresAtMs: NOW }, "c", NOW),
      () => inviteCode({ code: "0A1C-XYO9", expiresAtMs: NOW }, "c", NOW),
      () => inviteCode({ code: "<b>-</b>", expiresAtMs: NOW }, "c", NOW),
      () => inviteCode({ code: "0A1C-XY29", expiresAtMs: NOW + 2 * 86_400_000 }, "c", NOW),
      () => inviteCode({ code: "0A1B-XYZ9", expiresAtMs: -1 }, "c", NOW),
      () => restoredBackup({ ...RESTORED, freshness: "fresh" }),
      () => restoredBackup({ ...RESTORED, contacts: [{ displayName: 1, verified: true }] }),
      () => restoredBackup({ ...RESTORED, contacts: [{ displayName: "x".repeat(257), verified: true }] }),
      () => restoredBackup({ ...RESTORED, writtenDay: -1 }),
      () => restoredBackup({ ...RESTORED, identityRestored: "yes" })
    ];
    for (const run of bad) expect(run).toThrow(DecodeError);
    for (const raw of [
      { id: 1, op: "backup.now", ok: true, result: 0 },
      { id: 1, op: "backup.now", ok: true, result: "1" },
      { id: 1, op: "backup.restore", ok: true, result: { restored: RESTORED } },
      { id: 1, op: "invites.acceptCode", ok: true, result: "../x" },
      { id: 1, op: "backup.restore", ok: true, result: { restored: RESTORED, snapshot: { ...SNAPSHOT, backupEnabled: 1 } } }
    ]) {
      expect(decodeWorkerMessage(raw)).toBeNull();
    }
    expect(decodeRequest({ id: 2, op: "invites.acceptCode", code: "A".repeat(65) })).toBeNull();
    expect(decodeRequest({ id: 2, op: "backup.restore", account: null, words: 24 })).toBeNull();
  });

  test("a rolled-back backup keeps its own error and alarm", () => {
    expect(errorOf({ error: { code: "rollback" } })).toBe("rollback");
    expect(decodeWorkerMessage({ id: 1, op: "backup.restore", ok: false, error: { code: "rollback" } })).toEqual({ id: 1, op: "backup.restore", ok: false, error: { code: "rollback" } });
    expect(ALARM_KINDS).toContain("backup-rollback");
  });
});

describe("error codes", () => {
  test("core errors map to a closed set", () => {
    expect(errorCodeOf("remote:3")).toBe("unauthorized");
    expect(errorCodeOf("remote:6")).toBe("conflict");
    expect(errorCodeOf("remote:12")).toBe("expired");
    expect(errorCodeOf("remote:999")).toBe("internal");
    expect(errorCodeOf("busy")).toBe("busy");
    expect(errorCodeOf("network: closed")).toBe("network");
    expect(errorCodeOf("opaque protocol failed")).toBe("credentials");
    expect(errorCodeOf("<img src=x onerror=alert(1)>")).toBe("internal");
  });

  test("typed rejections (QxpError objects) and Error texts both map", () => {
    expect(errorOf({ error: { code: "unauthorized" } })).toBe("unauthorized");
    expect(errorOf({ error: { code: "powRequired", bits: 12 } })).toBe("powRequired");
    expect(errorOf({ error: { code: "offline" } })).toBe("network");
    expect(errorOf({ error: { code: "locked" } })).toBe("busy");
    expect(errorOf({ error: { code: "untrusted" } })).toBe("untrusted");
    expect(errorOf({ error: { code: "__proto__" } })).toBe("internal");
    expect(errorOf({ error: "unauthorized" })).toBe("internal");
    expect(errorOf(new Error("remote:3"))).toBe("unauthorized");
    expect(errorOf("text")).toBe("internal");
    expect(errorOf(null)).toBe("internal");
  });
});

const DIAGNOSTICS: Diagnostics = {
  openInvites: 0,
  liveEpochs: 2,
  watchEntries: 72,
  watchLeftOut: 0,
  counterGaps: 0,
  retryItems: 0,
  pendingDeposits: 1,
  tokens: 31,
  feedInitialized: true,
  feedEpoch: 3,
  feedSize: 120,
  unverifiedItems: 0,
  loginRefillFailures: 1,
  witnessWaits: 0,
  staleTokensDropped: 0,
  staleLogHeads: 0,
  receiptsSent: 3,
  receiptsCarried: 1,
  lastError: undefined,
  feedCounts: { frames: 9, items: 4, checkpoints: 5, verified: 4, rejected: 0, watchRefused: 0, foreign: 0, stalls: 1, repeated: 0, catchUps: 1, epochGaps: 0, epochsUnchecked: 0, checkClockSkews: 0 },
  drops: {
    wrongKey: 0,
    mlsRefused: 0,
    duplicates: 1,
    blocked: 0,
    wrongSlot: 0,
    counterGapsDropped: 0,
    epochKeysExpired: 0,
    proofMissing: 1,
    tooOld: 0,
    pendingOverflow: 0,
    ownUnprovable: 0,
    unsupported: 2,
    malformed: 0,
    sideUnknown: 0,
    badgeProofsRefused: 0,
    unknownTarget: 0,
    rejectedNotAuthor: 0,
    editWindowClosed: 1,
    overLimit: 0,
    attachmentChunksRefused: 0,
    attachmentChunksMissing: 0,
    parcelsOverflow: 0,
    attachmentsRefused: 0,
    mediaJobsDropped: 0,
    attachmentsUnassigned: 0,
    transfersHeldForReserve: 0,
    receiptsIgnored: 0,
    receiptsRefused: 0,
    receiptsUnsent: 0,
    receiptsExpired: 0,
    expiredOnArrival: 0,
    signalsRefused: 0,
    signalsUnsent: 0,
    groupRefused: 1,
    itemsDropped: 2
  },
  channel: { refusedUpdates: 0, rejectedEntries: 1, withdrawn: 0, splitViews: 0, items: 4, ignoredItems: 0, unwitnessed: 0, postsEvicted: 0, witnessTimeouts: 0, reconnectsDeferred: 0, stale: 0 },
  backupLog: { logged: 1, logFailures: 0, forgedEntries: 0, rollbacksRefused: 0, digestMismatches: 0, unlogged: 0 },
  kt: {
    logged: 3,
    logFailures: 1,
    proven: 2,
    peerAbsent: 4,
    mismatches: 0,
    conflicts: 0,
    staleEpochs: 1,
    withheld: 0,
    peerAhead: 1,
    rotations: 1,
    rotationsLost: 0,
    peerRotations: 2,
    siblingRotations: 0,
    restoresAsked: 0,
    restoresAccepted: 0,
    restoresRefused: 0,
    restoresJoined: 0,
    restoresDelayed: 0,
    restoresFollowed: 0,
    devicesLogged: 5,
    devicesUnknown: 0,
    revoked: 0,
    revocationsLogged: 0,
    revocationFailures: 0,
    devicesCertified: 1,
    peerDevicesLogged: 2,
    peerDevicesUnlogged: 0
  }
};
const LOOP: LoopCounts = { connects: 1, syncs: 40, reconnects: 0, connectErrors: 2, quotaRefusals: 1, idleReconnects: 0, pageReconnects: 1, maintenance: 3, maintenanceErrors: 0, channelConnectErrors: 1, channelReconnects: 0, eventsUnused: 2, framesDropped: 0 };

describe("diagnostics and feed control", () => {
  test("typed diagnostics decode, with and without a client", () => {
    const decoded = decodeWorkerMessage({ id: 1, op: "diagnostics", ok: true, result: { core: DIAGNOSTICS, loop: LOOP } });
    expect(decoded && "id" in decoded && decoded.ok && decoded.op === "diagnostics" ? decoded.result : null).toEqual({ core: DIAGNOSTICS, loop: LOOP });
    const withError = decodeWorkerMessage({ id: 2, op: "diagnostics", ok: true, result: { core: { ...DIAGNOSTICS, lastError: "network" }, loop: LOOP } });
    expect(withError && "id" in withError && withError.ok && withError.op === "diagnostics" ? withError.result.core?.lastError : null).toBe("network");
    // The core always sends its key-transparency and backup-log counters.
    for (const missing of ["kt", "backupLog"]) {
      const without = Object.fromEntries(Object.entries(DIAGNOSTICS).filter(([key]) => key !== missing));
      expect(decodeWorkerMessage({ id: 4, op: "diagnostics", ok: true, result: { core: without, loop: LOOP } })).toBeNull();
    }
    const none = decodeWorkerMessage({ id: 3, op: "diagnostics", ok: true, result: { core: null, loop: LOOP } });
    expect(none && "id" in none && none.ok && none.op === "diagnostics" ? none.result.core : "x").toBeNull();
  });

  test("malformed diagnostics are refused", () => {
    for (const result of [
      "{}",
      { core: DIAGNOSTICS },
      { core: { ...DIAGNOSTICS, drops: { ...DIAGNOSTICS.drops, mlsRefused: -1 } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, feedCounts: { ...DIAGNOSTICS.feedCounts, frames: "9" } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, feedCounts: undefined }, loop: LOOP },
      { core: { ...DIAGNOSTICS, loginRefillFailures: undefined }, loop: LOOP },
      { core: { ...DIAGNOSTICS, drops: { ...DIAGNOSTICS.drops, unsupported: 1.5 } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, drops: { ...DIAGNOSTICS.drops, wrongSlot: undefined } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, drops: { ...DIAGNOSTICS.drops, editWindowClosed: undefined } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, channel: undefined }, loop: LOOP },
      { core: { ...DIAGNOSTICS, kt: { ...DIAGNOSTICS.kt, peerRotations: -1 } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, kt: { ...DIAGNOSTICS.kt, devicesUnknown: undefined } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, kt: { ...DIAGNOSTICS.kt, rotationsLost: "0" } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, channel: { ...DIAGNOSTICS.channel, rejectedEntries: -1 } }, loop: LOOP },
      { core: { ...DIAGNOSTICS, lastError: 4 }, loop: LOOP },
      { core: { ...DIAGNOSTICS, lastError: "x".repeat(300) }, loop: LOOP },
      { core: DIAGNOSTICS, loop: { ...LOOP, quotaRefusals: undefined } }
    ]) {
      expect(decodeWorkerMessage({ id: 1, op: "diagnostics", ok: true, result })).toBeNull();
    }
  });

  test("feed control answers decode by operation", () => {
    const reconnect = decodeWorkerMessage({ id: 1, op: "feed.reconnect", ok: true, result: true });
    expect(reconnect && "id" in reconnect && reconnect.ok && reconnect.op === "feed.reconnect" ? reconnect.result : null).toBe(true);
    expect(decodeWorkerMessage({ id: 1, op: "feed.reconnect", ok: true, result: "yes" })).toBeNull();
    const ack = decodeWorkerMessage({ id: 2, op: "feed.acknowledgeSplitView", ok: true, result: { ...SNAPSHOT, feedSplitView: false } });
    expect(ack && "id" in ack && ack.ok && ack.op === "feed.acknowledgeSplitView" ? ack.result.feedSplitView : null).toBe(false);
    expect(decodeWorkerMessage({ id: 2, op: "feed.acknowledgeSplitView", ok: false, error: { code: "notLoggedIn" } })).toEqual({
      id: 2,
      op: "feed.acknowledgeSplitView",
      ok: false,
      error: { code: "notLoggedIn" }
    });
  });

  test("a feed refused for quota maps to the quota code", () => {
    expect(errorOf(new Error("remote:4"))).toBe("quota");
  });
});

const CHANNEL = { channel: "Y2hhbm5lbA", name: "QxChat announcements", description: undefined, open: true, health: "ok", treeSize: 5, headTimeMs: 9, posts: 1 };
const POST = { index: 4, author: "QxChat team", moderator: "bW9k", mine: false, day: 20393, replyTo: undefined, text: "Hello", removed: undefined };

/** Every field of `expected` is in `actual` with an equal value. */
function expectFields(actual: unknown, expected: Record<string, unknown>): void {
  expect(actual !== null && typeof actual === "object").toBe(true);
  for (const [key, value] of Object.entries(expected)) expect(actual !== null && typeof actual === "object" ? Reflect.get(actual, key) : undefined).toEqual(value);
}

function resultOf(message: WorkerMessage | null): unknown {
  return message && "id" in message && message.ok ? message.result : null;
}

describe("P2 rich conversations and P3 channel values", () => {
  test("the pinned mark decodes and is required", () => {
    const decoded = messagesOf([{ ...MESSAGE, pinned: true }]);
    const messages = decoded && "id" in decoded && decoded.ok && decoded.op === "conversations.page" ? decoded.result : [];
    expect(messages[0]?.pinned).toBe(true);
    const { pinned: _pinned, ...noPinned } = MESSAGE;
    expect(messagesOf([noPinned])).toBeNull();
  });

  test("quotes, edits and reactions decode with the message", () => {
    const decoded = messagesOf([
      { ...MESSAGE, edited: true, reactions: [{ emoji: "👍", count: 2, mine: true }], quote: { type: "text", id: "m0", author: PEER, snippet: "first line", truncated: false } },
      { ...MESSAGE, id: "m2", quote: { type: "unavailable", id: "m0" } },
      { ...MESSAGE, id: "m3", quote: { type: "unsupported", id: "m0", author: "me" } }
    ]);
    expect(decoded && "id" in decoded && decoded.ok && decoded.op === "conversations.page" ? decoded.result.map((m) => [m.edited, m.reactions, m.quote]) : null).toEqual([
      [true, [{ emoji: "👍", count: 2, mine: true }], { type: "text", id: "m0", author: PEER, snippet: "first line", truncated: false }],
      [false, [], { type: "unavailable", id: "m0" }],
      [false, [], { type: "unsupported", id: "m0", author: "me" }]
    ]);
  });

  test("a reaction outside the RGI allow-list, a hostile quote or a missing field is refused", () => {
    for (const emoji of ["x", "👍👍", "👍🏽x", "\u2764", "<img>", ""]) {
      expect(messagesOf([{ ...MESSAGE, reactions: [{ emoji, count: 1, mine: false }] }])).toBeNull();
    }
    expect(messagesOf([{ ...MESSAGE, reactions: Array.from({ length: 65 }, () => ({ emoji: "👍", count: 1, mine: false })) }])).toBeNull();
    expect(messagesOf([{ ...MESSAGE, quote: { type: "text", id: "m0", author: PEER, snippet: 7, truncated: false } }])).toBeNull();
    expect(messagesOf([{ ...MESSAGE, quote: { type: "forwarded", id: "m0" } }])).toBeNull();
    expect(messagesOf([{ ...MESSAGE, quote: { type: "unavailable", id: "../m0" } }])).toBeNull();
    const { edited: _edited, ...noEdited } = MESSAGE;
    expect(messagesOf([noEdited])).toBeNull();
  });

  test("send, toggle and history requests carry typed content only", () => {
    expect(decodeRequest({ id: 1, op: "conversations.send", contact: "c1", content: { type: "text", body: "re", replyTo: "m1" } })).toEqual({
      id: 1,
      op: "conversations.send",
      contact: conversationId("c1"),
      content: { type: "text", body: "re", replyTo: "m1" }
    });
    expectFields(decodeRequest({ id: 2, op: "conversations.send", contact: "c1", content: { type: "edit", target: "m1", body: "fixed" } }), { content: { type: "edit", target: "m1", body: "fixed" } });
    expectFields(decodeRequest({ id: 3, op: "conversations.toggleReaction", contact: "c1", target: "m1", emoji: "❤️" }), { emoji: "❤️" });
    expectFields(decodeRequest({ id: 4, op: "conversations.editHistory", contact: "c1", message: "m1" }), { message: "m1" });
    for (const bad of [
      { id: 5, op: "conversations.toggleReaction", contact: "c1", target: "m1", emoji: "\u2764" },
      { id: 6, op: "conversations.send", contact: "c1", content: { type: "reaction", target: "m1", emoji: "smile", add: true } },
      { id: 7, op: "conversations.send", contact: "c1", content: { type: "edit", target: "m1" } },
      { id: 8, op: "conversations.send", contact: "c1", content: { type: "delete", target: "m1" } },
      { id: 9, op: "conversations.send", contact: "c1", content: { type: "text", body: "x", replyTo: "m 1" } }
    ]) {
      expect(decodeRequest(bad)).toBeNull();
    }
  });

  test("settings decode with their closed values and bounds", () => {
    const account = { profile: "maximum", typing: false, readReceipts: true, defaultTimer: "day1", autoDownload: "never", notify: "off", voiceBitrate: "kbps16" };
    const device = { notificationsEnabled: false, mediaCacheMb: 750 };
    expect(resultOf(decodeWorkerMessage({ id: 1, op: "settings.get", ok: true, result: { account, device } }))).toEqual({ account, device });
    expect(resultOf(decodeWorkerMessage({ id: 2, op: "settings.conversation", ok: true, result: { typing: true, mutedUntilMs: 5 } }))).toEqual({ typing: true, mutedUntilMs: 5 });
    expect(resultOf(decodeWorkerMessage({ id: 3, op: "settings.setConversation", ok: true, result: { typing: false } }))).toEqual({ typing: false });
    // The core's own bounds, both kept.
    for (const mediaCacheMb of [128, 16_384]) expect(resultOf(decodeWorkerMessage({ id: 8, op: "settings.get", ok: true, result: { account, device: { ...device, mediaCacheMb } } }))).toEqual({ account, device: { ...device, mediaCacheMb } });
    for (const result of [
      { account: { ...account, profile: "paranoid" }, device },
      { account: { ...account, defaultTimer: "day2" }, device },
      { account, device: { ...device, mediaCacheMb: 127 } },
      { account, device: { ...device, mediaCacheMb: 16_385 } },
      { account: { ...account, typing: "no" }, device }
    ]) {
      expect(decodeWorkerMessage({ id: 4, op: "settings.set", ok: true, result })).toBeNull();
    }
    expect(decodeRequest({ id: 5, op: "settings.applyProfile", profile: "maximum" })).toEqual({ id: 5, op: "settings.applyProfile", profile: "maximum" });
    expect(decodeRequest({ id: 6, op: "settings.applyProfile", profile: "relaxed" })).toBeNull();
    expect(decodeRequest({ id: 7, op: "settings.setDevice", device: { notificationsEnabled: true, mediaCacheMb: 20 } })).toBeNull();
  });

  test("a conversation's notification content keeps its three values and refuses any other", () => {
    for (const notifyDetail of ["hidden", "sender", "senderAndText"]) {
      expect(resultOf(decodeWorkerMessage({ id: 1, op: "settings.conversation", ok: true, result: { typing: true, notifyDetail } }))).toEqual({ typing: true, notifyDetail });
      expect(decodeRequest({ id: 2, op: "settings.setConversation", contact: "c1", settings: { typing: true, notifyDetail } })).toEqual({
        id: 2,
        op: "settings.setConversation",
        contact: "c1",
        settings: { typing: true, notifyDetail }
      });
    }
    for (const notifyDetail of ["full", "", 1, true]) {
      expect(decodeWorkerMessage({ id: 3, op: "settings.conversation", ok: true, result: { typing: true, notifyDetail } })).toBeNull();
      expect(decodeRequest({ id: 4, op: "settings.setConversation", contact: "c1", settings: { typing: true, notifyDetail } })).toBeNull();
    }
  });

  test("channel status, posts and events decode; hostile ones are refused", () => {
    expectFields(snapshotOf(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result: { ...SNAPSHOT, channel: CHANNEL } })), { channel: CHANNEL });
    const page = resultOf(decodeWorkerMessage({ id: 2, op: "channel.posts", ok: true, result: { posts: [POST, { ...POST, index: 5, text: "", removed: "owner" }], before: 3 } }));
    expect(page).toEqual({ posts: [POST, { ...POST, index: 5, text: "", removed: "owner" }], before: 3 });
    const push = decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: [{ type: "channelUpdated" }, { type: "messageChanged", conversation: "c1", message: "m1" }, { type: "alarm", alarm: "channel-split-view" }] });
    expect(push && "push" in push && push.push === "events" ? push.events : null).toEqual([
      { type: "channelUpdated" },
      { type: "messageChanged", conversation: "c1", message: "m1" },
      { type: "alarm", alarm: "channel-split-view" }
    ]);
    for (const channel of [{ ...CHANNEL, health: "forked" }, { ...CHANNEL, treeSize: -1 }, { ...CHANNEL, open: "yes" }]) {
      expect(decodeWorkerMessage({ id: 3, op: "snapshot", ok: true, result: { ...SNAPSHOT, channel } })).toBeNull();
    }
    for (const result of [{ posts: [{ ...POST, removed: "admin" }] }, { posts: [{ ...POST, text: 5 }] }, { posts: Array.from({ length: 201 }, () => POST) }]) {
      expect(decodeWorkerMessage({ id: 4, op: "channel.posts", ok: true, result })).toBeNull();
    }
    expect(decodeRequest({ id: 5, op: "channel.posts", before: null, limit: 201, channel: null })).toBeNull();
    expect(decodeRequest({ id: 6, op: "channel.posts", before: 7, limit: 50, channel: null })).toEqual({ id: 6, op: "channel.posts", before: 7, limit: 50, channel: null });
    const ID = "A".repeat(43);
    expect(decodeRequest({ id: 7, op: "channel.posts", before: null, limit: 50, channel: ID })).toEqual({ id: 7, op: "channel.posts", before: null, limit: 50, channel: ID });
    expect(decodeRequest({ id: 8, op: "channel.posts", before: null, limit: 50, channel: "not an id" })).toBeNull();
    expect(decodeRequest({ id: 9, op: "channel.revokeModerator", channel: ID, moderator: "m" })).toEqual({ id: 9, op: "channel.revokeModerator", channel: ID, moderator: "m" });
    expect(decodeRequest({ id: 10, op: "channel.post", channel: ID, text: "hi", replyTo: null })).toEqual({ id: 10, op: "channel.post", channel: ID, text: "hi", replyTo: null });
    expect(decodeRequest({ id: 11, op: "channel.post", channel: "x", text: "hi", replyTo: null })).toBeNull();
    const roles = decodeWorkerMessage({ id: 12, op: "channel.role", ok: true, result: "owner" });
    expect(roles).toEqual({ id: 12, op: "channel.role", ok: true, result: "owner" });
    expect(decodeWorkerMessage({ id: 13, op: "channel.role", ok: true, result: "root" })).toBeNull();
    expect(decodeWorkerMessage({ id: 14, op: "channel.moderators", ok: true, result: [{ moderator: "m", name: "Bob", revoked: true }] })).toEqual({ id: 14, op: "channel.moderators", ok: true, result: [{ moderator: "m", name: "Bob", revoked: true }] });
    expect(decodeWorkerMessage({ id: 15, op: "channel.moderators", ok: true, result: [{ moderator: "m", name: "Bob" }] })).toBeNull();
  });

  test("witness health and its alarm decode", () => {
    for (const health of ["awaitingWitnesses", "notWitnessed"]) {
      expectFields(snapshotOf(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result: { ...SNAPSHOT, channel: { ...CHANNEL, health } } })), { channel: { ...CHANNEL, health } });
    }
    const push = decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: [{ type: "alarm", alarm: "channel-not-witnessed" }] });
    expect(push && "push" in push && push.push === "events" ? push.events : null).toEqual([{ type: "alarm", alarm: "channel-not-witnessed" }]);
  });

  test("an edit refused by the core keeps its own code", () => {
    expect(errorOf({ error: { code: "notEditable" } })).toBe("notEditable");
    expectFields(decodeWorkerMessage({ id: 1, op: "conversations.send", ok: false, error: { code: "notEditable" } }), { error: { code: "notEditable" } });
  });
});

describe("P2 attachments, unread counts and notifications", () => {
  const READY = { state: "ready", media: "md_1", pieces: 1, render: { detected: "webp", policy: "inlineImage", blobType: "image/webp" } };
  const VOICE_READY = { state: "ready", media: "md_2", pieces: 1, render: { detected: "voiceMemo", policy: "voiceMemo", blobType: "audio/opus" } };
  const ATTACHMENT = { type: "attachment", kind: "image", size: 120_000, expiresMs: 172_800_000, hasThumbnail: true };

  function stateOf(result: unknown): unknown {
    const decoded = decodeWorkerMessage({ id: 4, op: "attachments.state", ok: true, result });
    return decoded && "id" in decoded && decoded.ok && decoded.op === "attachments.state" ? decoded.result : null;
  }

  test("attachment messages and every viewer state decode", () => {
    const list = messagesOf([{ ...MESSAGE, content: ATTACHMENT }, { ...MESSAGE, id: "m2", content: { ...ATTACHMENT, kind: "file", name: "report.pdf", hasThumbnail: false } }]);
    expect(list && "id" in list && list.ok && list.op === "conversations.page" ? list.result.map((m) => m.content) : null).toEqual([
      ATTACHMENT,
      { ...ATTACHMENT, kind: "file", name: "report.pdf", hasThumbnail: false }
    ]);
    for (const full of [
      { state: "uploading", done: 1, total: 4, media: "md_2" },
      { state: "uploading", done: 0, total: 4 },
      { state: "remote" },
      { state: "scheduled" },
      { state: "downloading", done: 3, total: 3 },
      READY,
      VOICE_READY,
      { state: "expired" },
      { state: "failed", failure: "serverRefused" }
    ]) {
      expect(stateOf({ full, thumbnail: READY })).toEqual({ full, thumbnail: READY });
    }
    expect(stateOf({ full: { state: "remote" } })).toEqual({ full: { state: "remote" } });
  });

  test("hostile attachment values are refused", () => {
    for (const content of [
      { ...ATTACHMENT, size: 100_000_001 },
      { ...ATTACHMENT, kind: "script" },
      { ...ATTACHMENT, name: "x".repeat(200) },
      { ...ATTACHMENT, hasThumbnail: "yes" },
      { ...ATTACHMENT, expiresMs: -1 }
    ]) {
      expect(messagesOf([{ ...MESSAGE, content }])).toBeNull();
    }
    for (const full of [
      { state: "downloading", done: 5, total: 4 },
      { state: "ready", media: "md_1", pieces: 1, render: { ...READY.render, blobType: "text/html; charset=utf-8" } },
      { state: "ready", media: "md_1", pieces: 1, render: { ...READY.render, policy: "inlineHtml" } },
      { state: "ready", media: "../x", pieces: 1, render: READY.render },
      { state: "failed", failure: "unknown" },
      { state: "open" }
    ]) {
      expect(stateOf({ full })).toBeNull();
    }
    const opened = decodeWorkerMessage({ id: 5, op: "attachments.open", ok: true, result: "not bytes" });
    expect(opened).toBeNull();
  });

  test("the composer sends an image or a named file, nothing else", () => {
    const draft = { kind: "file", mime: "application/pdf", name: "report.pdf", bytes: new Uint8Array([1, 2]) };
    expect(decodeRequest({ id: 1, op: "attachments.send", contact: "c1", draft })).toEqual({ id: 1, op: "attachments.send", contact: conversationId("c1"), draft });
    for (const bad of [
      { ...draft, kind: "avatar" },
      { ...draft, kind: "video" },
      { ...draft, kind: "image" },
      { ...draft, bytes: new Uint8Array(0) },
      { ...draft, bytes: [1, 2] },
      { ...draft, name: "x".repeat(129) }
    ]) {
      expect(decodeRequest({ id: 1, op: "attachments.send", contact: "c1", draft: bad })).toBeNull();
    }
    expect(decodeRequest({ id: 2, op: "attachments.fetch", message: "m1", part: "thumbnail" })).toEqual({ id: 2, op: "attachments.fetch", message: messageIdOf("m1"), part: "thumbnail" });
    expect(decodeRequest({ id: 2, op: "attachments.fetch", message: "m1", part: "all" })).toBeNull();
    expect(decodeRequest({ id: 3, op: "media.wipe" })).toEqual({ id: 3, op: "media.wipe" });
  });

  test("unread counts and chat flags ride on the snapshot; hostile ones are refused", () => {
    for (const chatFlags of [[{ conversation: "../c", flags: { pinned: true, archived: false, markedUnread: false } }], [{ conversation: "c_1-AZ", flags: { pinned: 1, archived: false, markedUnread: false } }], [{ conversation: "c_1-AZ", flags: { pinned: true, archived: false, markedUnread: false, nickname: "n".repeat(65) } }], undefined]) {
      expect(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result: { ...SNAPSHOT, chatFlags } })).toBeNull();
    }
    for (const unread of [[{ conversation: "c_1-AZ", unread: -1 }], [{ conversation: "../c", unread: 1 }], undefined]) {
      expect(decodeWorkerMessage({ id: 1, op: "snapshot", ok: true, result: { ...SNAPSHOT, unread } })).toBeNull();
    }
  });

  test("notification events carry only what the core allowed", () => {
    const event = { type: "notification", conversation: "c_1-AZ", message: "m1", unread: 3, content: { type: "newMessage" } };
    const push = decodeWorkerMessage({ push: "events", events: [event, { type: "attachment", message: "m1" }], snapshot: SNAPSHOT });
    expect(push && "push" in push && push.push === "events" ? push.events : null).toEqual([{ ...event, silent: false }, { type: "attachment", message: messageIdOf("m1") }]);
    for (const content of [{ type: "everything", text: "x" }, { type: "sender" }, { type: "senderAndText", name: "A", text: "x".repeat(600) }]) {
      expect(decodeWorkerMessage({ push: "events", events: [{ ...event, content }], snapshot: SNAPSHOT })).toBeNull();
    }
  });
});

describe("calls", () => {
  const call = "A".repeat(43);
  const events = (list: unknown[]) => decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: list });

  test("call events decode", () => {
    const list = [
      { type: "callIncoming", call, conversation: "c_1-AZ", media: { audio: true, video: true, screen: false } },
      { type: "callMissed", conversation: "c_1-AZ", media: { audio: true, video: false, screen: false } },
      { type: "callState", call, state: { state: "ended", end: { reason: "refused", refusal: "capacityFull" } } },
      { type: "callState", call, state: { state: "ended", end: { reason: "unreachable" } } },
      { type: "callPeer", call, peer: 7, change: "verified" },
      { type: "callMediaState", call, peer: 7, media: { microphone: true, camera: false, screen: false, deafened: false } },
      { type: "callRelay", call, message: { kind: "turn", expires: 1_700_007_200, username: "1700007200:AAEC", password: "pw", urls: ["turn:127.0.0.1:3478?transport=udp"] } },
      { type: "callRelay", call, message: { kind: "answer", sdp: "v=0\r\n" } },
      { type: "callRelay", call, message: { kind: "streams", changes: [{ change: "added", stream: 1, owner: 7, kind: "video", slot: "3" }, { change: "removed", stream: 2 }] } }
    ];
    const decoded = events(list);
    expect(decoded && "push" in decoded && decoded.push === "events" ? decoded.events : null).toEqual(list);
  });

  test("hostile call events are refused", () => {
    for (const bad of [
      { type: "callIncoming", call: "short", conversation: "c_1-AZ", media: { audio: true, video: true, screen: false } },
      { type: "callState", call, state: { state: "ended", end: { reason: "refused", refusal: "whatever" } } },
      { type: "callState", call, state: { state: "dialing" } },
      { type: "callPeer", call, peer: -1, change: "joined" },
      { type: "callRelay", call, message: { kind: "turn", expires: 1, username: "u", password: "p", urls: ["https://example.org/"] } },
      { type: "callRelay", call, message: { kind: "turn", expires: 1, username: "u".repeat(129), password: "p", urls: [] } },
      { type: "callRelay", call, message: { kind: "streams", changes: [{ change: "added", stream: 1, owner: 7, kind: "video", slot: "x".repeat(17) }] } },
      { type: "callRelay", call, message: { kind: "streams", changes: [{ change: "added", stream: 1, owner: 7, kind: "data", slot: "3" }] } },
      { type: "callRelay", call, message: { kind: "offer", sdp: "v=0" } },
      { type: "callSignal", call, from: 7, payload: new Uint8Array(1) }
    ]) {
      expect(events([bad])).toBeNull();
    }
  });

  test("call requests are checked", () => {
    expect(decodeRequest({ id: 1, op: "calls.start", contact: "c_1-AZ", media: { audio: true, video: false } })).toEqual({
      id: 1,
      op: "calls.start",
      contact: conversationId("c_1-AZ"),
      media: { audio: true, video: false }
    });
    expect(decodeRequest({ id: 2, op: "calls.hangUp", call })).toEqual({ id: 2, op: "calls.hangUp", call: callId(call) });
    expect(decodeRequest({ id: 3, op: "calls.setTier", tier: 1000 })).toEqual({ id: 3, op: "calls.setTier", tier: 1000 });
    expect(decodeRequest({ id: 3, op: "calls.setTier", tier: 999 })).toBeNull();
    expect(decodeRequest({ id: 4, op: "calls.offer", sdp: "a".repeat(12_001) })).toBeNull();
    expect(decodeRequest({ id: 5, op: "calls.accept", call: "x" })).toBeNull();
  });

  test("call answers decode by operation", () => {
    const counts = {
      encrypted: 5, decrypted: 4, malformed: 0, unknownKey: 1, replayed: 0, authFailed: 0, badPadding: 0, wrongSender: 0,
      unverified: 2, statements: 3, statementsDropped: 0, statementsRefused: 1, statementsMissing: 0,
      manifests: 0, manifestsRefused: 0, manifestsMissing: 0, liveUnverified: 0
    };
    const decoded = decodeWorkerMessage({ id: 1, op: "calls.frameCounts", ok: true, result: counts });
    expect(decoded && "id" in decoded && decoded.ok && decoded.op === "calls.frameCounts" ? decoded.result : null).toEqual(counts);
    expect(decodeWorkerMessage({ id: 1, op: "calls.frameCounts", ok: true, result: { ...counts, encrypted: -1 } })).toBeNull();
    expect(decodeWorkerMessage({ id: 2, op: "calls.start", ok: true, result: call })).toEqual({ id: 2, op: "calls.start", ok: true, result: callId(call) });
    expect(decodeWorkerMessage({ id: 3, op: "calls.hangUp", ok: true, result: "done" })).toBeNull();
  });

  test("frame statements and slot owners cross the boundary bounded", () => {
    const message = new Uint8Array(4 + 4096);
    expect(decodeRequest({ id: 1, op: "calls.statement", message })).toEqual({ id: 1, op: "calls.statement", message });
    expect(decodeRequest({ id: 1, op: "calls.statement", message: new Uint8Array(4 + 4097) })).toBeNull();
    expect(decodeRequest({ id: 1, op: "calls.statement", message: [1, 2, 3, 4] })).toBeNull();
    expect(decodeRequest({ id: 2, op: "calls.slotOwner", slot: 3, owner: 9 })).toEqual({ id: 2, op: "calls.slotOwner", slot: 3, owner: 9 });
    expect(decodeRequest({ id: 2, op: "calls.slotOwner", slot: 3, owner: null })).toEqual({ id: 2, op: "calls.slotOwner", slot: 3, owner: null });
    expect(decodeRequest({ id: 2, op: "calls.slotOwner", slot: 64, owner: 9 })).toBeNull();
    expect(decodeRequest({ id: 2, op: "calls.slotOwner", slot: 3, owner: 2 ** 32 })).toBeNull();
    const pushed = decodeWorkerMessage({ push: "statements", messages: [new Uint8Array(2500)] });
    expect(pushed && "push" in pushed && pushed.push === "statements" ? pushed.messages.map((m) => m.length) : null).toEqual([2500]);
    expect(decodeWorkerMessage({ push: "statements", messages: Array.from({ length: 9 }, () => new Uint8Array(1)) })).toBeNull();
    expect(decodeWorkerMessage({ push: "statements", messages: ["x"] })).toBeNull();
  });
  test("the view of a group call crosses with its members, bounded", () => {
    const view = {
      call, conversation: "c_1-AZ", direction: "outgoing", state: { state: "active" }, media: { audio: true, video: true, screen: false },
      createdMs: 5, room: false, group: true, peer: 3,
      peers: [{ peer: 7, leaf: 2, verified: true, media: { microphone: true, camera: false, screen: true, deafened: false }, name: "Bob" }, { peer: 9, verified: false }]
    };
    expect(decodeRequest({ id: 1, op: "calls.view", call })).toEqual({ id: 1, op: "calls.view", call: callId(call) });
    expect(decodeRequest({ id: 1, op: "calls.view", call: "x" })).toBeNull();
    const decoded = decodeWorkerMessage({ id: 1, op: "calls.view", ok: true, result: view });
    expect(decoded && "id" in decoded && decoded.ok && decoded.op === "calls.view" ? decoded.result : "none").toEqual(view);
    expect(decodeWorkerMessage({ id: 1, op: "calls.view", ok: true, result: null })).toEqual({ id: 1, op: "calls.view", ok: true, result: null });
    expect(decodeWorkerMessage({ id: 1, op: "calls.view", ok: true, result: { ...view, peers: [{ peer: 7, verified: true, name: "n".repeat(65) }] } })).toBeNull();
    expect(decodeWorkerMessage({ id: 1, op: "calls.view", ok: true, result: { ...view, group: "yes" } })).toBeNull();
  });

  test("screen sharing requests and the relay's answer are checked", () => {
    expect(decodeRequest({ id: 1, op: "calls.screen" })).toEqual({ id: 1, op: "calls.screen" });
    expect(decodeRequest({ id: 2, op: "calls.setScreenTier", tier: 2500, fps: 30 })).toEqual({ id: 2, op: "calls.setScreenTier", tier: 2500, fps: 30 });
    expect(decodeRequest({ id: 2, op: "calls.setScreenTier", tier: 6000, fps: 60 })).toEqual({ id: 2, op: "calls.setScreenTier", tier: 6000, fps: 60 });
    expect(decodeRequest({ id: 2, op: "calls.setScreenTier", tier: 3000, fps: 30 })).toBeNull();
    expect(decodeRequest({ id: 2, op: "calls.setScreenTier", tier: 2500 })).toBeNull();
    expect(decodeRequest({ id: 2, op: "calls.setScreenTier", tier: 2500, fps: 0 })).toBeNull();
    expect(decodeWorkerMessage({ id: 1, op: "calls.screen", ok: true, result: null })).toEqual({ id: 1, op: "calls.screen", ok: true, result: null });
    const admitted = [{ type: "callRelay", call, message: { kind: "screen", admitted: true } }];
    const decoded = events(admitted);
    expect(decoded && "push" in decoded && decoded.push === "events" ? decoded.events : null).toEqual(admitted);
    expect(events([{ type: "callRelay", call, message: { kind: "screen", admitted: "yes" } }])).toBeNull();
  });

  test("the self-view choice crosses as one of four corners", () => {
    const view = { hidden: true, corner: "topStart" };
    expect(decodeRequest({ id: 1, op: "calls.selfView" })).toEqual({ id: 1, op: "calls.selfView" });
    expect(decodeRequest({ id: 2, op: "calls.setSelfView", view })).toEqual({ id: 2, op: "calls.setSelfView", view });
    expect(decodeRequest({ id: 2, op: "calls.setSelfView", view: { hidden: true, corner: "middle" } })).toBeNull();
    expect(decodeRequest({ id: 2, op: "calls.setSelfView", view: { hidden: 1, corner: "topEnd" } })).toBeNull();
    for (const op of ["calls.selfView", "calls.setSelfView"]) {
      expect(decodeWorkerMessage({ id: 3, op, ok: true, result: view })).toEqual({ id: 3, op, ok: true, result: view });
      expect(decodeWorkerMessage({ id: 3, op, ok: true, result: { hidden: false } })).toBeNull();
    }
  });

  test("host controls and their events are checked", () => {
    const member = "B".repeat(43);
    const view = { waitingRoom: true, host: true, canJoin: true, mustAsk: false, waitingSelf: false, waiting: [member], removed: [] };
    expect(decodeRequest({ id: 1, op: "calls.admit", call, member })).toEqual({ id: 1, op: "calls.admit", call: callId(call), member: contactKeyId(member) });
    expect(decodeRequest({ id: 2, op: "calls.remove", call, member: "short" })).toBeNull();
    expect(decodeWorkerMessage({ id: 3, op: "calls.hostView", ok: true, result: view })).toEqual({ id: 3, op: "calls.hostView", ok: true, result: view });
    expect(decodeWorkerMessage({ id: 3, op: "calls.hostView", ok: true, result: { ...view, waiting: ["short"] } })).toBeNull();
    const list = [
      { type: "callHost", call, event: { kind: "admitted" } },
      { type: "callHost", call, event: { kind: "muteRequested", by: member } },
      { type: "callHost", call, event: { kind: "moved" } }
    ];
    const decoded = events(list);
    expect(decoded && "push" in decoded && decoded.push === "events" ? decoded.events : null).toEqual(list);
    expect(events([{ type: "callHost", call, event: { kind: "unknown" } }])).toBeNull();
    expect(events([{ type: "callHost", call, event: { kind: "muteRequested", by: "short" } }])).toBeNull();
  });
});

describe("P4 key transparency, badges and typing", () => {
  test("key-transparency and badge alarms are known to the page and keep their conversation", () => {
    for (const kind of ["kt-map-split-view", "contact-key-withheld", "contact-key-mismatch", "contact-key-conflict", "badge-key-duplicate", "conversation-foreign-member", "backup-log-mismatch"]) {
      expect(ALARM_KINDS).toContain(kind);
    }
    const pushed = decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: [{ type: "alarm", alarm: "contact-key-mismatch", conversation: "c1" }] });
    expect(pushed && "push" in pushed && pushed.push === "events" ? pushed.events : null).toEqual([{ type: "alarm", alarm: "contact-key-mismatch", conversation: conversationId("c1") }]);
  });

  test("a typing event decodes; one batch with it is no longer refused whole", () => {
    const events = [
      { type: "typingChanged", conversation: "c1", typing: true },
      { type: "message", conversation: "c1", message: "m1" }
    ];
    const pushed = decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events });
    expect(pushed && "push" in pushed && pushed.push === "events" ? pushed.events[0] : null).toEqual({ type: "typingChanged", conversation: conversationId("c1"), typing: true });
    for (const bad of [{ type: "typingChanged", conversation: "c1" }, { type: "typingChanged", conversation: "../c", typing: false }, { type: "typingChanged", conversation: "c1", typing: "yes" }]) {
      expect(decodeWorkerMessage({ push: "events", snapshot: SNAPSHOT, events: [bad] })).toBeNull();
    }
  });

  test("badge and typing requests carry valid names and ids only", () => {
    expect(decodeRequest({ id: 1, op: "contacts.setBadge", contact: "c1", badge: "seniority", shown: true, extra: 1 })).toEqual({ id: 1, op: "contacts.setBadge", contact: conversationId("c1"), badge: "seniority", shown: true });
    expect(decodeRequest({ id: 2, op: "contacts.badges", contact: "c1" })).toEqual({ id: 2, op: "contacts.badges", contact: conversationId("c1") });
    expect(decodeRequest({ id: 3, op: "conversations.setOpen", contact: null })).toEqual({ id: 3, op: "conversations.setOpen", contact: null });
    expect(decodeRequest({ id: 4, op: "conversations.typing", contact: "c1" })?.op).toBe("conversations.typing");
    for (const badge of ["Early", "x".repeat(33), "", "a b", 3]) expect(decodeRequest({ id: 5, op: "contacts.setBadge", contact: "c1", badge, shown: true })).toBeNull();
    expect(decodeRequest({ id: 6, op: "contacts.setBadge", contact: "c1", badge: "early" })).toBeNull();
    expect(decodeRequest({ id: 7, op: "conversations.setOpen" })).toBeNull();
  });

  test("badge answers are bounded to two per side", () => {
    const ok = decodeWorkerMessage({ id: 1, op: "contacts.badges", ok: true, result: { shown: ["early"], peer: ["seniority", "vip"] } });
    expect(ok && "id" in ok && ok.ok && ok.op === "contacts.badges" ? ok.result : null).toEqual({ shown: ["early"], peer: ["seniority", "vip"] });
    for (const result of [{ shown: [], peer: ["a", "b", "c"] }, { shown: ["<b>"], peer: [] }, { shown: [] }, ["early"]]) {
      expect(decodeWorkerMessage({ id: 1, op: "contacts.setBadge", ok: true, result })).toBeNull();
    }
    expect(decodeWorkerMessage({ id: 2, op: "conversations.typing", ok: true, result: 1 })).toBeNull();
  });
});

describe("profile pictures and delete for everyone", () => {
  const resultOf = (m: WorkerMessage | null): unknown => (m && "id" in m && m.ok ? m.result : undefined);

  test("avatar requests and answers carry bounded bytes or null", () => {
    const webp = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]);
    expect(decodeRequest({ id: 1, op: "profile.setAvatar", image: webp })).toEqual({ id: 1, op: "profile.setAvatar", image: webp });
    expect(decodeRequest({ id: 2, op: "profile.setAvatar", image: null })).toEqual({ id: 2, op: "profile.setAvatar", image: null });
    expect(decodeRequest({ id: 3, op: "profile.contactAvatar", contact: "c1" })).toEqual({ id: 3, op: "profile.contactAvatar", contact: conversationId("c1") });
    expect(decodeRequest({ id: 4, op: "profile.avatar" })).toEqual({ id: 4, op: "profile.avatar" });
    for (const bad of [
      { id: 5, op: "profile.setAvatar", image: new Uint8Array(64 * 1024 + 1) },
      { id: 6, op: "profile.setAvatar", image: new Uint8Array(0) },
      { id: 7, op: "profile.setAvatar", image: [1, 2] },
      { id: 8, op: "profile.setAvatar" },
      { id: 9, op: "profile.contactAvatar", contact: "../c1" }
    ]) {
      expect(decodeRequest(bad)).toBeNull();
    }
    expect(resultOf(decodeWorkerMessage({ id: 10, op: "profile.contactAvatar", ok: true, result: webp }))).toEqual(webp);
    expect(decodeWorkerMessage({ id: 11, op: "profile.avatar", ok: true, result: null })).toEqual({ id: 11, op: "profile.avatar", ok: true, result: null });
    expect(decodeWorkerMessage({ id: 12, op: "profile.setAvatar", ok: true, result: "webp" })).toBeNull();
    expect(decodeWorkerMessage({ id: 13, op: "profile.avatar", ok: true, result: new Uint8Array(64 * 1024 + 1) })).toBeNull();
  });

  test("a group image request names one group, its answer is bounded bytes or null", () => {
    const webp = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]);
    for (const bad of [{ id: 1, op: "groups.image", group: "../c1" }, { id: 2, op: "groups.image" }]) expect(decodeRequest(bad)).toBeNull();
    expect(decodeWorkerMessage({ id: 3, op: "groups.image", ok: true, result: "webp" })).toBeNull();
    expect(decodeWorkerMessage({ id: 4, op: "groups.image", ok: true, result: new Uint8Array(64 * 1024 + 1) })).toBeNull();
    expect(decodeRequest({ id: 5, op: "groups.image", group: "g1" })).toEqual({ id: 5, op: "groups.image", group: conversationId("g1") });
    expect(resultOf(decodeWorkerMessage({ id: 6, op: "groups.image", ok: true, result: webp }))).toEqual(webp);
    expect(decodeWorkerMessage({ id: 7, op: "groups.image", ok: true, result: null })).toEqual({ id: 7, op: "groups.image", ok: true, result: null });
  });

  test("a delete for everyone names one valid message", () => {
    expect(decodeRequest({ id: 1, op: "conversations.deleteForEveryone", contact: "c1", target: "m1" })).toEqual({ id: 1, op: "conversations.deleteForEveryone", contact: conversationId("c1"), target: messageIdOf("m1") });
    expect(decodeRequest({ id: 2, op: "conversations.deleteForEveryone", contact: "c1" })).toBeNull();
    expect(decodeRequest({ id: 3, op: "conversations.deleteForEveryone", contact: "c1", target: "../m" })).toBeNull();
  });
});

describe("groups, polls and profiles", () => {
  const KEY = "K".repeat(43);
  const DETAIL = {
    members: [
      { member: KEY, displayName: "Bob", role: "admin", devices: 2, leaves: [7, 9], me: false, mutedUntilMs: 9, verified: true },
      { member: "M".repeat(43), devices: 1, leaves: [11], me: true, verified: false }
    ],
    policy: { kind: "community", join: "approval", locked: false, slowModeSeconds: 30, memberCap: 1000, timer: "off", bans: 1, callsEnabled: true, callsAdminsOnly: false },
    requests: [{ request: "cmVx", displayName: "Eve", invite: "aW52" }],
    links: [{ invite: "aW52", uses: 5, used: 2, approval: true, expiresDay: 20500 }],
    about: { description: "Saturday climbs.", image: new Uint8Array([1, 2, 3]), hasImage: true, mayEdit: false },
    bans: [KEY],
    log: [
      { atMs: 5, actor: KEY, action: { banned: { member: KEY } } },
      { atMs: 6, actor: KEY, action: "settingsChanged" },
      { atMs: 7, actor: KEY, action: { roleChanged: { member: KEY } } }
    ],
    names: [[KEY, "Bob"]],
    badges: [[KEY, ["early"]]],
    fingerprint: { words: ["acorn", "basin", "cobalt", "dune", "ember", "fjord"], epoch: 4 }
  };

  test("a group's detail decodes; a hostile one is refused", () => {
    const ok = decodeWorkerMessage({ id: 1, op: "groups.detail", ok: true, result: DETAIL });
    expect(ok && "id" in ok && ok.ok && ok.op === "groups.detail" ? [ok.result.fingerprint, ok.result.policy.callsAdminsOnly] : null).toEqual([DETAIL.fingerprint, false]);
    expect(ok && "id" in ok && ok.ok && ok.op === "groups.detail" ? ok.result.log.map((e) => e.action) : null).toEqual([{ banned: { member: KEY } }, "settingsChanged", { roleChanged: { member: KEY, role: undefined } }]);
    for (const bad of [
      { ...DETAIL, members: [{ ...DETAIL.members[0], role: "god" }] },
      { ...DETAIL, log: [{ atMs: 1, actor: KEY, action: { added: { member: KEY }, removed: { member: KEY } } }] },
      { ...DETAIL, log: [{ atMs: 1, actor: KEY, action: { promoted: { member: KEY } } }] },
      { ...DETAIL, policy: { ...DETAIL.policy, join: "anyone" } },
      { ...DETAIL, policy: { ...DETAIL.policy, callsAdminsOnly: 1 } },
      { ...DETAIL, policy: { ...DETAIL.policy, callsAdminsOnly: undefined } },
      { ...DETAIL, fingerprint: undefined },
      { ...DETAIL, fingerprint: { ...DETAIL.fingerprint, words: DETAIL.fingerprint.words.slice(1) } },
      { ...DETAIL, fingerprint: { ...DETAIL.fingerprint, words: [...DETAIL.fingerprint.words, "glade"] } },
      { ...DETAIL, fingerprint: { ...DETAIL.fingerprint, words: [...DETAIL.fingerprint.words.slice(1), 7] } },
      { ...DETAIL, fingerprint: { ...DETAIL.fingerprint, words: [...DETAIL.fingerprint.words.slice(1), ""] } },
      { ...DETAIL, fingerprint: { ...DETAIL.fingerprint, epoch: -1 } },
      { ...DETAIL, bans: ["../x"] },
      { ...DETAIL, links: [{ ...DETAIL.links[0], invite: "../x" }] },
      { ...DETAIL, links: Array.from({ length: 17 }, () => DETAIL.links[0]) },
      { ...DETAIL, about: { ...DETAIL.about, description: "d".repeat(513) } },
      { ...DETAIL, about: { ...DETAIL.about, image: "aGk=" } },
      { ...DETAIL, about: { ...DETAIL.about, image: new Uint8Array(64 * 1024 + 1) } },
      { ...DETAIL, about: { ...DETAIL.about, mayEdit: "yes" } },
      { ...DETAIL, policy: { ...DETAIL.policy, callsEnabled: "yes" } },
      { ...DETAIL, members: [{ ...DETAIL.members[0], verified: "yes" }] },
      { ...DETAIL, badges: [[KEY, ["early", "artist", "staff"]]] },
      { ...DETAIL, badges: [[KEY, ["Not A Badge"]]] },
      { ...DETAIL, badges: [["../x", ["early"]]] },
      { ...DETAIL, names: [[KEY]] },
      { ...DETAIL, names: [["../x", "Bob"]] },
      { ...DETAIL, names: [[KEY, "x".repeat(257)]] }
    ]) {
      expect(decodeWorkerMessage({ id: 1, op: "groups.detail", ok: true, result: bad })).toBeNull();
    }
  });

  test("an invite preview and the calls switch decode; a hostile one is refused", () => {
    const preview = { title: "Book club", kind: "classic", approval: true, uses: 5, expiresDay: 20_400 };
    const ok = decodeWorkerMessage({ id: 1, op: "groups.preview", ok: true, result: preview });
    expect(ok && "id" in ok && ok.ok && ok.op === "groups.preview" ? ok.result : null).toEqual(preview);
    for (const bad of [{ ...preview, kind: "secret" }, { ...preview, approval: 1 }, { ...preview, title: "x".repeat(257) }, { ...preview, expiresDay: -1 }, null]) {
      expect(decodeWorkerMessage({ id: 1, op: "groups.preview", ok: true, result: bad })).toBeNull();
    }
    expect(decodeRequest({ id: 1, op: "groups.preview", link: "x".repeat(4097) })).toBeNull();
    const change = decodeRequest({ id: 1, op: "groups.change", group: "g_1", change: { kind: "policy", change: { callsEnabled: false } } });
    expect(change && change.op === "groups.change" ? change.change : null).toEqual({ kind: "policy", change: { callsEnabled: false } });
    expect(decodeRequest({ id: 1, op: "groups.change", group: "g_1", change: { kind: "policy", change: { callsEnabled: "off" } } })).toBeNull();
    const only = decodeRequest({ id: 1, op: "groups.change", group: "g_1", change: { kind: "policy", change: { callsAdminsOnly: true } } });
    expect(only && only.op === "groups.change" ? only.change : null).toEqual({ kind: "policy", change: { callsAdminsOnly: true } });
    expect(decodeRequest({ id: 1, op: "groups.change", group: "g_1", change: { kind: "policy", change: { callsAdminsOnly: "yes" } } })).toBeNull();
  });

  test("group verification and badges decode; a hostile answer or request is refused", () => {
    const words = ["acorn", "basin", "cobalt", "dune", "ember", "fjord", "glade", "harbor"];
    const digits = "0".repeat(60);
    for (const bad of [{ digits, words: words.slice(1) }, { digits: "12", words }, { digits, words: [...words.slice(1), 3] }]) {
      expect(decodeWorkerMessage({ id: 1, op: "groups.memberSafety", ok: true, result: bad })).toBeNull();
    }
    expect(decodeWorkerMessage({ id: 1, op: "groups.setBadge", ok: true, result: ["early", "artist", "staff"] })).toBeNull();
    expect(decodeRequest({ id: 2, op: "groups.setBadge", group: "g_1", badge: "Early", shown: true })).toBeNull();
    expect(decodeRequest({ id: 2, op: "groups.setVerified", group: "g_1", member: "../x", verified: true })).toBeNull();
    const ok = decodeWorkerMessage({ id: 1, op: "groups.memberSafety", ok: true, result: { digits, words } });
    expect(ok && "id" in ok && ok.ok && ok.op === "groups.memberSafety" ? ok.result.words : null).toEqual(words);
    expect(decodeRequest({ id: 3, op: "groups.setVerified", group: "g_1", member: KEY, verified: true })).toEqual({ id: 3, op: "groups.setVerified", group: conversationId("g_1"), member: contactKeyId(KEY), verified: true });
    expect(decodeRequest({ id: 4, op: "groups.setBadge", group: "g_1", badge: "early", shown: false })).not.toBeNull();
  });

  test("group changes decode by kind, an unknown kind or a long delete is refused", () => {
    const req = decodeRequest({ id: 2, op: "groups.change", group: "g_1", change: { kind: "mute", member: KEY, untilMs: null } });
    expect(req).toEqual({ id: 2, op: "groups.change", group: conversationId("g_1"), change: { kind: "mute", member: contactKeyId(KEY), untilMs: null } });
    expect(decodeRequest({ id: 2, op: "groups.change", group: "g_1", change: { kind: "promote", member: KEY } })).toBeNull();
    expect(decodeRequest({ id: 2, op: "groups.change", group: "g_1", change: { kind: "revokeLink", invite: "aW52" } })).not.toBeNull();
    expect(decodeRequest({ id: 2, op: "groups.change", group: "g_1", change: { kind: "revokeLink", invite: "../x" } })).toBeNull();
    expect(decodeRequest({ id: 2, op: "groups.change", group: "g_1", change: { kind: "delete", targets: Array.from({ length: 17 }, (_, i) => `m${i}`) } })).toBeNull();
  });

  test("the description and the image of a group decode; a long or wrong one is refused", () => {
    const ok = decodeWorkerMessage({ id: 1, op: "groups.detail", ok: true, result: { ...DETAIL, about: { image: null, hasImage: false, mayEdit: true } } });
    expect(ok && "id" in ok && ok.ok && ok.op === "groups.detail" ? ok.result.about : null).toEqual({ description: null, image: null, hasImage: false, mayEdit: true });
    const change = (c: unknown) => decodeRequest({ id: 2, op: "groups.change", group: "g_1", change: c });
    expect(change({ kind: "description", description: "Saturday climbs." })).not.toBeNull();
    expect(change({ kind: "image", image: new Uint8Array([1]) })).not.toBeNull();
    expect(change({ kind: "image", image: null })).not.toBeNull();
    for (const bad of [{ kind: "description", description: "d".repeat(513) }, { kind: "description" }, { kind: "image", image: new Uint8Array(64 * 1024 + 1) }, { kind: "image", image: "aGk=" }]) {
      expect(change(bad)).toBeNull();
    }
  });

  test("a text with mentions and a poll travel; a poll of 11 answers is refused", () => {
    const send = decodeRequest({ id: 3, op: "conversations.send", contact: "g_1", content: { type: "text", body: "hi @Bob", mentions: [KEY], everyone: false } });
    expect(send && send.op === "conversations.send" ? send.content : null).toEqual({ type: "text", body: "hi @Bob", mentions: [contactKeyId(KEY)], everyone: false });
    const poll = { question: "Where?", options: ["a", "b"], multi: false };
    expect(decodeRequest({ id: 4, op: "polls.create", group: "g_1", poll })).not.toBeNull();
    expect(decodeRequest({ id: 4, op: "polls.create", group: "g_1", poll: { ...poll, options: Array.from({ length: 11 }, (_, i) => `o${i}`) } })).toBeNull();
  });

  test("a profile with status decodes; an accent past 0xffffff or an unknown status is refused", () => {
    const profile = { displayName: "Alice", bio: "Hi", pronouns: "she/her", status: { kind: "doNotDisturb", text: "Focus", expiresAtMs: 10 } };
    const ok = decodeWorkerMessage({ id: 5, op: "profile.get", ok: true, result: profile });
    expect(ok && "id" in ok && ok.ok && ok.op === "profile.get" ? ok.result : null).toEqual(profile);
    expect(decodeWorkerMessage({ id: 5, op: "profile.get", ok: true, result: { ...profile, accent: 0x1000000 } })).toBeNull();
    expect(decodeWorkerMessage({ id: 5, op: "profile.get", ok: true, result: { ...profile, status: { kind: "gone" } } })).toBeNull();
    expect(decodeRequest({ id: 6, op: "settings.setConversation", contact: "c_1-AZ", settings: { typing: true, profile: "nameOnly" } })).toEqual({ id: 6, op: "settings.setConversation", contact: conversationId("c_1-AZ"), settings: { typing: true, profile: "nameOnly" } });
  });
});

describe("wave 1 acts: forward, pins, receipts, delete for me", () => {
  test("a forward names one message and one to eight distinct conversations", () => {
    expect(decodeRequest({ id: 1, op: "conversations.forward", message: "m1", targets: ["c1", "c2"] })).toEqual({ id: 1, op: "conversations.forward", message: messageIdOf("m1"), targets: [conversationId("c1"), conversationId("c2")] });
    expect(decodeRequest({ id: 2, op: "conversations.forward", message: "m1", targets: [] })).toBeNull();
    expect(decodeRequest({ id: 3, op: "conversations.forward", message: "m1", targets: Array.from({ length: 9 }, (_, i) => `c${i}`) })).toBeNull();
    expect(decodeRequest({ id: 4, op: "conversations.forward", message: "../m", targets: ["c1"] })).toBeNull();
    expect(decodeRequest({ id: 5, op: "conversations.forwardInfo", message: "m1" })).toEqual({ id: 5, op: "conversations.forwardInfo", message: messageIdOf("m1") });
  });

  test("pin, unpin and the pinned list", () => {
    expect(decodeRequest({ id: 1, op: "pins.pin", conversation: "c1", message: "m1" })).toEqual({ id: 1, op: "pins.pin", conversation: conversationId("c1"), message: messageIdOf("m1") });
    expect(decodeRequest({ id: 2, op: "pins.unpin", conversation: "c1", message: "m1" })?.op).toBe("pins.unpin");
    expect(decodeRequest({ id: 3, op: "pins.list", conversation: "c1" })).toEqual({ id: 3, op: "pins.list", conversation: conversationId("c1") });
    expect(decodeRequest({ id: 4, op: "pins.pin", conversation: "c1" })).toBeNull();
    const messages = decodeWorkerMessage({ id: 5, op: "pins.list", ok: true, result: [{ ...MESSAGE, pinned: true }] });
    expect(messages && isOkResponse(messages as WorkerResponse, "pins.list")).toBe(true);
    const tooMany = decodeWorkerMessage({ id: 5, op: "pins.list", ok: true, result: Array.from({ length: 11 }, () => MESSAGE) });
    expect(tooMany).toBeNull();
    expect(decodeWorkerMessage({ id: 6, op: "pins.pin", ok: true, result: null })).toEqual({ id: 6, op: "pins.pin", ok: true, result: null });
  });

  test("delete for me names at least one message", () => {
    expect(decodeRequest({ id: 1, op: "conversations.deleteLocal", contact: "c1", messages: ["m1", "m2"] })).toEqual({ id: 1, op: "conversations.deleteLocal", contact: conversationId("c1"), messages: [messageIdOf("m1"), messageIdOf("m2")] });
    expect(decodeRequest({ id: 2, op: "conversations.deleteLocal", contact: "c1", messages: [] })).toBeNull();
    expect(decodeWorkerMessage({ id: 3, op: "conversations.deleteLocal", ok: true, result: 2 })).toEqual({ id: 3, op: "conversations.deleteLocal", ok: true, result: 2 });
    expect(decodeWorkerMessage({ id: 3, op: "conversations.deleteLocal", ok: true, result: -1 })).toBeNull();
  });

  test("message info and the answer of forwardInfo, forward and Try now", () => {
    expect(decodeRequest({ id: 1, op: "conversations.messageInfo", contact: "c1", message: "m1" })?.op).toBe("conversations.messageInfo");
    const info = { message: "m1", status: "delivered", sentAtMs: 5, recipients: [{ delivered: true, deliveredAtMs: 7, read: false }, { member: "k".repeat(43), delivered: true, read: true, readAtMs: 9 }] };
    const decoded = decodeWorkerMessage({ id: 2, op: "conversations.messageInfo", ok: true, result: info });
    expect(decoded).toEqual({ id: 2, op: "conversations.messageInfo", ok: true, result: { ...info, message: messageIdOf("m1"), recipients: [{ delivered: true, deliveredAtMs: 7, read: false }, { member: contactKeyId("k".repeat(43)), delivered: true, read: true, readAtMs: 9 }] } });
    expect(decodeWorkerMessage({ id: 2, op: "conversations.messageInfo", ok: true, result: { ...info, status: "failed" } })).toBeNull();
    expect(decodeWorkerMessage({ id: 3, op: "conversations.forwardInfo", ok: true, result: { file: true, thumbnail: false } })).not.toBeNull();
    expect(decodeWorkerMessage({ id: 3, op: "conversations.forwardInfo", ok: true, result: { file: "yes", thumbnail: false } })).toBeNull();
    expect(decodeWorkerMessage({ id: 4, op: "conversations.forward", ok: true, result: [{ source: "m1", conversation: "c2", message: "m9" }] })).not.toBeNull();
    expect(decodeRequest({ id: 5, op: "maintenance.now" })).toEqual({ id: 5, op: "maintenance.now" });
    expect(decodeWorkerMessage({ id: 5, op: "maintenance.now", ok: true, result: null })).not.toBeNull();
  });

  test("a message carries its forwarded mark and who read it", () => {
    const view = { ...MESSAGE, content: { type: "text", body: "hi", flags: { forwarded: true } }, seenBy: { count: 1, members: ["k".repeat(43)] } };
    const decoded = decodeWorkerMessage({ id: 9, op: "conversations.page", ok: true, result: [view] });
    const rows = decoded && "result" in decoded ? decoded.result : undefined;
    const first = Array.isArray(rows) ? rows.find((r): r is MessageView => typeof r === "object" && "seenBy" in r) : undefined;
    expect(first?.content).toEqual({ type: "text", body: "hi", flags: { forwarded: true } });
    expect(first?.seenBy).toEqual({ count: 1, members: [contactKeyId("k".repeat(43))] });
    const bad = { ...MESSAGE, content: { type: "text", body: "hi", flags: { forwarded: "yes" } } };
    expect(decodeWorkerMessage({ id: 9, op: "conversations.page", ok: true, result: [bad] })).toBeNull();
  });
});

describe("wave 1 voice: send a note, play a note", () => {
  const voice = { kind: "voice", bitrate: "kbps16", frames: new Uint8Array(80), lengths: new Uint8Array([40, 40]), waveform: [10, 255] };
  const sent = (draft: unknown) => decodeRequest({ id: 1, op: "attachments.send", contact: "c1", draft });

  test("the composer may send a recorded note; a malformed one is refused", () => {
    expect(sent(voice)).toEqual({ id: 1, op: "attachments.send", contact: conversationId("c1"), draft: voice });
    for (const bad of [
      { ...voice, bitrate: "kbps32" },
      { ...voice, frames: new Uint8Array(0) },
      { ...voice, lengths: [40, 40] },
      { ...voice, waveform: [] },
      { ...voice, waveform: Array.from({ length: 65 }, () => 1) },
      { ...voice, waveform: [256] },
      { ...voice, waveform: [1.5] },
      { ...voice, name: "x" },
      { ...voice, lengths: new Uint8Array([40, 41]) }
    ]) expect(sent(bad)).toBeNull();
  });

  test("a note's length and waveform reach the page; bad ones are refused", () => {
    const att = { type: "attachment", kind: "voice", size: 90, expiresMs: 172_800_000, hasThumbnail: false, durationMs: 2000, waveform: [0, 128, 255] };
    const view = (content: unknown) => decodeWorkerMessage({ id: 9, op: "conversations.page", ok: true, result: [{ ...MESSAGE, content }] });
    const first = (m: WorkerMessage | null) => { const r = m && "result" in m && Array.isArray(m.result) ? m.result[0] : undefined; return r && typeof r === "object" && "content" in r ? r.content : undefined; };
    expect(first(view(att))).toEqual(att);
    expect(view({ ...att, waveform: [256] })).toBeNull();
    expect(view({ ...att, waveform: "x" })).toBeNull();
    expect(view({ ...att, durationMs: -1 })).toBeNull();
  });

  test("the frames of a received note", () => {
    expect(decodeRequest({ id: 2, op: "attachments.voice", media: "md_1", pieces: 1 })).not.toBeNull();
    const frames = { bitrate: "kbps16", sampleRate: 48000, frameUs: 20000, durationMs: 40, lengths: new Uint8Array([40, 40]), frames: new Uint8Array(80) };
    expect(decodeWorkerMessage({ id: 2, op: "attachments.voice", ok: true, result: frames })).not.toBeNull();
    expect(decodeWorkerMessage({ id: 2, op: "attachments.voice", ok: true, result: { ...frames, lengths: [40] } })).toBeNull();
    expect(decodeWorkerMessage({ id: 2, op: "attachments.voice", ok: true, result: { ...frames, bitrate: "x" } })).toBeNull();
  });
});

describe("the core of 7f69d760", () => {
  test("a profile's blocks, layout and picture shape", () => {
    const blocks = [{ kind: "links", links: [{ url: "https://a.example", name: "A" }] }, { kind: "voice", hello: { durationMs: 900, waveform: [1, 2] } }, { kind: "timeZone", zone: "Europe/Paris" }, { kind: "friends" }, { kind: "kers" }, { kind: "badges" }, { kind: "unknown", code: 9, data: [0, 255] }];
    const stored = { displayName: "Ana", blocks, layout: 1, pictureShape: 2 };
    expect(profile(stored)).toEqual(stored);
    expect(() => profile({ displayName: "Ana", blocks: [{ kind: "other" }] })).toThrow();
    expect(() => profile({ displayName: "Ana", blocks: [{ kind: "links", links: [{ url: 7 }] }] })).toThrow();
  });

  test("a stalled upload", () => {
    const media = "A".repeat(22);
    expect(() => stalledUpload({ message: 7, full: { media, pieces: 1 } })).toThrow();
    expect(() => stalledUpload({ message: media, full: { media, pieces: 1e9 } })).toThrow();
  });

  test("the new events and statuses, and words that open no account", () => {
    expect(() => restoredBackup({ version: 3, writtenDay: 1, displayName: "A", contacts: [], identityRestored: true, freshness: "verified" })).toThrow();
    expect(restoredBackup({ version: 3, writtenDay: 1, displayName: "A", contacts: [], identityRestored: true, wordsValid: false, freshness: "verified" }).wordsValid).toBe(false);
    for (const kind of ["busy", "away"]) expect(profile({ displayName: "A", status: { kind } }).status?.kind).toBe(kind);
  });

  test("a gift of badges, the new events and a group that is behind", () => {
    const page = (content: unknown) => decodeWorkerMessage({ id: 9, op: "conversations.page", ok: true, result: [{ ...MESSAGE, content }] });
    expect(page({ type: "badgeGift", items: [{ badge: "early" }], open: true })).not.toBeNull();
    expect(page({ type: "badgeGift", items: [{ badge: 7 }] })).toBeNull();
    const events = (event: unknown, snapshot: unknown = SNAPSHOT) => decodeWorkerMessage({ push: "events", snapshot, events: [event] });
    for (const event of [{ type: "ownProfileChanged" }, { type: "updateNeeded", conversation: "c1" }, { type: "groupChangeLost", conversation: "c1", message: "m1" }]) {
      expect(events(event)).toMatchObject({ events: [event] });
    }
    expect(events({ type: "updateNeeded" })).toBeNull();
    const behind = { ...SNAPSHOT, groups: [{ ...SNAPSHOT.groups[0], behind: true, needsUpdate: true }] };
    expect(events({ type: "devicesChanged" }, behind)).toMatchObject({ snapshot: { groups: [{ behind: true, needsUpdate: true }] } });
    expect(events({ type: "devicesChanged" }, { ...SNAPSHOT, groups: [{ ...SNAPSHOT.groups[0], behind: "yes" }] })).toBeNull();
  });
});
