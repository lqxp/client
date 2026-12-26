/**
 * Notifications while the app is open, background tab included; there is
 * no push service. The core decides what a notification may show and
 * whether there is one at all (device switch, account setting, muted
 * conversation, do not disturb): the page renders what it gets, and only
 * when the user would not see the message otherwise. One tag per
 * conversation, so a burst replaces itself instead of piling up.
 */
import { ref } from "vue";
import type { useI18n } from "@/composables/useI18n";
import { shownAccount } from "@/qxp2/store/shown";
import type { AccountId, ConversationId, CoreEvent, NotificationContent } from "@/qxp2/protocol";

type Translate = ReturnType<typeof useI18n>["t"];

export function notificationText(t: Translate, content: NotificationContent): { title: string; body: string } {
  switch (content.type) {
    case "newMessage":
      return { title: t("shell.notifications.title"), body: t("shell.notifications.newMessage") };
    case "sender":
      return { title: t("shell.notifications.title"), body: t("shell.notifications.from", { name: content.name }) };
    case "senderAndText":
      return { title: content.name, body: content.text };
  }
}

function permission(): NotificationPermission | null {
  return typeof Notification === "undefined" ? null : Notification.permission;
}

/** The browser may still ask: offer the prompt (a user gesture asks, never the page on its own). */
export const promptWanted = ref(false);
let promptDismissed = false;

export function dismissPrompt(): void {
  promptWanted.value = false;
  promptDismissed = true;
}

/** Asks the browser on a user gesture; resolves whether notifications may be shown. */
export async function askPermission(): Promise<boolean> {
  if (permission() === null) return false;
  promptWanted.value = false;
  return (await Notification.requestPermission()) === "granted";
}

/** Notifications still shown by the system: they name people and may quote them, so none outlasts its open account. */
const open = new Set<Notification>();

export function closeNotifications(): void {
  for (const shown of open) shown.close();
  open.clear();
}

/**
 * The account of a notification clicked while another one is shown: the app
 * offers to switch. A group has the same id in every account that is in it,
 * so its chat is never opened in the account shown instead.
 */
export const otherAccount = ref<AccountId | null>(null);

export interface NotifierDeps {
  t: Translate;
  /** The conversation on screen, if any. */
  active: () => ConversationId | null;
  /** The device switch: off until the user turns notifications on. */
  enabled: () => boolean;
  open: (conversation: ConversationId) => void;
}

/** Handles one batch of core events. */
export function notify(events: readonly CoreEvent[], deps: NotifierDeps): void {
  const hidden = document.visibilityState === "hidden";
  const account = shownAccount();
  for (const event of events) {
    if (event.type === "message" && hidden && !deps.enabled() && permission() === "default" && !promptDismissed) promptWanted.value = true;
    if (event.type !== "notification" || permission() !== "granted") continue;
    if (!hidden && deps.active() === event.conversation) continue;
    const { title, body } = notificationText(deps.t, event.content);
    const shown = new Notification(title, { body, tag: event.conversation, silent: event.silent === true });
    open.add(shown);
    shown.onclose = () => open.delete(shown);
    shown.onclick = () => {
      window.focus();
      shown.close();
      if (shownAccount() !== account) otherAccount.value = account;
      else deps.open(event.conversation);
    };
  }
}
