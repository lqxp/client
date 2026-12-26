<script setup lang="ts">
/**
 * The pinned bar: at the top of the conversation, the pinned message
 * and its place among the others ("2 of 3"). A tap goes to the message; the
 * next tap to the next pin, and round again. At most 10 can be pinned.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import Snackbar from "@/ui/m3/Snackbar.vue";
import { keep } from "@/ui/icons/symbols";
import { pins } from "./store";
import { advance, barOf, MAX_PINS, pinSnippet } from "./pins";

const props = defineProps<{ conversation: string | null }>();
const emit = defineEmits<{ jump: [messageId: string] }>();
const { t } = useI18n();

const cursor = ref(0);
watch(() => props.conversation, (id) => { cursor.value = 0; void pins.follow(id); }, { immediate: true });

const bar = computed(() => barOf(pins.state.list.map((m) => m.id), cursor.value));
const current = computed(() => pins.state.list.find((m) => m.id === bar.value?.id));
const snippet = computed(() => {
  const s = current.value ? pinSnippet(current.value.content) : null;
  if (!s || s.kind === "other") return t("pins.unsupported");
  return s.kind === "text" ? s.text : t(`pins.file.${s.file}`);
});

function jump(): void {
  const shown = bar.value;
  if (!shown) return;
  emit("jump", shown.id);
  cursor.value = advance(shown.position - 1, shown.total);
}
</script>

<template>
  <button v-if="bar" type="button" class="pinned-bar m3-interactive m3-ring" data-pinned-bar @click="jump">
    <MaterialSymbol class="m3-icon" :icon="keep" filled />
    <span class="pinned-bar__text">
      <span class="pinned-bar__title">{{ bar.total > 1 ? t("pins.barOf", { position: String(bar.position), total: String(bar.total) }) : t("pins.bar") }}</span>
      <span class="pinned-bar__snippet" data-pinned-snippet>{{ snippet }}</span>
    </span>
  </button>
  <Snackbar :open="pins.state.full" :message="t('pins.full', { count: String(MAX_PINS) })" closable data-pins-full @update:open="(open: boolean) => !open && pins.clearFull()" />
</template>

<style>
@layer components {
  .pinned-bar {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    inline-size: 100%;
    box-sizing: border-box;
    min-block-size: var(--s-48);
    padding: 0 var(--s-20) var(--s-8);
    border: 0;
    background: none;
    color: inherit;
    font-family: var(--font);
    text-align: start;
    cursor: pointer;
  }

  .pinned-bar__text {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }

  .pinned-bar__title {
    font: var(--t-label-medium);
    color: var(--_quiet, var(--c-on-surface-variant));
  }

  .pinned-bar__snippet {
    overflow: hidden;
    font: var(--t-body-medium);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
