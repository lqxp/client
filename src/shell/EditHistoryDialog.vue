<script setup lang="ts">
/** The versions of an edited message: the original, then each edit, oldest first. */
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import Sheet from "@/ui/m3/Sheet.vue";
import type { MessageVersion } from "@/qxp2/protocol";

defineProps<{ open: boolean; versions: readonly MessageVersion[]; error: string }>();
const emit = defineEmits<{ close: [] }>();
const { t, locale } = useI18n();

function when(ms: number): string {
  return dateFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}
</script>

<template>
  <Sheet :open="open" :title="t('shell.editHistory.title')" detent="half" @close="emit('close')">
    <p class="settings-block__hint">{{ t("shell.editHistory.hint") }}</p>
    <ol class="edit-history" data-edit-history>
      <li v-for="(version, index) in versions" :key="index" class="edit-history__item">
        <span class="edit-history__label">
          {{ index === 0 ? t("shell.editHistory.original") : index === versions.length - 1 ? t("shell.editHistory.current") : t("shell.editHistory.edit", { n: String(index) }) }}
          · <time :datetime="new Date(version.sentAtMs).toISOString()">{{ when(version.sentAtMs) }}</time>
        </span>
        <p class="bubble__text bubble__text--plain">{{ version.body }}</p>
      </li>
    </ol>
    <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
  </Sheet>
</template>

<style>
@layer components {
  .edit-history {
    display: grid;
    gap: var(--s-8);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .edit-history__label {
    color: var(--c-on-surface-variant);
    font-size: var(--t-label-medium-size);
  }
}
</style>
