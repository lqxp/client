<script setup lang="ts">
/**
 * The chat list's flags in every state, for the screenshot harness: pinned,
 * archived, marked unread and renamed rows, the archive, a row's menu (a
 * contact's and a group's, which has no nickname) and the sheets it opens.
 * The rows go through the same `withChatFlags` and `rowMenu` as the app.
 * Development only.
 */
import { nextTick, onMounted } from "vue";
import { useI18n } from "@/composables/useI18n";
import ChatListSheets from "@/features/chatlist/ChatListSheets.vue";
import { withChatFlags, type ChatListAsk } from "@/features/chatlist/flags";
import { rowMenu } from "@/features/chatlist/menu";
import { conversationId } from "@/qxp2/decode";
import { errorText } from "@/shell/errors";
import type { ConversationFlags } from "@/qxp2/protocol";
import ChatsMock from "./ChatsMock.vue";
import { CHATS, type ChatsFixture } from "./screenFixtures";

export type ChatListShot =
  | "list" | "list-long" | "list-offline" | "archived" | "menu" | "menu-pinned" | "menu-group"
  | "nickname" | "nickname-filled" | "nickname-invalid" | "nickname-progress" | "nickname-error"
  | "clear" | "clear-progress" | "clear-error" | "delete" | "delete-progress" | "delete-error" | "leave";

const props = defineProps<{ shot: ChatListShot }>();
const { t } = useI18n();

const id = conversationId;
const FLAGS: ConversationFlags[] = [
  { conversation: id("ana"), flags: { pinned: true, archived: false, markedUnread: false } },
  { conversation: id("leo"), flags: { pinned: false, archived: false, markedUnread: true } },
  { conversation: id("ivan"), flags: { pinned: false, archived: false, markedUnread: false, nickname: "Vanya" } },
  { conversation: id("news"), flags: { pinned: false, archived: true, markedUnread: false } },
  { conversation: id("noah"), flags: { pinned: false, archived: true, markedUnread: false } },
];
const LONG_NAME = "Maximilian Alexander Konstantin von Hohenzollern-Sigmaringen";
const longRows = [
  ...CHATS.conversations.map((c, i) => ({ ...c, title: i % 2 ? `${c.title} ${LONG_NAME}` : c.title, lastText: `${c.lastText} and a much longer preview that cannot fit on one line` })),
  ...CHATS.conversations.flatMap((c) => [2, 3, 4].map((n) => ({ ...c, id: `${c.id}${n}`, title: `${c.title} ${n}` }))),
];
const LONG_FLAGS: ConversationFlags[] = [
  ...FLAGS,
  { conversation: id("sofia"), flags: { pinned: true, archived: false, markedUnread: true, nickname: "Sofia from the climbing club, Saturday mornings" } },
];

const long = props.shot === "list-long";
const conversations = withChatFlags(long ? longRows : CHATS.conversations, long ? LONG_FLAGS : FLAGS);
const menuRow = { menu: "ivan", "menu-pinned": "ana", "menu-group": "design" }[props.shot as string] ?? null;
const row = conversations.find((c) => c.id === menuRow);
const fixture: ChatsFixture = {
  ...CHATS,
  conversations,
  network: props.shot === "list-offline" ? "waiting" : "online",
  rowActions: row ? rowMenu(row, t) : [],
};

const kind = props.shot.split("-")[0];
const target = kind === "leave" ? conversations.find((c) => c.id === "design") : conversations.find((c) => c.id === "ivan");
const ask: ChatListAsk | null =
  (kind === "nickname" || kind === "clear" || kind === "delete" || kind === "leave") && target
    ? {
        kind: kind === "nickname" ? "rename" : kind,
        id: id(target.id),
        name: target.title,
        nickname: { "nickname-filled": "Vanya", "nickname-progress": "Vanya", "nickname-error": "Vanya", "nickname-invalid": "Ivan, the very patient neighbour who fixed the router twice last winter" }[props.shot as string] ?? "",
      }
    : null;
const busy = props.shot.endsWith("-progress");
const error = props.shot.endsWith("-error") ? errorText(t, "network") : "";

onMounted(async () => {
  await nextTick();
  if (props.shot === "archived") document.querySelector<HTMLButtonElement>(".chat-list button[aria-pressed]")?.click();
  if (menuRow) document.getElementById(`conversation-${menuRow}`)?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
});
</script>

<template>
  <ChatsMock :fixture="fixture">
    <ChatListSheets :ask="ask" :busy="busy" :error="error" />
  </ChatsMock>
</template>
