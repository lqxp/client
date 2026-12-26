<script setup lang="ts">
/**
 * Split button: a main action and a menu button joined 2 px apart. The
 * inner corners round off on hover and press; while the menu is open the
 * menu button turns fully round and its chevron points up. Put a Menu in the
 * `menu` slot: it opens below the button.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { keyboardArrowDown } from "@/ui/icons/symbols";
import type { SymbolPaths } from "@/ui/icons/symbols";
import "./m3.css";

type SplitVariant = "filled" | "tonal" | "outlined" | "elevated";

const props = withDefaults(
  defineProps<{ variant?: SplitVariant; size?: "s" | "m" | "l"; icon?: SymbolPaths | undefined; menuLabel: string; disabled?: boolean }>(),
  { variant: "filled", size: "s", icon: undefined, disabled: false },
);
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ click: [] }>();
</script>

<template>
  <div :class="['m3-split', `m3-split--${props.variant}`, `m3-split--${props.size}`, { 'is-open': open }]">
    <button type="button" class="m3-split__lead m3-interactive" :disabled="props.disabled" @click="emit('click')">
      <span class="m3-split__part m3-split__part--lead m3-ring motion-state">
        <span class="m3-state motion-state" aria-hidden="true"></span>
        <MaterialSymbol v-if="props.icon" class="m3-icon" :icon="props.icon" />
        <slot />
      </span>
    </button>
    <button
      type="button"
      class="m3-split__trail m3-interactive"
      :aria-label="props.menuLabel"
      aria-haspopup="menu"
      :aria-expanded="open"
      :disabled="props.disabled"
      @click="open = !open"
    >
      <span class="m3-split__part m3-split__part--trail m3-ring motion-state">
        <span class="m3-state motion-state" aria-hidden="true"></span>
        <MaterialSymbol class="m3-icon m3-split__chevron motion-state" :icon="keyboardArrowDown" />
      </span>
    </button>
    <slot name="menu" />
  </div>
</template>

<style>
@layer primitives {
  .m3-split {
    position: relative;
    display: inline-flex;
    gap: var(--button-group-connected-gap);
    --_fg: var(--c-on-primary);
    --_bg: var(--c-primary);
    --_inner: var(--r-extra-small);
    --_inner-active: var(--r-medium);
    /* Half the height, not 9999px, so the small inner corners keep their size. */
    --_full: calc(var(--_h) / 2);
  }

  .m3-split--s {
    --_h: var(--button-height-s);
    --_icon: var(--button-icon-s);
    --_lead: var(--split-button-lead-s);
    --_lead-end: var(--split-button-lead-end-s);
    --_trail: var(--split-button-trail-s);
    --_chevron: var(--split-button-icon-s);
    --_size: var(--t-label-large-size);
    --_line: var(--t-label-large-line-height);
    --_weight: var(--t-label-large-weight);
  }

  .m3-split--m {
    --_h: var(--button-height-m);
    --_icon: var(--button-icon-m);
    --_lead: var(--split-button-lead-m);
    --_lead-end: var(--split-button-lead-end-m);
    --_trail: var(--split-button-trail-m);
    --_chevron: var(--split-button-icon-m);
    --_size: var(--t-title-medium-size);
    --_line: var(--t-title-medium-line-height);
    --_weight: var(--t-title-medium-weight);
  }

  .m3-split--l {
    --_h: var(--button-height-l);
    --_icon: var(--button-icon-l);
    --_lead: var(--split-button-lead-l);
    --_lead-end: var(--split-button-lead-end-l);
    --_trail: var(--split-button-trail-l);
    --_chevron: var(--split-button-icon-l);
    --_size: var(--t-headline-small-size);
    --_line: var(--t-headline-small-line-height);
    --_weight: var(--t-headline-small-weight);
    --_inner: var(--r-small);
    --_inner-active: var(--r-large-increased);
  }

  .m3-split--tonal {
    --_fg: var(--c-on-secondary-container);
    --_bg: var(--c-secondary-container);
  }

  .m3-split--outlined {
    --_fg: var(--c-on-surface-variant);
    --_bg: transparent;
    --_border: var(--c-outline-variant);
  }

  .m3-split--elevated {
    --_fg: var(--c-primary);
    --_bg: var(--c-surface-container-low);
    --_shadow: var(--e-1);
  }

  .m3-split__lead,
  .m3-split__trail {
    display: inline-flex;
    align-items: center;
    min-inline-size: var(--target-min);
    min-block-size: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    font-family: var(--font);
  }

  .m3-split__part {
    position: relative;
    display: inline-flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    gap: var(--button-gap-s);
    box-sizing: border-box;
    block-size: var(--_h);
    border: 1px solid var(--_border, transparent);
    background-color: var(--_bg);
    box-shadow: var(--_shadow, none);
    color: var(--_fg);
    font-size: var(--_size);
    font-weight: var(--_weight);
    line-height: var(--_line);
    white-space: nowrap;
  }

  .m3-split__part--lead {
    padding-inline: var(--_lead) var(--_lead-end);
    border-radius: var(--_full) var(--_corner, var(--_inner)) var(--_corner, var(--_inner)) var(--_full);
  }

  .m3-split__part--trail {
    padding-inline: var(--_trail);
    border-radius: var(--_corner, var(--_inner)) var(--_full) var(--_full) var(--_corner, var(--_inner));
  }

  .m3-split__lead:hover,
  .m3-split__lead:active,
  .m3-split__trail:hover,
  .m3-split__trail:active {
    --_corner: var(--_inner-active);
  }

  .m3-split.is-open .m3-split__trail {
    --_corner: var(--_full);
  }

  .m3-split__chevron {
    --_icon: var(--_chevron);
  }

  .m3-split.is-open .m3-split__chevron {
    rotate: 0.5turn;
  }

  .m3-split__lead:disabled .m3-split__part,
  .m3-split__trail:disabled .m3-split__part {
    border-color: transparent;
    background-color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled-container) * 100%), transparent);
    box-shadow: none;
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }
}
</style>
