<script setup lang="ts">
/**
 * Icon button in the five Expressive sizes and three widths. `label` is the
 * accessible name; a toggle shows the filled symbol once selected.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { SymbolPaths } from "@/ui/icons/symbols";
import type { ContainerShape, IconButtonVariant, IconButtonWidth, Size } from "./types";
import "./m3.css";

const props = withDefaults(
  defineProps<{
    icon: SymbolPaths;
    label: string;
    variant?: IconButtonVariant;
    size?: Size;
    width?: IconButtonWidth;
    shape?: ContainerShape;
    toggle?: boolean;
    disabled?: boolean;
  }>(),
  { variant: "standard", size: "s", width: "default", shape: "round", toggle: false, disabled: false },
);
const selected = defineModel<boolean>("selected", { default: false });

function toggleSelected(): void {
  if (props.toggle) selected.value = !selected.value;
}
</script>

<template>
  <button
    type="button"
    :aria-label="props.label"
    :disabled="props.disabled"
    :aria-pressed="props.toggle ? selected : undefined"
    :class="['m3-icon-button', 'm3-interactive', `m3-icon-button--${props.variant}`, `m3-icon-button--${props.size}`, `m3-icon-button--${props.width}`, `m3-icon-button--${props.shape}`, { 'is-selected': props.toggle && selected, 'is-toggle': props.toggle }]"
    @click="toggleSelected"
  >
    <span class="m3-icon-button__container m3-ring motion-state motion-press">
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <MaterialSymbol class="m3-icon" :icon="props.icon" :filled="props.toggle && selected" />
    </span>
  </button>
</template>

<style>
@layer primitives {
  .m3-icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: var(--target-min);
    min-block-size: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
  }

  /* Full corners as half the height: 9999px next to a small corner would
     shrink the small one to nothing (CSS scales radii that overlap). */
  :where(.m3-icon-button) {
    --_full: calc(var(--_h) / 2);
    --_r: var(--_full);
    --_r-selected: var(--_square);
    --_r-pressed: var(--_pressed);
    --_fg: var(--c-on-surface-variant);
    --_bg: transparent;
  }

  :where(.m3-icon-button--square) {
    --_r: var(--_square);
    --_r-selected: var(--_full);
  }

  :where(.m3-icon-button--xs) {
    --_h: var(--button-height-xs);
    --_icon: var(--icon-button-icon-xs);
    --_outline: var(--button-outline-xs);
    --_square: var(--r-medium);
    --_pressed: var(--r-small);
    --_pad: var(--icon-button-pad-xs);
  }

  :where(.m3-icon-button--s) {
    --_h: var(--button-height-s);
    --_icon: var(--icon-button-icon-s);
    --_outline: var(--button-outline-s);
    --_square: var(--r-medium);
    --_pressed: var(--r-small);
    --_pad: var(--icon-button-pad-s);
  }

  :where(.m3-icon-button--m) {
    --_h: var(--button-height-m);
    --_icon: var(--icon-button-icon-m);
    --_outline: var(--button-outline-m);
    --_square: var(--r-large);
    --_pressed: var(--r-medium);
    --_pad: var(--icon-button-pad-m);
  }

  :where(.m3-icon-button--l) {
    --_h: var(--button-height-l);
    --_icon: var(--icon-button-icon-l);
    --_outline: var(--button-outline-l);
    --_square: var(--r-extra-large);
    --_pressed: var(--r-large);
    --_pad: var(--icon-button-pad-l);
  }

  :where(.m3-icon-button--xl) {
    --_h: var(--button-height-xl);
    --_icon: var(--icon-button-icon-xl);
    --_outline: var(--button-outline-xl);
    --_square: var(--r-extra-large);
    --_pressed: var(--r-large);
    --_pad: var(--icon-button-pad-xl);
  }

  :where(.m3-icon-button--narrow.m3-icon-button--xs) { --_pad: var(--icon-button-narrow-xs); }
  :where(.m3-icon-button--narrow.m3-icon-button--s) { --_pad: var(--icon-button-narrow-s); }
  :where(.m3-icon-button--narrow.m3-icon-button--m) { --_pad: var(--icon-button-narrow-m); }
  :where(.m3-icon-button--narrow.m3-icon-button--l) { --_pad: var(--icon-button-narrow-l); }
  :where(.m3-icon-button--narrow.m3-icon-button--xl) { --_pad: var(--icon-button-narrow-xl); }
  :where(.m3-icon-button--wide.m3-icon-button--xs) { --_pad: var(--icon-button-wide-xs); }
  :where(.m3-icon-button--wide.m3-icon-button--s) { --_pad: var(--icon-button-wide-s); }
  :where(.m3-icon-button--wide.m3-icon-button--m) { --_pad: var(--icon-button-wide-m); }
  :where(.m3-icon-button--wide.m3-icon-button--l) { --_pad: var(--icon-button-wide-l); }
  :where(.m3-icon-button--wide.m3-icon-button--xl) { --_pad: var(--icon-button-wide-xl); }

  :where(.m3-icon-button--standard.is-selected) {
    --_fg: var(--c-primary);
  }

  :where(.m3-icon-button--filled) {
    --_fg: var(--c-on-primary);
    --_bg: var(--c-primary);
  }

  :where(.m3-icon-button--filled.is-toggle) {
    --_fg: var(--c-primary);
    --_bg: var(--c-surface-container);
  }

  :where(.m3-icon-button--filled.is-selected) {
    --_fg: var(--c-on-primary);
    --_bg: var(--c-primary);
  }

  :where(.m3-icon-button--tonal) {
    --_fg: var(--c-on-secondary-container);
    --_bg: var(--c-secondary-container);
  }

  :where(.m3-icon-button--tonal.is-selected) {
    --_fg: var(--c-on-secondary);
    --_bg: var(--c-secondary);
  }

  :where(.m3-icon-button--outlined) {
    --_border: var(--c-outline-variant);
  }

  :where(.m3-icon-button--outlined.is-selected) {
    --_fg: var(--c-inverse-on-surface);
    --_bg: var(--c-inverse-surface);
    --_border: transparent;
  }

  .m3-icon-button.is-selected {
    --_r: var(--_r-selected);
  }

  .m3-icon-button:active {
    --_r: var(--_r-pressed);
  }

  .m3-icon-button__container {
    position: relative;
    display: inline-flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    block-size: var(--_h);
    padding-inline: calc(var(--_pad) + var(--_grow, 0px));
    border: var(--_outline) solid var(--_border, transparent);
    border-radius: var(--_r-start, var(--_r)) var(--_r-end, var(--_r)) var(--_r-end, var(--_r)) var(--_r-start, var(--_r));
    background-color: var(--_bg);
    color: var(--_fg);
  }

  .m3-icon-button:disabled .m3-icon-button__container {
    border-color: transparent;
    background-color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled-container) * 100%), transparent);
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }

  .m3-icon-button--standard:disabled .m3-icon-button__container {
    background-color: transparent;
  }
}
</style>
