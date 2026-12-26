<script setup lang="ts">
/**
 * A live picture of the last conversation, drawn by its own head and list:
 * what the settings change shows here at once. Nothing in it can be pressed,
 * reached or read out, and it asks the core for nothing. `friend`: the same
 * chat from the other side, where our messages are theirs.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import ConversationHeader from "@/features/chat/ConversationHeader.vue";
import MessageList from "@/features/chat/MessageList.vue";
import { NO_MESSAGE_ACTIONS } from "@/features/chat/types";
import { conversations } from "@/qxp2/store/conversations";
import { avatars } from "@/qxp2/store/avatars";
import { session } from "@/qxp2/store/session";
import { chatTint } from "@/ui/chatTint";

const props = defineProps<{ friend?: { read: boolean; typing: boolean } }>();
const { t } = useI18n();
const chat = computed(() => conversations.summaries.value.find((c) => c.id === conversations.state.active) ?? conversations.summaries.value[0]);
const me = computed(() => session.state.snapshot.login ?? "");
const head = computed(() => {
  const c = chat.value;
  if (props.friend) return { name: me.value, src: avatars.state.own, accent: "blue" as const, square: false, trust: "unverified" as const };
  if (!c) return { name: t("saved.title"), src: "", accent: "blue" as const, square: false, trust: "unverified" as const };
  return { name: c.title || t("qxp2.unnamed"), src: c.avatarSrc, accent: c.accent, square: c.kind === "group", trust: c.verified ? ("verified" as const) : ("unverified" as const) };
});
const messages = computed(() => {
  const list = chat.value ? conversations.preview(chat.value.id) : [];
  const friend = props.friend;
  if (!friend) return list;
  return list.map((m) => ({ ...m, own: !m.own, ...(m.own ? {} : { receipt: { tick: friend.read ? ("read" as const) : ("delivered" as const), seenBy: null } }) }));
});
</script>

<template>
  <div class="huge__live" data-sheet="chat" :style="chatTint(head.src, head.accent)" aria-hidden="true" inert data-live-preview>
    <ConversationHeader :name="head.name" :avatar-src="head.src" :accent="head.accent" :trust="head.trust" :square="head.square" searchable calls />
    <MessageList :messages="messages" :actions="NO_MESSAGE_ACTIONS" :label="head.name" :typing="friend?.typing ? t('conversation.typing', { name: head.name }) : ''" loaded />
  </div>
</template>

<style>
@layer components {
  .huge__live {
    display: flex;
    flex-direction: column;
    block-size: calc(228 * var(--u));
    min-inline-size: 0;
    overflow: hidden;
    border-start-start-radius: inherit;
  }

  .huge__live .conversation-header__back {
    display: none;
  }

  .huge__live .conversation-header {
    padding-inline-start: calc(16 * var(--u));
  }
}
</style>
