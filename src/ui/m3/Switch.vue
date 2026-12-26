<script setup lang="ts">
/**
 * Switch on a native checkbox with role="switch", so keyboard, form and
 * screen reader behaviour are the browser's. The label (slot) is clickable.
 * On, the handle shows a check; with `icons` it shows a cross when off.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, close } from "@/ui/icons/symbols";
import "./m3.css";

const props = withDefaults(defineProps<{ disabled?: boolean; icons?: boolean; name?: string | undefined }>(), { disabled: false, icons: false, name: undefined });
const checked = defineModel<boolean>({ default: false });
</script>

<template>
  <label :class="['m3-switch', { 'is-on': checked, 'has-icons': props.icons, 'is-disabled': props.disabled }]">
    <span class="m3-switch__control">
      <input v-model="checked" class="m3-switch__input" type="checkbox" role="switch" :name="props.name" :disabled="props.disabled" />
      <span class="m3-switch__track m3-ring motion-state" aria-hidden="true">
        <span class="m3-switch__slot motion-state">
          <span class="m3-switch__state motion-state"></span>
          <span class="m3-switch__handle motion-state">
            <MaterialSymbol v-if="checked || props.icons" class="m3-switch__icon" :icon="checked ? check : close" />
          </span>
        </span>
      </span>
    </span>
    <span class="m3-switch__label"><slot /></span>
  </label>
</template>

<style>
@layer primitives {
  .m3-switch {
    display: inline-flex;
    align-items: center;
    gap: var(--s-16);
    color: var(--c-on-surface);
    font-family: var(--font);
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
    cursor: pointer;
  }

  .m3-switch__control {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex: none;
    min-block-size: var(--target-min);
  }

  .m3-switch__input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .m3-switch__track {
    display: block;
    box-sizing: border-box;
    inline-size: var(--switch-width);
    block-size: var(--switch-height);
    border: var(--switch-outline) solid var(--c-outline);
    border-radius: var(--r-full);
    background-color: var(--c-surface-container-highest);
    pointer-events: none;
  }

  .m3-switch.is-on .m3-switch__track {
    border-color: var(--c-primary);
    background-color: var(--c-primary);
  }

  .m3-switch__input:focus-visible + .m3-switch__track {
    outline: var(--focus-width) solid var(--c-secondary);
    outline-offset: var(--focus-offset);
  }

  /* A square of the track's height that slides from one end to the other. */
  .m3-switch__slot {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    inline-size: calc(var(--switch-height) - 2 * var(--switch-outline));
    block-size: 100%;
  }

  .m3-switch.is-on .m3-switch__slot {
    translate: calc(var(--switch-width) - var(--switch-height)) 0;
  }

  .m3-switch__state {
    position: absolute;
    inline-size: var(--switch-state);
    block-size: var(--switch-state);
    border-radius: var(--r-full);
    background-color: var(--c-on-surface);
    opacity: 0;
  }

  .m3-switch.is-on .m3-switch__state {
    background-color: var(--c-primary);
  }

  .m3-switch:hover .m3-switch__state {
    opacity: var(--state-hover);
  }

  .m3-switch:has(:focus-visible) .m3-switch__state {
    opacity: var(--state-focus);
  }

  .m3-switch__handle {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    inline-size: var(--switch-handle-on);
    block-size: var(--switch-handle-on);
    border-radius: var(--r-full);
    background-color: var(--c-outline);
    color: var(--c-surface-container-highest);
    scale: var(--switch-scale-off);
  }

  .m3-switch.is-on .m3-switch__handle {
    background-color: var(--c-on-primary);
    color: var(--c-on-primary-container);
    scale: 1;
  }

  .m3-switch.has-icons .m3-switch__handle {
    scale: 1;
  }

  .m3-switch__control:active .m3-switch__handle {
    scale: var(--switch-scale-pressed);
  }

  .m3-switch__icon {
    inline-size: var(--switch-icon);
    block-size: var(--switch-icon);
  }

  .m3-switch.is-disabled {
    cursor: default;
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }

  .m3-switch.is-disabled .m3-switch__track {
    opacity: var(--state-disabled);
  }
}
</style>
