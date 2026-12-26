<script setup lang="ts">
/**
 * Checkbox on a native input (keyboard, forms and the mixed state come from
 * the browser). `indeterminate` shows a dash and reports "mixed". Other
 * attributes (name, data-*) go to the input.
 */
import { ref, watchEffect } from "vue";
import "./m3.css";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{ disabled?: boolean; indeterminate?: boolean; error?: boolean }>(), {
  disabled: false,
  indeterminate: false,
  error: false,
});
const checked = defineModel<boolean>({ default: false });
const input = ref<HTMLInputElement | null>(null);

// `indeterminate` is a DOM property with no attribute.
watchEffect(() => {
  if (input.value) input.value.indeterminate = props.indeterminate;
});
</script>

<template>
  <label :class="['m3-checkbox', { 'is-on': checked || props.indeterminate, 'is-error': props.error, 'is-disabled': props.disabled }]">
    <span class="m3-checkbox__control">
      <input ref="input" v-model="checked" v-bind="$attrs" class="m3-checkbox__input" type="checkbox" :disabled="props.disabled" :aria-invalid="props.error || undefined" />
      <span class="m3-checkbox__state motion-state" aria-hidden="true"></span>
      <span class="m3-checkbox__box m3-ring motion-state" aria-hidden="true">
        <svg class="m3-checkbox__mark" viewBox="0 0 18 18" width="18" height="18" focusable="false">
          <path v-if="props.indeterminate" class="m3-checkbox__path motion-state" pathLength="1" d="M4 9h10" />
          <path v-else class="m3-checkbox__path motion-state" pathLength="1" d="M3.5 9.5l3.5 3.5 7.5-8" />
        </svg>
      </span>
    </span>
    <span class="m3-checkbox__label"><slot /></span>
  </label>
</template>

<style>
@layer primitives {
  .m3-checkbox {
    display: inline-flex;
    align-items: center;
    gap: var(--s-4);
    color: var(--c-on-surface);
    font-family: var(--font);
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
    cursor: pointer;
    --_on: var(--c-primary);
    --_edge: var(--c-on-surface-variant);
  }

  .m3-checkbox.is-error {
    --_on: var(--c-error);
    --_edge: var(--c-error);
    --_mark: var(--c-on-error);
  }

  .m3-checkbox__control {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    inline-size: var(--target-min);
    block-size: var(--target-min);
  }

  .m3-checkbox__input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .m3-checkbox__state {
    position: absolute;
    inline-size: var(--checkbox-state);
    block-size: var(--checkbox-state);
    border-radius: var(--r-full);
    background-color: var(--c-on-surface);
    opacity: 0;
    pointer-events: none;
  }

  .m3-checkbox.is-on .m3-checkbox__state {
    background-color: var(--_on);
  }

  .m3-checkbox:hover .m3-checkbox__state {
    opacity: var(--state-hover);
  }

  .m3-checkbox__input:focus-visible ~ .m3-checkbox__state {
    opacity: var(--state-focus);
  }

  .m3-checkbox__box {
    position: relative;
    display: flex;
    box-sizing: border-box;
    inline-size: var(--checkbox-box);
    block-size: var(--checkbox-box);
    border: var(--checkbox-outline) solid var(--_edge);
    border-radius: var(--checkbox-corner);
    background-color: transparent;
    color: var(--_mark, var(--c-on-primary));
    pointer-events: none;
  }

  .m3-checkbox.is-on .m3-checkbox__box {
    border-color: var(--_on);
    background-color: var(--_on);
  }

  .m3-checkbox__input:focus-visible ~ .m3-checkbox__box {
    outline: var(--focus-width) solid var(--c-secondary);
    outline-offset: var(--focus-offset);
  }

  /* The box is drawn without its border inside: the mark spans the full 18 px. */
  .m3-checkbox__mark {
    position: absolute;
    inset: calc(-1 * var(--checkbox-outline));
    overflow: visible;
  }

  .m3-checkbox__path {
    fill: none;
    stroke: currentColor;
    stroke-width: var(--checkbox-outline);
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
  }

  .m3-checkbox.is-on .m3-checkbox__path {
    stroke-dashoffset: 0;
  }

  .m3-checkbox.is-disabled {
    cursor: default;
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
    --_on: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
    --_edge: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }
}
</style>
