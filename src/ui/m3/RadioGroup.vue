<script setup lang="ts" generic="T extends string | number">
/**
 * One-of-N rows with a radio button, on native radio inputs (arrows, Tab
 * stop and form value come from the browser). The `row` slot draws what sits
 * between the button and the end of the row (an avatar and two lines of text).
 */
import { useId } from "vue";
import type { RadioOption } from "./types";
import "./m3.css";

const props = withDefaults(defineProps<{ options: readonly RadioOption<T>[]; label: string; error?: boolean }>(), { error: false });
const model = defineModel<T>({ required: true });
defineSlots<{ row?(props: { option: RadioOption<T>; selected: boolean }): unknown }>();
const group = useId();
</script>

<template>
  <div class="m3-radios" role="radiogroup" :aria-label="props.label" :aria-invalid="props.error || undefined">
    <label v-for="option in props.options" :key="option.value" :class="['m3-radio', 'motion-state', { 'is-on': option.value === model, 'is-error': props.error, 'is-disabled': option.disabled }]">
      <span class="m3-radio__control">
        <input v-model="model" class="m3-radio__input" type="radio" :name="group" :value="option.value" :disabled="option.disabled" />
        <span class="m3-radio__state motion-state" aria-hidden="true"></span>
        <span class="m3-radio__ring m3-ring motion-state" aria-hidden="true"></span>
      </span>
      <span class="m3-radio__body">
        <slot name="row" :option="option" :selected="option.value === model">
          <span class="m3-radio__label">{{ option.label }}</span>
        </slot>
      </span>
    </label>
  </div>
</template>

<style>
@layer primitives {
  .m3-radios {
    display: flex;
    flex-direction: column;
    gap: var(--list-segmented-gap);
  }

  .m3-radio {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    min-block-size: var(--target-min);
    padding-inline: var(--s-4) var(--s-16);
    border-radius: var(--r-medium);
    background-color: var(--c-surface-container);
    color: var(--c-on-surface);
    font-family: var(--font);
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
    cursor: pointer;
    --_on: var(--c-primary);
    --_edge: var(--c-on-surface-variant);
  }

  .m3-radio.is-on {
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
  }

  .m3-radio.is-error {
    --_on: var(--c-error);
    --_edge: var(--c-error);
  }

  .m3-radio__control {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    inline-size: var(--target-min);
    block-size: var(--target-min);
  }

  .m3-radio__input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .m3-radio__state {
    position: absolute;
    inline-size: var(--radio-state);
    block-size: var(--radio-state);
    border-radius: var(--r-full);
    background-color: var(--c-on-surface);
    opacity: 0;
    pointer-events: none;
  }

  .m3-radio.is-on .m3-radio__state {
    background-color: var(--_on);
  }

  .m3-radio:hover .m3-radio__state {
    opacity: var(--state-hover);
  }

  .m3-radio__input:focus-visible ~ .m3-radio__state {
    opacity: var(--state-focus);
  }

  .m3-radio__ring {
    position: relative;
    box-sizing: border-box;
    inline-size: var(--radio-icon);
    block-size: var(--radio-icon);
    border: var(--radio-outline) solid var(--_edge);
    border-radius: var(--r-full);
    pointer-events: none;
  }

  .m3-radio__ring::after {
    content: "";
    position: absolute;
    inset: calc((var(--radio-icon) - var(--radio-dot)) / 2 - var(--radio-outline));
    border-radius: var(--r-full);
    background-color: var(--_on);
    transform: scale(var(--_dot, 0));
  }

  .m3-radio.is-on .m3-radio__ring {
    border-color: var(--_on);
  }


  .m3-radio__input:focus-visible ~ .m3-radio__ring {
    outline: var(--focus-width) solid var(--c-secondary);
    outline-offset: var(--focus-offset);
  }

  .m3-radio__body {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--s-12);
    min-inline-size: 0;
    padding-block: var(--s-4);
  }

  .m3-radio.is-disabled {
    cursor: default;
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
    --_on: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
    --_edge: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }
}
</style>
