<script setup lang="ts">
/** The shared media of the open one-to-one conversation, over it; a group shows them in its own page. */
import { ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { conversations } from "@/qxp2/store/conversations";
import type { ConversationId } from "@/qxp2/protocol";
import Sheet from "@/ui/m3/Sheet.vue";
import SharedMediaPane from "./SharedMediaPane.vue";
import { sharedMediaOpen } from "./sharedMedia";

const { t } = useI18n();
/** The last one shown: it stays while the sheet slides out. */
const shown = ref<ConversationId | null>(null);
watch(sharedMediaOpen, (open) => open && (shown.value = open), { immediate: true });
// The sheet belongs to the open conversation.
watch(() => conversations.state.active, (active) => {
  if (active !== sharedMediaOpen.value) sharedMediaOpen.value = null;
});
</script>

<template>
  <Sheet :open="sharedMediaOpen !== null" :title="t('sharedMedia.title')" detent="full" @close="sharedMediaOpen = null">
    <SharedMediaPane v-if="shown" :key="shown" :conversation="shown" />
  </Sheet>
</template>
