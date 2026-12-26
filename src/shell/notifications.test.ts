// What a notification says: the core's content rendered as given, one
// generic text per language by default.
// Run: bun test src/shell/notifications.test.ts
import { describe, expect, test } from "bun:test";
import { loadAllLocales, translateIn } from "@/composables/useI18n";
import { notificationText, notify } from "./notifications";
import { conversationId, messageId } from "@/qxp2/decode";

await loadAllLocales();

describe("notification text", () => {
  test("the default says only \"New message\", in each language", () => {
    const shown = ["en", "fr", "es", "ru", "pl"].map((locale) => notificationText((key, params) => translateIn(locale, key, params), { type: "newMessage" }));
    expect(shown).toEqual([
      { title: "QxChat", body: "New message" },
      { title: "QxChat", body: "Nouveau message" },
      { title: "QxChat", body: "Mensaje nuevo" },
      { title: "QxChat", body: "Новое сообщение" },
      { title: "QxChat", body: "Nowa wiadomość" }
    ]);
  });

  test("a conversation that allows more shows what the core cut, nothing else", () => {
    const t = (key: string, params?: Record<string, string>) => translateIn("en", key, params);
    expect(notificationText(t, { type: "sender", name: "Alice" })).toEqual({ title: "QxChat", body: "Message from Alice" });
    expect(notificationText(t, { type: "senderAndText", name: "Alice", text: "See you" })).toEqual({ title: "Alice", body: "See you" });
  });
});

describe("M16 silent", () => {
  test("a silent message is shown with silent=true; a normal message silent=false", () => {
    const built: { title: string; opts: { body: string; tag: string; silent: boolean } }[] = [];
    const prevNotification = (globalThis as { Notification?: unknown }).Notification;
    const prevDoc = globalThis.document;
    class FakeNotification {
      static permission = "granted";
      onclick: (() => void) | null = null;
      constructor(title: string, opts: { body: string; tag: string; silent: boolean }) { built.push({ title, opts }); }
      close() {}
    }
    Object.assign(globalThis, { Notification: FakeNotification });
    Object.assign(globalThis, { document: { visibilityState: "hidden" }, window: { focus() {} } });
    const base = { content: { type: "newMessage" } as const, conversation: conversationId("c1"), message: messageId("m1"), unread: 1 };
    const t = (key: string, params?: Record<string, string>) => translateIn("en", key, params);
    const deps = { t, active: () => null, enabled: () => true, open() {} };
    try {
      notify([{ type: "notification", silent: true, ...base }], deps);
      notify([{ type: "notification", silent: false, ...base }], deps);
    } finally {
      Object.assign(globalThis, { Notification: prevNotification, document: prevDoc });
    }
    expect(built).toHaveLength(2);
    expect(built[0]!.opts.silent).toBe(true);
    expect(built[1]!.opts.silent).toBe(false);
  });
});
