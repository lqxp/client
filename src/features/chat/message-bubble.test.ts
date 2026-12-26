// Messages from peers are untrusted: plain text stays text, markdown only
// through the escaping renderer; the delivery status is the typed one.
// Run: bun test src/features/chat/message-bubble.test.ts
import "../../test-shim";
import { parseHtml, renderComponent, textOf } from "../../test-vue";
import { describe, expect, test } from "bun:test";
import type { MessageCapabilities, MessageView } from "./types";

const HOSTILE = '<img src=x onerror=alert(1)><script>alert(2)</script>[x](javascript:alert(3))';

function message(overrides: Partial<MessageView>): MessageView {
  return {
    id: "m1",
    author: { id: "c1", displayName: "Mallory", avatarSrc: "", accent: "rose" },
    own: false,
    body: { kind: "text", text: HOSTILE, format: "plain" },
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

async function render(m: MessageView, actions?: MessageCapabilities) {
  const { default: MessageBubble } = await import("./MessageBubble.vue");
  const html = await renderComponent(MessageBubble, actions ? { message: m, actions } : { message: m });
  return { html, all: await parseHtml(html) };
}

function noActiveContent(all: Awaited<ReturnType<typeof parseHtml>>) {
  for (const el of all) {
    expect(["script", "iframe", "object", "embed", "img"].includes(el.tag) && el.attrs.some(([n]) => n === "onerror")).toBe(false);
    expect(el.tag).not.toBe("script");
    for (const [name, value] of el.attrs) {
      expect(name.startsWith("on")).toBe(false);
      if (name === "href") expect(value.toLowerCase().startsWith("javascript:")).toBe(false);
    }
  }
}

describe("MessageBubble", () => {
  test("plain peer text is shown as the text it is", async () => {
    const { html, all } = await render(message({}));
    noActiveContent(all);
    expect(all.some((el) => el.tag === "img" && el.attrs.some(([n, v]) => n === "src" && v === "x"))).toBe(false);
    expect(await textOf(html)).toContain("<script>alert(2)</script>");
  });

  test("markdown peer text goes through the escaping renderer", async () => {
    const { all } = await render(message({ body: { kind: "text", text: `**bold** ${HOSTILE}`, format: "markdown" } }));
    noActiveContent(all);
    expect(all.some((el) => el.tag === "strong")).toBe(true);
  });

  test("own messages show the typed delivery status", async () => {
    const { html } = await render(message({ own: true, status: "included", body: { kind: "text", text: "hi", format: "plain" } }));
    expect(await textOf(html)).toContain("Sent, in the signed feed");
    const read = await render(message({ own: true, status: "included", receipt: { tick: "read", seenBy: null }, body: { kind: "text", text: "hi", format: "plain" } }));
    expect(await textOf(read.html)).toContain("Read, in the signed feed");
    const acked = await render(message({ own: true, status: "sent", body: { kind: "text", text: "hi", format: "plain" } }));
    expect(await textOf(acked.html)).toContain("Sent, accepted by the server");
    expect(await textOf(acked.html)).not.toContain("signed feed");
    const queued = await render(message({ own: true, status: "queued", body: { kind: "text", text: "hi", format: "plain" } }));
    expect(await textOf(queued.html)).toContain("Sending");
    // No failed state; past 60 s still sending it says "Not sent yet".
    const waiting = await render(message({ own: true, status: "queued", sentAtMs: Date.now() - 5 * 60_000, receipt: { tick: "sending", seenBy: null }, body: { kind: "text", text: "hi", format: "plain" } }));
    expect(await textOf(waiting.html)).toContain("Not sent yet");
  });

  test("deleted and unsupported messages say so", async () => {
    expect(await textOf((await render(message({ body: { kind: "deleted" } }))).html)).toContain("Message deleted");
    const unsupported = await render(message({ body: { kind: "unsupported" } }));
    expect(await textOf(unsupported.html)).toContain("This message needs a newer QxChat.");
    // "Learn more" is a native disclosure: focusable and opened from the keyboard.
    expect(unsupported.all.some((el) => el.tag === "summary")).toBe(true);
    expect(await textOf(unsupported.html)).toContain("Reload the page or update the app");
  });

  test("a deleted message offers no reaction, not even one it still carries", async () => {
    const { html } = await render(message({ body: { kind: "deleted" }, reactions: [{ emoji: "👍", count: 1, mine: false }] }));
    expect(html).not.toContain("👍");
    expect(html).not.toContain("bubble-actions");
  });

  test("a reply shows its quote, or says the original is unavailable", async () => {
    const quoted = await render(message({ replyTo: { state: "text", messageId: "m0", author: "Alice", text: HOSTILE, truncated: true } }));
    noActiveContent(quoted.all);
    expect(await textOf(quoted.html)).toContain("<script>alert(2)</script>");
    expect(quoted.all.some((el) => el.tag === "button" && el.attrs.some(([n, v]) => n === "data-quote" && v === "text"))).toBe(true);
    const gone = await render(message({ replyTo: { state: "unavailable", messageId: "m0" } }));
    expect(await textOf(gone.html)).toContain("Original message unavailable");
    expect(gone.all.some((el) => el.tag === "button" && el.attrs.some(([n]) => n === "data-quote"))).toBe(false);
  });

  test("a reply count is a button that opens the thread", async () => {
    const threaded = await render(message({ threadReplies: 2 }));
    expect(await textOf(threaded.html)).toContain("2 replies");
    expect(threaded.all.some((el) => el.tag === "button" && el.attrs.some(([n]) => n === "data-open-thread"))).toBe(true);
  });

  test("an edited message offers its history; reactions are plain text with our own pressed", async () => {
    const { html, all } = await render(message({ edited: true, reactions: [{ emoji: "👍", count: 2, mine: true }, { emoji: "❤️", count: 1, mine: false }] }));
    expect(all.some((el) => el.tag === "button" && el.attrs.some(([n]) => n === "data-edited"))).toBe(true);
    expect(await textOf(html)).toContain("👍");
    expect(all.some((el) => el.tag === "img")).toBe(false);
    const pressed = all.filter((el) => el.attrs.some(([n]) => n === "aria-pressed")).map((el) => el.attrs.find(([n]) => n === "aria-pressed")?.[1]);
    expect(pressed).toEqual(["true", "false"]);
  });

  test("Delete for everyone is offered only on a message the view marks deletable, never on a tombstone", async () => {
    const { messageActions } = await import("./messageActions");
    const all = { react: true, reply: true, edit: true, delete: true };
    const offered = (m: MessageView) => messageActions(m, all, (k) => k).some((a) => a.id === "delete");
    const own = message({ own: true, body: { kind: "text", text: "hi", format: "plain" } });
    expect(offered({ ...own, deletable: true })).toBe(true);
    expect(offered(own)).toBe(false);
    expect(offered({ ...own, deletable: true, body: { kind: "deleted" } })).toBe(false);
    expect(messageActions({ ...own, deletable: true }, { ...all, delete: false }, (k) => k).some((a) => a.id === "delete")).toBe(false);
  });

});
