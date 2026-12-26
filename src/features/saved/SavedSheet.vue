<script setup lang="ts">
/**
 * "Saved messages", opened from the chat list: a bottom sheet over
 * every conversation. A row closes the sheet and opens the message. While
 * the sheet is open the list follows the stars and the expiries.
 */
import { computed, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import Sheet from "@/ui/m3/Sheet.vue";
import { conversations } from "@/qxp2/store/conversations";
import { groups } from "@/qxp2/store/groups";
import SavedList from "./SavedList.vue";
import { saved } from "./store";
import type { SavedEntry } from "./saved";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; open: [entry: SavedEntry] }>();
const { t } = useI18n();

const titles = computed(() => new Map(conversations.summaries.value.map((c) => [c.id, c.title])));
function whoOf(entry: SavedEntry): string {
  if (entry.own) return t("saved.you");
  return entry.from === null ? "" : (groups.nameOf(entry.conversation, entry.from) ?? "");
}

watch(
  () => props.open,
  (open) => {
    if (open) void saved.open();
    else saved.close();
  },
  { immediate: true }
);

function pick(entry: SavedEntry): void {
  emit("close");
  emit("open", entry);
}
</script>

<template>
  <Sheet :open="open" :title="t('saved.title')" detent="half" @close="emit('close')">
    <SavedList :entries="saved.state.entries" :status="saved.state.status" :titles="titles" :who-of="whoOf" @open="pick" />
  </Sheet>
</template>
