<script setup lang="ts">
/** A search written out: its words and its pieces, in the order they were said. */
import { computed } from "vue";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { useI18n } from "@/composables/useI18n";
import type { ConversationSummary } from "@/features/chat/types";
import type { Sentence } from "./find";
import { KIND_ICONS } from "./kinds";

const props = defineProps<{ sentence: Sentence; chats: readonly ConversationSummary[] }>();
const { t } = useI18n();
const chat = computed(() => props.chats.find((c) => c.id === props.sentence.chat));
</script>

<template>
  <span class="find-sentence" :class="{ 'is-after': sentence.after }">
    <span v-if="sentence.kind" class="find-piece"><MaterialSymbol class="m3-icon" :icon="KIND_ICONS[sentence.kind]" />{{ t(`sharedMedia.tab.${sentence.kind}`) }}</span>
    <span v-if="chat" class="find-piece"><Avatar :name="chat.title || '?'" :src="chat.avatarSrc" :accent="chat.accent" :square="(chat.kind ?? 'direct') !== 'direct'" /><span class="m3-ellipsis">{{ chat.title || t("qxp2.unnamed") }}</span></span>
    <span v-if="sentence.text" class="find-sentence__words m3-ellipsis">{{ sentence.text }}</span>
  </span>
</template>
