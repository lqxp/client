// Saved messages: the worker boundary checks the star and the list,
// the bubble shows the mark, the list opens the conversation at the message.
// Run: bun test src/features/saved/saved.test.ts
import "../../test-shim";
import { parseHtml, renderComponent, textOf } from "../../test-vue";
import { describe, expect, mock, test } from "bun:test";
import { conversationId, decodeWorkerMessage, messageId } from "@/qxp2/decode";
import { decodeShown as decodeRequest } from "@/qxp2/testing/requests";
import { messageView } from "@/qxp2/store/views";
import type { MessageView as CoreMessage } from "@/qxp2/protocol";
import type { MemberView, MessageView } from "@/features/chat/types";
import { entryOf, titleOf } from "./saved";
import { feature } from "./feature";

const MESSAGE = {
  id: "m1",
  conversation: "c1",
  author: "me",
  content: { type: "text", body: "see you at 8" },
  sentAtMs: 5,
  status: "sent",
  delivery: { state: "included", seq: 4 },
  edited: false,
  reactions: [],
  pinned: false,
  saved: true,
  threadReplies: 0
};

function savedList(result: unknown): CoreMessage[] | null {
  const decoded = decodeWorkerMessage({ id: 1, op: "saved.list", ok: true, result });
  return decoded && "id" in decoded && decoded.ok && decoded.op === "saved.list" ? decoded.result : null;
}

function decoded(overrides: Record<string, unknown> = {}): CoreMessage {
  const list = savedList([{ ...MESSAGE, ...overrides }]);
  const first = list?.[0];
  if (!list || list.length !== 1 || !first) throw new Error("the fixture does not decode");
  return first;
}

function uiMessage(overrides: Partial<MessageView> = {}): MessageView {
  return {
    id: "m1",
    author: { id: "c1", displayName: "Mallory", avatarSrc: "", accent: "rose" },
    own: false,
    body: { kind: "text", text: "see you at 8", format: "plain" },
    sentAtMs: 1_760_000_000_000,
    status: "received",
    edited: false,
    editable: false,
    deletable: false,
    reactions: [],
    replyTo: null,
    threadReplies: 0,
    ...overrides
  };
}

describe("saved at the worker boundary", () => {
  test("a star names a conversation, a message and the new state", () => {
    expect(decodeRequest({ id: 2, op: "saved.set", conversation: "c1", message: "m1", saved: true })).toEqual({
      id: 2,
      op: "saved.set",
      conversation: conversationId("c1"),
      message: messageId("m1"),
      saved: true
    });
    expect(decodeRequest({ id: 2, op: "saved.set", conversation: "c1", message: "m1", saved: false })).toEqual({
      id: 2,
      op: "saved.set",
      conversation: conversationId("c1"),
      message: messageId("m1"),
      saved: false
    });
    for (const bad of [
      { conversation: "../c", message: "m1", saved: true },
      { conversation: "c1", message: "../m", saved: true },
      { conversation: "c1", message: "m1" },
      { conversation: "c1", message: "m1", saved: "yes" },
      { conversation: "c1", message: "m1", saved: 1 }
    ]) {
      expect(decodeRequest({ id: 2, op: "saved.set", ...bad })).toBeNull();
    }
  });

  test("the list asks for nothing and answers messages with their star", () => {
    expect(decodeRequest({ id: 2, op: "saved.list" })).toEqual({ id: 2, op: "saved.list" });
    expect(savedList([MESSAGE])).toEqual([{ ...MESSAGE, id: messageId("m1"), conversation: conversationId("c1") }]);
    expect(savedList([])).toEqual([]);
    expect(savedList([{ ...MESSAGE, saved: false }])).toEqual([{ ...MESSAGE, saved: false, id: messageId("m1"), conversation: conversationId("c1") }]);
  });

  test("a message without a real star is refused whole", () => {
    for (const bad of ["yes", 1, null, undefined]) {
      expect(savedList([{ ...MESSAGE, saved: bad }])).toBeNull();
    }
    const without = Object.fromEntries(Object.entries(MESSAGE).filter(([k]) => k !== "saved"));
    expect(savedList([without])).toBeNull();
    expect(savedList([{ ...MESSAGE, id: "../m" }])).toBeNull();
  });
});

describe("the entries of the list", () => {
  test("a text shows its words, another kind its kind, ours is named so", () => {
    const entry = entryOf(decoded());
    expect(entry.id).toBe(messageId("m1"));
    expect(entry.conversation).toBe(conversationId("c1"));
    expect(entry.own).toBe(true);
    expect(entry.from).toBeNull();
    expect(entry.sentAtMs).toBe(5);
    expect(entry.snippet).toEqual({ kind: "text", text: "see you at 8" });

    const peer = entryOf(decoded({ author: { peer: { leaf: 2, contactKey: "k".repeat(43) } } }));
    expect(peer.own).toBe(false);
    expect(peer.from).not.toBeNull();
    const file = entryOf(decoded({ content: { type: "attachment", kind: "image", size: 1, expiresMs: 1, hasThumbnail: true } }));
    expect(file.snippet).toEqual({ kind: "file", file: "image" });
  });

  test("the conversation's name comes from the chat list, with a fallback", () => {
    const entry = entryOf(decoded());
    const titles = new Map<string, string>([[conversationId("c1"), "Alice"]]);
    expect(titleOf(entry, titles)).toBe("Alice");
    expect(titleOf(entry, new Map())).toBe("");
  });
});

describe("the star action", () => {
  const actions = feature.messageActions ?? [];
  const save = actions.find((a) => a.id === "save");
  const unsave = actions.find((a) => a.id === "unsave");
  const ctx = (message: MessageView) => ({ conversationId: "c1", group: null, message });

  test("a message that is not starred offers save, a starred one unsave", () => {
    expect(save).toBeDefined();
    expect(unsave).toBeDefined();
    expect(save?.available(ctx(uiMessage()))).toBe(true);
    expect(unsave?.available(ctx(uiMessage()))).toBe(false);
    expect(save?.available(ctx(uiMessage({ saved: true })))).toBe(false);
    expect(unsave?.available(ctx(uiMessage({ saved: true })))).toBe(true);
    expect(save?.labelKey).toBe("saved.save");
    expect(unsave?.labelKey).toBe("saved.unsave");
  });

  test("a deleted message or a timer line offers no star, in a group either", () => {
    expect(save?.available(ctx(uiMessage({ body: { kind: "deleted" } })))).toBe(false);
    expect(unsave?.available(ctx(uiMessage({ body: { kind: "deleted" }, saved: true })))).toBe(false);
    expect(save?.available(ctx(uiMessage({ body: { kind: "timer", timer: "week1" } })))).toBe(false);
  });
});

describe("the mark in the conversation", () => {
  const peer: MemberView = { id: "c1", displayName: "Alice", avatarSrc: "", accent: "rose" };

  test("the view carries the star only when the core sets it", () => {
    expect(messageView(decoded(), peer).saved).toBe(true);
    expect(messageView(decoded({ saved: false }), peer).saved).toBeUndefined();
  });

  test("the bubble shows the star, and only then", async () => {
    const { default: MessageBubble } = await import("@/features/chat/MessageBubble.vue");
    const starred = await renderComponent(MessageBubble, { message: uiMessage({ saved: true }) });
    expect(starred).toContain("data-saved-mark");
    const plain = await renderComponent(MessageBubble, { message: uiMessage() });
    expect(plain).not.toContain("data-saved-mark");
  });
});

describe("the saved list", () => {
  test("the entries are shown, newest first as the core lists them", async () => {
    const { default: SavedList } = await import("./SavedList.vue");
    const entries = [entryOf(decoded()), entryOf(decoded({ id: "m2", content: { type: "text", body: "the door code" }, sentAtMs: 4 }))];
    const titles = new Map<string, string>([[conversationId("c1"), "Alice"]]);
    const html = await renderComponent(SavedList, { entries, status: "done", titles, whoOf: (e: { own: boolean }) => (e.own ? "You" : "") });
    const text = await textOf(html);
    expect(text).toContain("see you at 8");
    expect(text).toContain("the door code");
    expect(text).toContain("Alice");
    expect(html).toContain("data-saved-hit");
    expect(html.indexOf("see you at 8")).toBeLessThan(html.indexOf("the door code"));
    const all = await parseHtml(html);
    expect(all.some((el) => el.tag === "script")).toBe(false);
  });

  test("closing drops saved contents from memory", async () => {
    mock.module("@/qxp2/client", () => ({
      call: () => Promise.reject(new Error("no worker in this test")),
      errorCode: () => "internal",
      onPush: () => () => {},
      onWorkerFailure: () => {},
      startWorker: () => false
    }));
    const { saved } = await import("./store");
    saved.state.entries = [entryOf(decoded())];
    saved.state.open = true;
    saved.state.status = "done";

    saved.close();

    expect(saved.state.entries).toEqual([]);
    expect(saved.state.open).toBe(false);
  });

  test("the empty and failed states say so", async () => {
    const { default: SavedList } = await import("./SavedList.vue");
    const empty = await renderComponent(SavedList, { entries: [], status: "done", titles: new Map(), whoOf: () => "" });
    expect(empty).toContain("data-saved-empty");
    expect(await textOf(empty)).toContain("No saved messages");
    const failed = await renderComponent(SavedList, { entries: [], status: "failed", titles: new Map(), whoOf: () => "" });
    expect(failed).toContain("role=\"alert\"");
  });
});
