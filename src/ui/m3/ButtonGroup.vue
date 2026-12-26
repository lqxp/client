<script setup lang="ts">
/**
 * A row of buttons or icon buttons of one size. Standard: spaced apart, the
 * pressed item widens while its neighbours give way. Connected: 2 px apart,
 * outer corners round, inner corners small; a selected item turns fully
 * round, which makes a connected group the segmented button of Material 3
 * Expressive (put toggle buttons in it and keep one selected).
 */
import type { Size } from "./types";

const props = withDefaults(defineProps<{ kind?: "standard" | "connected"; size?: Size; label: string }>(), { kind: "standard", size: "s" });
</script>

<template>
  <div role="group" :aria-label="props.label" :class="['m3-button-group', `m3-button-group--${props.kind}`, `m3-button-group--${props.size}`]">
    <slot />
  </div>
</template>

<style>
@layer primitives {
  .m3-button-group {
    display: inline-flex;
    align-items: center;
  }

  .m3-button-group--standard.m3-button-group--xs { gap: var(--button-group-gap-xs); }
  .m3-button-group--standard.m3-button-group--s { gap: var(--button-group-gap-s); }
  .m3-button-group--standard.m3-button-group--m { gap: var(--button-group-gap-m); }
  .m3-button-group--standard.m3-button-group--l { gap: var(--button-group-gap-l); }
  .m3-button-group--standard.m3-button-group--xl { gap: var(--button-group-gap-xl); }

  /* The pressed item takes about 15 % more width from its neighbours. */
  .m3-button-group--standard > :active {
    --_grow: calc(var(--_pad) * 0.3);
  }

  .m3-button-group--standard > :has(+ :active),
  .m3-button-group--standard > :active + * {
    --_grow: calc(var(--_pad) * -0.15);
  }

  .m3-button-group--connected {
    gap: var(--button-group-connected-gap);
    --_inner: var(--r-small);
    --_inner-pressed: var(--r-extra-small);
  }

  .m3-button-group--connected.m3-button-group--l {
    --_inner: var(--r-large);
    --_inner-pressed: var(--r-medium);
  }

  .m3-button-group--connected.m3-button-group--xl {
    --_inner: var(--r-large-increased);
    --_inner-pressed: var(--r-large);
  }

  .m3-button-group--connected > * {
    --_r: var(--_full);
    --_r-pressed: var(--_full);
    --_r-selected: var(--_full);
    flex: 1 1 0;
  }

  .m3-button-group--connected > :not(:first-child) {
    --_r-start: var(--_inner);
  }

  .m3-button-group--connected > :not(:last-child) {
    --_r-end: var(--_inner);
  }

  .m3-button-group--connected > :active {
    --_inner: var(--_inner-pressed);
  }

  .m3-button-group--connected > .is-selected {
    --_r-start: var(--_full);
    --_r-end: var(--_full);
  }
}
</style>
