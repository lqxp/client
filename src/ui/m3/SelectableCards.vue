<script setup lang="ts" generic="T extends string | number">
/**
 * One of a few options that need a picture or a description: cards with
 * radio semantics. The selected card gets a 2 px primary outline and a check
 * badge. The `option` slot draws each card's preview; the label is the
 * card's caption and its accessible name.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check } from "@/ui/icons/symbols";
import { onRadioGroupKey, tabStopValue } from "./radioGroup";
import type { CardOption } from "./types";
import "./m3.css";


const props = defineProps<{ options: readonly CardOption<T>[]; label: string; /** Name of a data attribute each card carries with its value (tests, tours). */ optionAttr?: string }>();
const model = defineModel<T>({ required: true });
defineSlots<{ option?(props: { option: CardOption<T>; selected: boolean }): unknown }>();

function choose(option: CardOption<T>): void {
  if (!option.disabled) model.value = option.value;
}
</script>

<template>
  <div class="m3-cards" role="radiogroup" :aria-label="props.label" @keydown="onRadioGroupKey">
    <div
      v-for="option in props.options"
      :key="option.value"
      role="radio"
      :aria-checked="option.value === model"
      v-bind="props.optionAttr ? { [props.optionAttr]: option.value } : {}"
      :aria-disabled="option.disabled || undefined"
      :tabindex="option.value === tabStopValue(props.options, model) ? 0 : -1"
      :class="['m3-cards__card', 'm3-interactive', 'm3-ring', 'motion-state', { 'is-selected': option.value === model }]"
      @click="choose(option)"
    >
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <span class="m3-cards__caption">{{ option.label }}</span>
      <span v-if="option.value === model" class="m3-cards__badge" aria-hidden="true"><MaterialSymbol class="m3-icon" :icon="check" /></span>
      <slot name="option" :option="option" :selected="option.value === model" />
      <span v-if="option.description" class="m3-cards__description">{{ option.description }}</span>
    </div>
  </div>
</template>

<style>
@layer primitives {
  .m3-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    gap: var(--s-16);
  }

  .m3-cards__card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
    padding: var(--selectable-card-pad);
    border-radius: var(--r-extra-large);
    background-color: var(--card-in);
    color: var(--c-on-surface);
    font-family: var(--font);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
  }

  .m3-cards__card.is-selected {
    outline: var(--selectable-card-outline) solid var(--c-primary);
    outline-offset: calc(-1 * var(--selectable-card-outline));
  }

  .m3-cards__caption {
    padding-inline-end: var(--selectable-card-badge);
    color: var(--c-on-surface-variant);
    font-size: var(--t-label-medium-size);
    font-weight: var(--t-label-medium-weight);
    line-height: var(--t-label-medium-line-height);
  }

  .m3-cards__card.is-selected .m3-cards__caption {
    color: var(--c-on-surface);
  }

  .m3-cards__badge {
    position: absolute;
    inset-block-start: var(--s-12);
    inset-inline-end: var(--s-12);
    display: grid;
    place-items: center;
    inline-size: var(--selectable-card-badge);
    block-size: var(--selectable-card-badge);
    border-radius: var(--r-full);
    background-color: var(--c-primary);
    color: var(--c-on-primary);
    --_icon: var(--selectable-card-badge-icon);
  }

  .m3-cards__description {
    color: var(--c-on-surface-variant);
  }

  .m3-cards__card[aria-disabled="true"] {
    opacity: var(--state-disabled);
  }
}
</style>
