<script setup lang="ts" generic="T extends string | number">
/**
 * One of 2 to 5 short options, always visible: a connected button group with
 * radio semantics. The selected button turns fully round and shows a check
 * in place of its icon, so the choice never rests on colour alone.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check } from "@/ui/icons/symbols";
import { onRadioGroupKey, tabStopValue } from "./radioGroup";
import type { ChoiceOption } from "./types";
import "./m3.css";


const props = defineProps<{ options: readonly ChoiceOption<T>[]; label: string; disabled?: boolean; /** Name of a data attribute each option carries with its value (tests, tours). */ optionAttr?: string }>();
const model = defineModel<T>({ required: true });

function choose(option: ChoiceOption<T>): void {
  if (!props.disabled && !option.disabled) model.value = option.value;
}
</script>

<template>
  <div class="m3-choice" role="radiogroup" :aria-label="props.label" :aria-disabled="props.disabled || undefined" @keydown="onRadioGroupKey">
    <button
      v-for="option in props.options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="option.value === model"
      :data-value="option.value"
      v-bind="props.optionAttr ? { [props.optionAttr]: option.value } : {}"
      :aria-disabled="props.disabled || option.disabled || undefined"
      :tabindex="option.value === tabStopValue(props.options, model) && !props.disabled ? 0 : -1"
      :class="['m3-choice__option', 'm3-interactive', 'm3-ring', 'motion-state', { 'is-selected': option.value === model }]"
      @click="choose(option)"
    >
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <MaterialSymbol v-if="option.value === model && !option.keepIcon" class="m3-icon" :icon="check" />
      <MaterialSymbol v-else-if="option.icon" class="m3-icon" :icon="option.icon" />
      <span v-if="option.color" class="m3-choice__dot" :style="{ '--_dot': option.color, '--_ground': option.ground }" aria-hidden="true"></span>
      <span class="m3-choice__label">{{ option.label }}</span>
    </button>
  </div>
</template>

<style>
@layer primitives {
  .m3-choice__dot {
    flex: none;
    inline-size: var(--s-16);
    block-size: var(--s-16);
    border-radius: 50%;
    box-sizing: border-box;
    border: var(--s-4) solid var(--_ground, var(--c-surface));
    background-color: var(--_dot);
    outline: 1px solid var(--c-outline-variant);
  }

  .m3-choice {
    display: flex;
    gap: var(--button-group-connected-gap);
  }

  .m3-choice__option {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    justify-content: center;
    gap: var(--s-8);
    min-inline-size: 0;
    block-size: var(--choice-height);
    padding-inline: var(--s-12);
    border: 0;
    border-radius: var(--r-small);
    background-color: var(--c-surface-container-high);
    color: var(--c-on-surface-variant);
    font-family: var(--font);
    font-size: var(--t-label-large-size);
    font-weight: var(--t-label-large-weight);
    line-height: var(--t-label-large-line-height);
    letter-spacing: var(--ls-label-large);
    white-space: nowrap;
    --_icon: var(--choice-icon);
    /* Half the height, not --r-full: a huge radius beside a small one makes
       CSS scale every corner of the box down to almost nothing. */
    --_full: calc(var(--choice-height) / 2);
  }

  .m3-choice__option:first-child {
    border-start-start-radius: var(--_full);
    border-end-start-radius: var(--_full);
  }

  .m3-choice__option:last-child {
    border-start-end-radius: var(--_full);
    border-end-end-radius: var(--_full);
  }

  .m3-choice__option.is-selected {
    border-radius: var(--_full);
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
    font-weight: var(--t-label-large-weight-emphasized);
  }

  .m3-choice__label {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Narrow windows: widths follow the labels and only the chosen option keeps its icon (the check), so four labels fit. */
  @media (width < 600px) {
    .m3-choice__option {
      flex: 1 1 auto;
      gap: var(--s-4);
      padding-inline: var(--s-8);
    }

    .m3-choice__option:not(.is-selected) .m3-icon {
      display: none;
    }
  }

  .m3-choice__option[aria-disabled="true"] {
    opacity: var(--state-disabled);
  }
}
</style>
