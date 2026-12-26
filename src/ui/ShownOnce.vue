<script setup lang="ts">
/**
 * Secrets the server shows once (a bot's token, an app's client secret),
 * in a sheet: the server keeps only what it needs to check them, so this is
 * the only place they can be read. However it is closed, that counts as
 * done, and the warning says so up front.
 */
import { useCopy } from "@/composables/useCopy";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, contentCopy, warning } from "@/ui/icons/symbols";

export interface SecretField {
  readonly label: string;
  readonly value: string;
}

const props = withDefaults(defineProps<{ open: boolean; title: string; fields: readonly SecretField[]; hint?: string }>(), { hint: "" });
const emit = defineEmits<{ done: [] }>();
const { t } = useI18n();
const { copied, failed, copy } = useCopy();
</script>

<template>
  <Sheet :open="props.open" :title="props.title" role="alertdialog" data-shown-once @close="emit('done')">
    <p class="shown-once__warning" role="note">
      <MaterialSymbol class="m3-icon" :icon="warning" />
      <span><strong>{{ t("secrets.once") }}</strong> {{ t("secrets.onceBody") }}</span>
    </p>
    <dl class="shown-once">
      <template v-for="field in props.fields" :key="field.label">
        <dt class="shown-once__label">{{ field.label }}</dt>
        <dd class="shown-once__row">
          <code class="shown-once__value">{{ field.value }}</code>
          <IconButton :icon="copied === field.label ? check : contentCopy" variant="tonal" :label="t('secrets.copy', { field: field.label })" @click="copy(field.value, field.label)" />
        </dd>
      </template>
    </dl>
    <p class="shown-once__hint" aria-live="polite">{{ failed ? t("secrets.copyFailed") : copied !== null ? t("secrets.copied") : props.hint }}</p>
    <template #actions>
      <Button size="m" @click="emit('done')">{{ t("secrets.done") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .shown-once__warning {
    display: flex;
    align-items: flex-start;
    gap: var(--s-12);
    margin: 0;
    padding: var(--s-16) var(--s-20);
    border-radius: var(--r-large);
    background-color: var(--c-warning-container);
    color: var(--c-on-warning-container);
    font: var(--t-body-medium);
  }

  .shown-once__hint {
    margin: var(--s-12) 0 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .shown-once {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
    margin: 0;
  }

  .shown-once__label {
    margin-block-start: var(--s-8);
    font: var(--t-label-large);
    font-weight: var(--t-label-large-weight-emphasized);
  }

  .shown-once__row {
    display: flex;
    align-items: center;
    gap: var(--s-8);
    margin: 0;
    padding: var(--s-4) var(--s-4) var(--s-4) var(--s-16);
    border-radius: var(--r-medium);
    background-color: var(--card-in);
  }

  .shown-once__value {
    flex: 1 1 auto;
    min-inline-size: 0;
    font: var(--t-body-large);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--code-tracking);
    overflow-wrap: anywhere;
  }
}
</style>
