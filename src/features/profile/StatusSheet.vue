<script setup lang="ts">
/** The states one can choose by hand, and how long the choice lasts. */
import { useI18n } from "@/composables/useI18n";
import { onRadioGroupKey } from "@/ui/m3/radioGroup";
import type { StatusKind } from "@/qxp2/protocol";
import StatusGlyph from "./StatusGlyph.vue";

defineProps<{ kind: StatusKind | "none"; lifetime: number | null; lifetimes: readonly { value: number | null; label: string }[] }>();
const emit = defineEmits<{ kind: [value: StatusKind | "none"]; lifetime: [value: number | null] }>();
const { t } = useI18n();
const STATES = ["online", "idle", "doNotDisturb", "invisible", "none"] as const;
</script>

<template>
  <div class="status-sheet">
    <div class="status-sheet__states" role="radiogroup" :aria-label="t('profileEditor.statusLabel')" @keydown="onRadioGroupKey">
      <button v-for="state in STATES" :key="state" type="button" role="radio" class="status-sheet__state motion-state" :aria-checked="kind === state" :tabindex="kind === state ? 0 : -1" @click="emit('kind', state)">
        <span class="status-sheet__socket motion-state"><StatusGlyph :kind="state" /></span>
        {{ t(`profileEditor.status.${state}`) }}
      </button>
    </div>
    <div v-if="kind !== 'none' && kind !== 'invisible'" class="status-sheet__times" role="radiogroup" :aria-label="t('profileEditor.clear.label')" @keydown="onRadioGroupKey">
      <button v-for="option in lifetimes" :key="String(option.value)" type="button" role="radio" class="status-sheet__time motion-state" :aria-checked="lifetime === option.value" :tabindex="lifetime === option.value ? 0 : -1" @click="emit('lifetime', option.value)">{{ option.label }}</button>
    </div>
  </div>
</template>

<style>
@layer components {
  .status-sheet {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
    padding-block-start: var(--s-16);
  }

  .status-sheet__states {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--s-2);
  }

  .status-sheet__state {
    display: flex;
    flex: 1 1 var(--s-48);
    flex-direction: column;
    align-items: center;
    gap: var(--s-8);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: var(--t-label-medium);
    text-align: center;
    overflow-wrap: normal;
    hyphens: auto;
    cursor: pointer;
  }

  .status-sheet__socket {
    display: grid;
    place-items: center;
    inline-size: var(--s-48);
    block-size: var(--s-48);
    border: 2px solid transparent;
    border-radius: var(--r-full);
    background-color: var(--c-surface);
  }

  .status-sheet__state[aria-checked="true"] .status-sheet__socket {
    border-color: currentColor;
    border-radius: var(--r-large);
  }

  .status-sheet__state[aria-checked="true"] {
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .status-sheet__times {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--s-2);
  }

  .status-sheet__time {
    min-block-size: var(--target-min);
    padding: 0 var(--s-8);
    border: 1px solid transparent;
    border-radius: var(--r-full);
    background: none;
    color: inherit;
    font: var(--t-label-large);
    cursor: pointer;
  }

  .status-sheet__time[aria-checked="true"] {
    background-color: var(--c-surface);
    color: var(--c-on-surface);
  }
}
</style>
