import "../test-shim";
import { describe, expect, test } from "bun:test";
import { renderComponent as render } from "../test-vue";
import type { ConversationSummary } from "@/features/chat/types";
import type { SettingsHomeView } from "@/features/settings/types";
import { v1Scope } from "./v1Scope";

const conversation = (id: string, verified: boolean, keyChanged: boolean): ConversationSummary => ({
  id,
  title: id,
  avatarSrc: "",
  accent: "blue",
  state: "active",
  verified,
  keyChanged,
  lastText: "hello",
  lastUnsupported: false,
  lastAttachment: null,
  lastAtMs: 1,
  unread: 0,
  badges: ["early", "artist"],
});

const home: SettingsHomeView = {
  name: "Ana",
  handle: "",
  avatar: null,
  connected: true,
  badges: ["early"],
  devices: 0,
  checkup: null,
  developer: true,
  admin: 0,
};

describe("D-257 account badge boundary", () => {
  test("a held early badge has no mark or control in v1", async () => {
    const { default: BadgeMark } = await import("@/ui/BadgeMark.vue");
    const html = await render(BadgeMark, { badge: "early" });
    expect(html).not.toContain("data-badge");
    expect(html).not.toContain("early-user");
  });

  test("chat rows hide expression badges and keep both key warning shields", async () => {
    const { default: ConversationList } = await import("@/features/chat/ConversationList.vue");
    const html = await render(ConversationList, {
      conversations: [conversation("verified", true, false), conversation("changed", false, true)],
      activeId: null,
      title: "Chats",
      label: "Chats",
    });
    expect(html).not.toContain("early-user");
    expect(html).not.toContain("artist.svg");
    // The approved rows draw them: a check, and a row turned red that says why.
    expect(html.match(/chat-row__mark is-verified/g)).toHaveLength(1);
    expect(html.match(/data-sheet="red"/g)).toHaveLength(1);
    expect(html).toContain(">key changed<");
    expect(html).toContain(">verified<");
  });

  test("the settings list has no badges page or held badges, and keeps privacy", async () => {
    const { default: SettingsHome } = await import("@/features/settings/SettingsHome.vue");
    const html = await render(SettingsHome, { view: home, page: null });
    expect(html).not.toContain('data-settings-section="badges"');
    expect(html).not.toContain("early-user");
    expect(html).not.toContain('data-settings-section="admin"');
    expect(html).toContain('data-settings-section="privacy"');
  });

  test("the hidden code still runs when the scope is opened", async () => {
    const { default: BadgeMark } = await import("@/ui/BadgeMark.vue");
    const before = v1Scope.accountBadges;
    v1Scope.accountBadges = true;
    try {
      expect(await render(BadgeMark, { badge: "early" })).toContain('data-badge="early"');
    } finally {
      v1Scope.accountBadges = before;
    }
  });
});
