// View models built from the core's data. Run: bun test src/qxp2/store/views.test.ts
import { describe, expect, test } from "bun:test";
import { canDelete, canEdit, deliveryStatus, EDIT_WINDOW_MS, keepUnchanged, mediaView, memberOf, messageView, SELF } from "./views";
import { contactKeyId, conversationId, mediaId, messageId } from "../decode";
import type { MessageView as CoreMessage } from "../protocol";

describe("chat view models", () => {
  test("statuses: only Included means the signed feed has it", () => {
    expect(deliveryStatus({ state: "queued" })).toBe("queued");
    expect(deliveryStatus({ state: "acked", seq: 3 })).toBe("sent");
    expect(deliveryStatus({ state: "acked", seq: undefined })).toBe("sent");
    expect(deliveryStatus({ state: "included", seq: 3 })).toBe("included");
    expect(deliveryStatus({ state: "received" })).toBe("received");
  });

  test("peer text stays plain text and is attributed to the right side", () => {
    const peer = memberOf({ conversation: conversationId("c1"), displayName: "", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "(no name)");
    expect(peer.displayName).toBe("(no name)");
    const fromPeer = { peer: { leaf: 1, contactKey: contactKeyId("q".repeat(43)) } };
    const incoming = messageView(
      { id: messageId("m1"), conversation: conversationId("c1"), author: fromPeer, content: { type: "text", body: "**<b>x</b>**", format: "plain" }, sentAtMs: 1, status: "received", delivery: { state: "received" }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 },
      peer
    );
    expect(incoming.body).toEqual({ kind: "text", text: "**<b>x</b>**", format: "plain" });
    expect(incoming.own).toBe(false);
    expect(incoming.author).toBe(peer);
    const outgoing = messageView({ id: messageId("m2"), conversation: conversationId("c1"), author: "me", content: { type: "text", body: "hi" }, sentAtMs: 2, status: "sending", delivery: { state: "queued" }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 }, peer);
    expect(outgoing.author).toBe(SELF);
    expect(outgoing.status).toBe("queued");
  });

  test("content of a newer version is shown as unsupported, never as text", () => {
    const peer = memberOf({ conversation: conversationId("c1"), displayName: "Bob", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "");
    const from = { peer: { leaf: 0, contactKey: contactKeyId("A".repeat(43)) } };
    const newer = messageView({ id: messageId("m3"), conversation: conversationId("c1"), author: from, content: { type: "unsupported", contentType: 40, schema: 1 }, sentAtMs: 3, status: "received", delivery: { state: "received" }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 }, peer);
    expect(newer.body).toEqual({ kind: "unsupported" });
  });

  // The 24-hour window cannot be crossed in a live test: the offer is checked here.
  test("Edit is offered on our own texts younger than 24 hours only", () => {
    const now = 1_800_000_000_000;
    const own = { author: "me" as const, content: { type: "text" as const, body: "x" }, sentAtMs: now - EDIT_WINDOW_MS + 1 };
    expect(canEdit(own, now)).toBe(true);
    expect(canEdit({ ...own, sentAtMs: now - EDIT_WINDOW_MS }, now)).toBe(false);
    expect(canEdit({ ...own, sentAtMs: now - EDIT_WINDOW_MS - 60_000 }, now)).toBe(false);
    expect(canEdit({ ...own, author: { peer: { leaf: 1, contactKey: contactKeyId("q".repeat(43)) } } }, now)).toBe(false);
    expect(canEdit({ ...own, content: { type: "unsupported", contentType: 40, schema: 1 } }, now)).toBe(false);
  });

  test("quotes, edits and reactions reach the view; an unavailable original says so", () => {
    const peer = memberOf({ conversation: conversationId("c1"), displayName: "Bob", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "");
    const self = { ...SELF, displayName: "alice" };
    const from = { peer: { leaf: 1, contactKey: contactKeyId("q".repeat(43)) } };
    const base = { id: messageId("m5"), conversation: conversationId("c1"), author: from, content: { type: "text" as const, body: "re" }, sentAtMs: 5, status: "received" as const, delivery: { state: "received" as const }, edited: true, reactions: [], pinned: false, saved: false, threadReplies: 0 };
    const quoted = messageView({ ...base, quote: { type: "text", id: messageId("m1"), author: "me", snippet: "hello", truncated: true } }, peer, self, 10);
    expect(quoted.replyTo).toEqual({ state: "text", messageId: "m1", author: "alice", text: "hello", truncated: true });
    expect(quoted.edited).toBe(true);
    expect(quoted.editable).toBe(false);
    expect(messageView({ ...base, quote: { type: "unavailable", id: messageId("m0") } }, peer, self).replyTo).toEqual({ state: "unavailable", messageId: "m0" });
    expect(messageView({ ...base, quote: { type: "unsupported", id: messageId("m2"), author: from } }, peer, self).replyTo).toEqual({ state: "unsupported", messageId: "m2", author: "Bob" });
    expect(messageView(base, peer, self).replyTo).toBeNull();
  });

  test("the core's reply count reaches the thread button", () => {
    const peer = memberOf({ conversation: conversationId("c1"), displayName: "Bob", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "");
    const root = { id: messageId("m1"), conversation: conversationId("c1"), author: "me" as const, content: { type: "text" as const, body: "root" }, sentAtMs: 1, status: "sent" as const, delivery: { state: "acked" as const, seq: 1 }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 2 };
    expect(messageView(root, peer).threadReplies).toBe(2);
  });
});

describe("file view models", () => {
  const media = mediaId("md1");
  const urls = (id: string) => (id === media ? "blob:x" : null);
  const render = (policy: "inlineImage" | "inlineVideo" | "downloadOnly" | "refused") => ({ detected: "webp" as const, policy, blobType: "image/webp" });

  test("a part is shown only as the core decided; a refused one is never shown nor saved", () => {
    expect(mediaView(undefined, urls)).toEqual({ phase: "loading" });
    expect(mediaView({ state: "ready", media, pieces: 1, render: render("inlineImage") }, urls)).toEqual({ phase: "ready", show: "image", url: "blob:x" });
    expect(mediaView({ state: "ready", media, pieces: 1, render: render("inlineVideo") }, urls)).toEqual({ phase: "ready", show: "video", url: "blob:x" });
    expect(mediaView({ state: "ready", media, pieces: 1, render: render("downloadOnly") }, urls)).toEqual({ phase: "ready", show: "save", url: null });
    expect(mediaView({ state: "ready", media, pieces: 1, render: render("refused") }, urls)).toEqual({ phase: "failed", failure: "refused" });
  });

  test("progress is a whole percentage of chunks", () => {
    expect(mediaView({ state: "downloading", done: 1, total: 3 }, urls)).toEqual({ phase: "downloading", percent: 33 });
    expect(mediaView({ state: "uploading", done: 0, total: 0, media }, urls)).toEqual({ phase: "uploading", percent: 0, url: "blob:x" });
  });

  test("an attachment message becomes a file body with its preview", () => {
    const peer = memberOf({ conversation: conversationId("c1"), displayName: "Alice", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "");
    const view = messageView(
      { id: messageId("m1"), conversation: conversationId("c1"), author: "me", content: { type: "attachment", kind: "video", size: 9, expiresMs: 1, hasThumbnail: true }, sentAtMs: 1, status: "sending", delivery: { state: "queued" }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 },
      peer,
      SELF,
      0,
      { parts: () => ({ full: { state: "remote" }, thumbnail: { state: "ready", media, pieces: 1, render: render("inlineImage") } }), urls }
    );
    expect(view.body).toEqual({ kind: "attachment", attachment: { kind: "video", name: null, size: 9, full: { phase: "remote" }, preview: { phase: "ready", show: "image", url: "blob:x" } } });
  });
});

describe("delete for everyone and pictures in the views", () => {
  const now = 1_800_000_000_000;
  const peer = memberOf({ conversation: conversationId("c1"), displayName: "Bob", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "", "blob:bob");
  const base = { id: messageId("m7"), conversation: conversationId("c1"), author: "me" as const, content: { type: "text" as const, body: "x" }, sentAtMs: now - 1000, status: "sent" as const, delivery: { state: "included" as const, seq: 2 }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 };

  // The 24-hour window cannot be crossed in a live test: the offer is checked here.
  test("Delete for everyone is offered on our own texts and files younger than 24 hours only", () => {
    expect(canDelete(base, now)).toBe(true);
    expect(canDelete({ ...base, content: { type: "attachment", kind: "file", size: 3, expiresMs: now, hasThumbnail: false } }, now)).toBe(true);
    expect(canDelete({ ...base, sentAtMs: now - EDIT_WINDOW_MS }, now)).toBe(false);
    expect(canDelete({ ...base, author: { peer: { leaf: 1, contactKey: contactKeyId("q".repeat(43)) } } }, now)).toBe(false);
    expect(canDelete({ ...base, content: { type: "expiryChange", timer: "off" } }, now)).toBe(false);
    expect(canDelete({ ...base, content: { type: "unsupported", contentType: 40, schema: 1 } }, now)).toBe(false);
    expect(messageView(base, peer, SELF, now).deletable).toBe(true);
  });

  test("the contact's picture travels with its messages", () => {
    const from = { peer: { leaf: 1, contactKey: contactKeyId("q".repeat(43)) } };
    expect(messageView({ ...base, author: from }, peer, SELF, now).author.avatarSrc).toBe("blob:bob");
    expect(memberOf({ conversation: conversationId("c2"), displayName: "", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "x").avatarSrc).toBe("");
  });

  test("a reload keeps the objects of unchanged messages, so only new or changed rows re-render", () => {
    const peer = memberOf({ conversation: conversationId("c1"), displayName: "Bob", verified: false, blocked: false, keyChanged: false, keyChangedMs: undefined, checkFailed: false, state: "active", createdMs: 0 }, "");
    const core = (id: string, state: "queued" | "received"): CoreMessage => ({ id: messageId(id), conversation: conversationId("c1"), author: "me", content: { type: "text", body: id }, sentAtMs: 1, status: state === "queued" ? "sending" : "received", delivery: { state }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 });
    const first = keepUnchanged(new Map(), [messageView(core("m1", "received"), peer), messageView(core("m2", "queued"), peer)]);
    // The worker sends new objects for the same messages, m2 now delivered, m3 new.
    const again = keepUnchanged(new Map(first.map((v) => [v.id, v])), [messageView(core("m1", "received"), { ...peer }), messageView(core("m2", "received"), peer), messageView(core("m3", "queued"), peer)]);
    expect(again[0]).toBe(first[0]);
    expect(again[1]).not.toBe(first[1]);
    expect(again[1]?.status).toBe("received");
    expect(again.map((v) => v.id)).toEqual(["m1", "m2", "m3"]);
  });
});

describe("group view models", () => {
  const alice = { id: "a", displayName: "Alice", avatarSrc: "", accent: "blue" as const };
  const bob = { id: "b", displayName: "Bob", avatarSrc: "", accent: "teal" as const };
  const keyA = contactKeyId("A".repeat(43));
  const keyB = contactKeyId("B".repeat(43));
  const byKey = (key: string) => (key === keyA ? alice : bob);
  const base = { conversation: conversationId("g1"), sentAtMs: 1, status: "received" as const, delivery: { state: "received" as const }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0 };

  test("each message names the member of its contact key", () => {
    const fromA = messageView({ ...base, id: messageId("m1"), author: { peer: { leaf: 3, contactKey: keyA } }, content: { type: "text", body: "hi" } }, byKey);
    const fromB = messageView({ ...base, id: messageId("m2"), author: { peer: { leaf: 4, contactKey: keyB } }, content: { type: "text", body: "yo" } }, byKey);
    expect(fromA.author).toBe(alice);
    expect(fromB.author).toBe(bob);
  });

  test("a poll shows its question before the tally, then the core's counts, our vote and who chose each answer", () => {
    const poll = { ...base, id: messageId("p1"), author: { peer: { leaf: 3, contactKey: keyA } }, content: { type: "pollCreate" as const, question: "Where?", options: ["Here", "There"], multi: false } };
    expect(messageView(poll, byKey).body).toEqual({
      kind: "poll",
      poll: { question: "Where?", options: [{ label: "Here", votes: 0, mine: false, voters: [] }, { label: "There", votes: 0, mine: false, voters: [] }], multi: false, totalVotes: 0, voted: false, closed: false, canClose: false }
    });
    const tally = { poll: messageId("p1"), question: "Where?", options: [{ text: "Here", voters: [keyA] }, { text: "There", voters: [keyA, keyB] }], multi: false, closed: true, voters: 2, ownChoices: 2, canClose: false };
    const shown = messageView(poll, byKey, SELF, 1, { parts: () => undefined, urls: () => null, polls: () => tally });
    expect(shown.body).toEqual({
      kind: "poll",
      poll: { question: "Where?", options: [{ label: "Here", votes: 1, mine: false, voters: [alice] }, { label: "There", votes: 2, mine: true, voters: [alice, bob] }], multi: false, totalVotes: 2, voted: true, closed: true, canClose: false }
    });
  });

  test("a message deleted for everyone stays a deleted line", () => {
    expect(messageView({ ...base, id: messageId("m9"), author: "me", content: { type: "deleted" } }, byKey).body).toEqual({ kind: "deleted" });
  });
});
