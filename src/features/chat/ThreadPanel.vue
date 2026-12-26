<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import MessageList from "@/features/chat/MessageList.vue";
import ComposerBar from "@/features/chat/ComposerBar.vue";
import NoticeCard from "@/shell/NoticeCard.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { close } from "@/ui/icons/symbols";
import { MAX_TEXT_BYTES } from "@/qxp2/protocol";
import { NO_MESSAGE_ACTIONS, type ComposerContext, type MessageView } from "@/features/chat/types";

const props = withDefaults(
  defineProps<{
    root: string;
    messages: readonly MessageView[];
    authors: boolean;
    error: string;
    disabledReason?: string;
    /** The bottom sheet already has a title and close button. */
    header?: boolean;
  }>(),
  { header: true, disabledReason: "" }
);
const draft = defineModel<string>({ required: true });
const emit = defineEmits<{ close: []; send: [text: string] }>();
const { t } = useI18n();

const context = computed<ComposerContext | null>(() => {
  const root = props.messages.find((message) => message.id === props.root);
  if (!root) return null;
  return {
    kind: "reply",
    author: root.author.displayName || t("qxp2.unnamed"),
    text: root.body.kind === "text" ? root.body.text : t("shell.message.unsupported")
  };
});
</script>

<template>
  <section class="thread-panel" data-sheet="chat" data-thread-panel :data-thread-root="root" :aria-label="t('shell.thread.title')">
    <header v-if="header" class="thread-panel__head">
      <h2 class="thread-panel__title">{{ t("shell.thread.title") }}</h2>
      <IconButton data-thread-close :icon="close" :label="t('m3.close')" @click="emit('close')" />
    </header>
    <MessageList
      :key="root"
      :messages="messages"
      :loaded="true"
      :label="t('shell.thread.title')"
      :actions="NO_MESSAGE_ACTIONS"
      :authors="authors"
    />
    <NoticeCard v-if="error" class="thread-panel__error" tone="alarm" role="alert">{{ error }}</NoticeCard>
    <ComposerBar
      v-model="draft"
      :max-bytes="MAX_TEXT_BYTES"
      :label="t('shell.conversation.composer', { name: t('shell.thread.title') })"
      :placeholder="t('conversation.placeholderShort')"
      :disabled-reason="disabledReason ?? ''"
      :context="context"
      @send="emit('send', $event)"
    />
  </section>
</template>

<style>
@layer components {
  .thread-panel {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
  }

  .thread-panel__head {
    display: flex;
    align-items: center;
    gap: var(--s-8);
    padding: var(--s-8) var(--s-8) var(--s-8) var(--s-16);
  }

  .thread-panel__title {
    flex: 1 1 auto;
    font: var(--t-title-large);
  }

  .thread-panel__error {
    margin: var(--s-8);
  }
}
</style>
