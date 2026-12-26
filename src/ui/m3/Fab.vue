<script setup lang="ts">
/**
 * Floating action button, 56, 80 or 96 px. With `extended` the label shows
 * next to the icon (extended FAB); otherwise the label is the accessible name.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { SymbolPaths } from "@/ui/icons/symbols";
import "./m3.css";

export type FabColor = "primary-container" | "secondary-container" | "tertiary-container" | "primary" | "secondary" | "tertiary";

const props = withDefaults(
  defineProps<{ icon: SymbolPaths; label: string; size?: "s" | "m" | "l"; color?: FabColor; extended?: boolean }>(),
  { size: "s", color: "primary-container", extended: false },
);
</script>

<template>
  <button
    type="button"
    :aria-label="props.extended ? undefined : props.label"
    :class="['m3-fab', 'm3-interactive', `m3-fab--${props.size}`, `m3-fab--${props.color}`, { 'm3-fab--extended': props.extended }]"
  >
    <span class="m3-fab__container m3-ring motion-state">
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <MaterialSymbol class="m3-icon" :icon="props.icon" />
      <span v-if="props.extended" class="m3-fab__label">{{ props.label }}</span>
    </span>
  </button>
</template>

<style>
@layer primitives {
  .m3-fab {
    display: inline-flex;
    padding: 0;
    border: 0;
    background: none;
    font-family: var(--font);
    --_size: var(--fab-size);
    --_icon: var(--fab-icon);
    --_pad: var(--fab-pad);
    --_gap: var(--fab-gap);
    --_r: var(--r-large);
    --_type-size: var(--t-title-medium-size);
    --_type-line: var(--t-title-medium-line-height);
    --_type-weight: var(--t-title-medium-weight);
    --_shadow: var(--e-1);
  }

  .m3-fab--m {
    --_size: var(--fab-size-m);
    --_icon: var(--fab-icon-m);
    --_pad: var(--fab-pad-m);
    --_gap: var(--fab-gap-m);
    --_r: var(--r-large-increased);
    --_type-size: var(--t-title-large-size);
    --_type-line: var(--t-title-large-line-height);
    --_type-weight: var(--t-title-large-weight);
  }

  .m3-fab--l {
    --_size: var(--fab-size-l);
    --_icon: var(--fab-icon-l);
    --_pad: var(--fab-pad-l);
    --_gap: var(--fab-gap-l);
    --_r: var(--r-extra-large);
    --_type-size: var(--t-headline-small-size);
    --_type-line: var(--t-headline-small-line-height);
    --_type-weight: var(--t-headline-small-weight);
  }

  .m3-fab--primary-container { --_fg: var(--c-on-primary-container); --_bg: var(--c-primary-container); }
  .m3-fab--secondary-container { --_fg: var(--c-on-secondary-container); --_bg: var(--c-secondary-container); }
  .m3-fab--tertiary-container { --_fg: var(--c-on-tertiary-container); --_bg: var(--c-tertiary-container); }
  .m3-fab--primary { --_fg: var(--c-on-primary); --_bg: var(--c-primary); }
  .m3-fab--secondary { --_fg: var(--c-on-secondary); --_bg: var(--c-secondary); }
  .m3-fab--tertiary { --_fg: var(--c-on-tertiary); --_bg: var(--c-tertiary); }

  .m3-fab:hover {
    --_shadow: var(--e-2);
  }

  .m3-fab__container {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--_gap);
    box-sizing: border-box;
    min-inline-size: var(--_size);
    block-size: var(--_size);
    border-radius: var(--_r);
    background-color: var(--_bg);
    box-shadow: var(--_shadow);
    color: var(--_fg);
    font-size: var(--_type-size);
    font-weight: var(--_type-weight);
    line-height: var(--_type-line);
  }

  .m3-fab--extended .m3-fab__container {
    padding-inline: var(--_pad);
    white-space: nowrap;
  }

  /* The small extended FAB carries a label-large label (phones' New chat). */
  .m3-fab--extended.m3-fab--s .m3-fab__container {
    gap: var(--s-12);
    padding-inline: var(--s-16) var(--s-20);
    font-size: var(--t-label-large-size);
    font-weight: var(--t-label-large-weight-emphasized);
    line-height: var(--t-label-large-line-height);
  }
}
</style>
