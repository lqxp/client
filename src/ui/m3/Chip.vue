<script setup lang="ts">
/**
 * Chips, 32 px high inside a 48 px target. Assist and suggestion chips are
 * buttons; a filter chip toggles and shows a check once selected; an input
 * chip is a value with a remove button (`removeLabel` names it). `count`
 * shows a number after the label (unread chats under a filter). With
 * `radio`, a filter chip is one option of a radiogroup the parent holds.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { numberFormat } from "@/utils/intl";
import { check, close } from "@/ui/icons/symbols";
import type { SymbolPaths } from "@/ui/icons/symbols";
import "./m3.css";

export type ChipKind = "assist" | "filter" | "input" | "suggestion";

const props = withDefaults(
  defineProps<{ kind?: ChipKind; icon?: SymbolPaths | undefined; elevated?: boolean; disabled?: boolean; removeLabel?: string; count?: number | undefined; radio?: boolean }>(),
  { kind: "assist", icon: undefined, elevated: false, disabled: false, removeLabel: "", count: undefined, radio: false },
);
const selected = defineModel<boolean>("selected", { default: false });
const emit = defineEmits<{ remove: [] }>();

function press(): void {
  if (props.kind === "filter") selected.value = props.radio || !selected.value;
}
</script>

<template>
  <span v-if="props.kind === 'input'" :class="['m3-chip', 'm3-chip--input', { 'is-disabled': props.disabled }]">
    <span class="m3-chip__container m3-chip__container--input">
      <MaterialSymbol small v-if="props.icon" class="m3-icon" :icon="props.icon" />
      <span class="m3-chip__label"><slot /></span>
      <button type="button" class="m3-chip__remove m3-interactive" :aria-label="props.removeLabel" :disabled="props.disabled" @click="emit('remove')">
        <span class="m3-chip__remove-ring m3-ring motion-state">
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <MaterialSymbol small class="m3-icon" :icon="close" />
        </span>
      </button>
    </span>
  </span>
  <button
    v-else
    type="button"
    :disabled="props.disabled"
    :role="props.radio ? 'radio' : undefined"
    :aria-checked="props.radio ? selected : undefined"
    :aria-pressed="props.kind === 'filter' && !props.radio ? selected : undefined"
    :class="['m3-chip', 'm3-interactive', `m3-chip--${props.kind}`, { 'is-selected': props.kind === 'filter' && selected, 'is-elevated': props.elevated }]"
    @click="press"
  >
    <span class="m3-chip__container m3-ring motion-state">
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <MaterialSymbol small v-if="props.kind === 'filter' && selected" class="m3-icon" :icon="check" />
      <MaterialSymbol small v-else-if="props.icon" class="m3-icon" :icon="props.icon" />
      <span class="m3-chip__label"><slot /></span>
      <span v-if="props.count !== undefined" class="m3-chip__count">{{ numberFormat().format(props.count) }}</span>
    </span>
  </button>
</template>

<style>
@layer primitives {
  .m3-chip {
    display: inline-flex;
    align-items: center;
    min-inline-size: var(--target-min);
    min-block-size: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    font-family: var(--font);
    --_icon: var(--chip-icon);
    --_fg: var(--c-on-surface-variant);
    --_bg: transparent;
    --_border: var(--c-outline-variant);
  }

  .m3-chip--assist {
    --_fg: var(--c-on-surface);
  }

  .m3-chip--assist .m3-icon {
    color: var(--c-primary);
  }

  .m3-chip.is-elevated {
    --_bg: var(--c-surface-container-low);
    --_border: transparent;
    --_shadow: var(--e-1);
  }

  .m3-chip.is-selected {
    --_fg: var(--c-on-secondary-container);
    --_bg: var(--c-secondary-container);
    --_border: transparent;
  }

  .m3-chip__container {
    position: relative;
    display: inline-flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    gap: var(--chip-gap);
    box-sizing: border-box;
    block-size: var(--chip-height);
    padding-inline: var(--chip-pad);
    border: 1px solid var(--_border);
    border-radius: var(--r-small);
    background-color: var(--_bg);
    box-shadow: var(--_shadow, none);
    color: var(--_fg);
    font-size: var(--t-label-large-size);
    font-weight: var(--t-label-large-weight);
    line-height: var(--t-label-large-line-height);
    white-space: nowrap;
  }

  .m3-chip__container:has(.m3-icon) {
    padding-inline-start: var(--chip-pad-icon);
  }

  .m3-chip__count {
    font-size: var(--t-label-medium-size);
    font-weight: var(--t-label-medium-weight);
    line-height: var(--t-label-medium-line-height);
  }

  .m3-chip__container--input {
    padding-inline-end: var(--chip-pad-icon);
  }

  /* The remove button keeps a 48 px target that overhangs the 32 px chip. */
  .m3-chip__remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: var(--target-min);
    min-block-size: var(--target-min);
    margin-block: calc((var(--chip-height) - var(--target-min)) / 2);
    margin-inline: calc((var(--chip-icon) + 2 * var(--s-2) - var(--target-min)) / 2);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
  }

  .m3-chip__remove-ring {
    position: relative;
    display: inline-flex;
    padding: var(--s-2);
    border-radius: var(--r-full);
  }

  .m3-chip:disabled .m3-chip__container,
  .m3-chip.is-disabled .m3-chip__container {
    border-color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled-container) * 100%), transparent);
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }
}
</style>
