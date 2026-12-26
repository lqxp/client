/** Browser entry of `v1Scope.browser.test.ts`: the real sheets over a fake worker, with the default (v1) scope. */
import { createApp, toRaw, type Component } from "vue";
import { useI18n } from "@/composables/useI18n";
import { sheetDismiss } from "@/directives/sheetDismiss";
import { vSafeHtml } from "@/ui/safeHtml";
import ConversationSettingsDialog from "@/shell/ConversationSettingsDialog.vue";
import GroupMember from "@/features/rooms/GroupMember.vue";
import { session } from "@/qxp2/store/session";
import { GROUP, layoutSnapshot } from "./layoutFixtures";
import NewChannelSheet from "@/shell/NewChannelSheet.vue";
import { NEVER, refuse, useFakeWorker } from "./fakeWorker";

declare global {
  interface Window {
    v1: { mount(screen: "contact" | "group" | "channel", shown: string[]): void; calls: unknown[] };
  }
}

window.v1 = {
  calls: [],
  mount(screen, shown) {
    let badges = [...shown];
    const set = (request: { badge: string; shown: boolean }): string[] => {
      window.v1.calls.push(request);
      badges = request.shown ? [...badges, request.badge] : badges.filter((b) => b !== request.badge);
      return badges;
    };
    useFakeWorker({
      // Refused, not left pending: a pending read keeps the dialog busy and its chips disabled.
      "settings.conversation": refuse("unsupported"),
      "settings.get": NEVER,
      "contacts.badges": () => ({ shown: badges, peer: [] }),
      "contacts.setBadge": (request: { badge: string; shown: boolean }) => ({ shown: set(request), peer: [] }),
      "groups.shownBadges": () => badges,
      "groups.setBadge": set,
      "channel.create": (request: unknown) => {
        window.v1.calls.push(request);
        return NEVER;
      },
    });
    if (screen === "group") Reflect.set(toRaw(session.state), "snapshot", layoutSnapshot({}));
    const id = "ab".repeat(16);
    const screens: Record<typeof screen, [Component, Record<string, unknown>]> = {
      contact: [ConversationSettingsDialog, { open: true, contact: { conversation: id, displayName: "Bob", state: "active" } }],
      group: [GroupMember, { group: GROUP, member: { member: "0", displayName: "Alice", me: true, leaves: [] }, tint: {} }],
      channel: [NewChannelSheet, { open: true }],
    };
    const [component, props] = screens[screen];
    createApp(component, props).provide("i18n", useI18n()).directive("sheet-dismiss", sheetDismiss).directive("safe-html", vSafeHtml).mount("#root");
  },
};
