<script setup lang="ts">
/**
 * Common button in the five Expressive sizes; `danger` and `danger-tonal`
 * are for destructive actions. Pressing squares the corners
 * off; a toggle button changes shape once selected (round turns square,
 * square turns round). Button groups set the corner properties of their
 * items, which is why every default here sits in :where().
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { SymbolPaths } from "@/ui/icons/symbols";
import type { ButtonVariant, ContainerShape, Size } from "./types";
import "./m3.css";

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant;
    size?: Size;
    shape?: ContainerShape;
    icon?: SymbolPaths | undefined;
    toggle?: boolean;
    disabled?: boolean;
    type?: "button" | "submit";
  }>(),
  { variant: "filled", size: "s", shape: "round", icon: undefined, toggle: false, disabled: false, type: "button" },
);
const selected = defineModel<boolean>("selected", { default: false });

function toggleSelected(): void {
  if (props.toggle) selected.value = !selected.value;
}
</script>

<template>
  <button
    :type="props.type"
    :disabled="props.disabled"
    :aria-pressed="props.toggle ? selected : undefined"
    :class="['m3-button', 'm3-interactive', `m3-button--${props.variant}`, `m3-button--${props.size}`, `m3-button--${props.shape}`, { 'is-selected': props.toggle && selected, 'is-toggle': props.toggle }]"
    @click="toggleSelected"
  >
    <span class="m3-button__container m3-ring motion-state motion-press">
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <MaterialSymbol v-if="props.icon" class="m3-icon" :icon="props.icon" :filled="props.toggle && selected" />
      <span class="m3-button__label"><slot /></span>
    </span>
  </button>
</template>

<style>
@layer primitives {
  .m3-button {
    display: inline-flex;
    align-items: center;
    min-inline-size: var(--target-min);
    min-block-size: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    font-family: var(--font);
  }

  /* Full corners as half the height: 9999px next to a small corner would
     shrink the small one to nothing (CSS scales radii that overlap). */
  :where(.m3-button) {
    --_full: calc(var(--_h) / 2);
    --_r: var(--_full);
    --_r-selected: var(--_square);
    --_r-pressed: var(--_pressed);
    --_fg: var(--c-on-primary);
    --_bg: var(--c-primary);
  }

  :where(.m3-button--square) {
    --_r: var(--_square);
    --_r-selected: var(--_full);
  }

  :where(.m3-button--xs) {
    --_h: var(--button-height-xs);
    --_pad: var(--button-pad-xs);
    --_icon: var(--button-icon-xs);
    --_gap: var(--button-gap-xs);
    --_outline: var(--button-outline-xs);
    --_square: var(--r-medium);
    --_pressed: var(--r-small);
    --_size: var(--t-label-large-size);
    --_line: var(--t-label-large-line-height);
    --_weight: var(--t-label-large-weight-emphasized);
  }

  :where(.m3-button--s) {
    --_h: var(--button-height-s);
    --_pad: var(--button-pad-s);
    --_icon: var(--button-icon-s);
    --_gap: var(--button-gap-s);
    --_outline: var(--button-outline-s);
    --_square: var(--r-medium);
    --_pressed: var(--r-small);
    --_size: var(--t-label-large-size);
    --_line: var(--t-label-large-line-height);
    --_weight: var(--t-label-large-weight-emphasized);
  }

  :where(.m3-button--m) {
    --_h: var(--button-height-m);
    --_pad: var(--button-pad-m);
    --_icon: var(--button-icon-m);
    --_gap: var(--button-gap-m);
    --_outline: var(--button-outline-m);
    --_square: var(--r-large);
    --_pressed: var(--r-medium);
    --_size: var(--t-title-medium-size);
    --_line: var(--t-title-medium-line-height);
    --_weight: var(--t-title-medium-weight-emphasized);
  }

  :where(.m3-button--l) {
    --_h: var(--button-height-l);
    --_pad: var(--button-pad-l);
    --_icon: var(--button-icon-l);
    --_gap: var(--button-gap-l);
    --_outline: var(--button-outline-l);
    --_square: var(--r-extra-large);
    --_pressed: var(--r-large);
    --_size: var(--t-headline-small-size);
    --_line: var(--t-headline-small-line-height);
    --_weight: var(--t-headline-small-weight);
  }

  :where(.m3-button--xl) {
    --_h: var(--button-height-xl);
    --_pad: var(--button-pad-xl);
    --_icon: var(--button-icon-xl);
    --_gap: var(--button-gap-xl);
    --_outline: var(--button-outline-xl);
    --_square: var(--r-extra-large);
    --_pressed: var(--r-large);
    --_size: var(--t-headline-large-size);
    --_line: var(--t-headline-large-line-height);
    --_weight: var(--t-headline-large-weight);
  }

  :where(.m3-button--tonal) {
    --_fg: var(--c-on-secondary-container);
    --_bg: var(--c-secondary-container);
  }

  :where(.m3-button--outlined) {
    --_fg: var(--c-on-surface-variant);
    --_bg: transparent;
    --_border: var(--c-outline-variant);
  }

  :where(.m3-button--text) {
    --_fg: var(--c-primary);
    --_bg: transparent;
  }

  :where(.m3-button--text.m3-button--s) {
    --_pad: var(--button-pad-xs);
  }

  :where(.m3-button--main) {
    --_fg: var(--_f, var(--sheet-on-ink));
    --_bg: var(--_ink, var(--sheet-ink));
  }

  :where(.m3-button--hollow) {
    --_fg: currentcolor;
    --_bg: var(--_strong, var(--c-surface-container-highest));
  }

  .m3-button--hollow {
    color: inherit;
  }

  :where(.m3-button--danger) {
    --_fg: var(--c-on-error);
    --_bg: var(--c-error);
  }

  :where(.m3-button--danger-tonal) {
    --_fg: var(--c-on-error-container);
    --_bg: var(--c-error-container);
  }

  :where(.m3-button--elevated) {
    --_fg: var(--c-primary);
    --_bg: var(--c-surface-container-low);
    --_shadow: var(--e-1);
  }

  /* Toggle buttons: unselected and selected colours differ from the plain ones. */
  :where(.m3-button--filled.is-toggle) {
    --_fg: var(--c-on-surface-variant);
    --_bg: var(--c-surface-container);
  }

  :where(.m3-button--tonal.is-selected) {
    --_fg: var(--c-on-secondary);
    --_bg: var(--c-secondary);
  }

  :where(.m3-button--filled.is-selected, .m3-button--elevated.is-selected) {
    --_fg: var(--c-on-primary);
    --_bg: var(--c-primary);
  }

  :where(.m3-button--outlined.is-selected) {
    --_fg: var(--c-inverse-on-surface);
    --_bg: var(--c-inverse-surface);
    --_border: transparent;
  }

  .m3-button.is-selected {
    --_r: var(--_r-selected);
  }

  .m3-button:active {
    --_r: var(--_r-pressed);
  }

  .m3-button--elevated:hover {
    --_shadow: var(--e-2);
  }

  .m3-button__container {
    position: relative;
    display: inline-flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    gap: var(--_gap);
    box-sizing: border-box;
    block-size: var(--_h);
    padding-inline: calc(var(--_pad) + var(--_grow, 0px));
    border: var(--_outline) solid var(--_border, transparent);
    border-radius: var(--_r-start, var(--_r)) var(--_r-end, var(--_r)) var(--_r-end, var(--_r)) var(--_r-start, var(--_r));
    background-color: var(--_bg);
    box-shadow: var(--_shadow, none);
    color: var(--_fg);
    font-size: var(--_size);
    font-weight: var(--_weight);
    line-height: var(--_line);
    white-space: nowrap;
  }

  .m3-button:disabled .m3-button__container {
    border-color: transparent;
    background-color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled-container) * 100%), transparent);
    box-shadow: none;
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }

  .m3-button--text:disabled .m3-button__container {
    background-color: transparent;
  }

  .m3-button--outlined:disabled .m3-button__container {
    border-color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled-container) * 100%), transparent);
    background-color: transparent;
  }

  .m3-button__label:empty {
    display: none;
  }
}
</style>
