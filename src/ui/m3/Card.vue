<script setup lang="ts">
/**
 * Card: elevated, filled or outlined, 12 px corners. A clickable card is a
 * button, so its content must hold no other control.
 */
import "./m3.css";

const props = withDefaults(defineProps<{ variant?: "elevated" | "filled" | "outlined"; clickable?: boolean; disabled?: boolean }>(), {
  variant: "filled",
  clickable: false,
  disabled: false,
});
</script>

<template>
  <button v-if="props.clickable" type="button" :disabled="props.disabled" :class="['m3-card', 'm3-card--clickable', 'm3-interactive', 'm3-ring', 'motion-state', `m3-card--${props.variant}`]">
    <span class="m3-state motion-state" aria-hidden="true"></span>
    <slot />
  </button>
  <div v-else :class="['m3-card', `m3-card--${props.variant}`]">
    <slot />
  </div>
</template>

<style>
@layer primitives {
  .m3-card {
    position: relative;
    display: block;
    box-sizing: border-box;
    padding: var(--card-pad);
    border: var(--card-outline) solid transparent;
    border-radius: var(--r-medium);
    color: var(--c-on-surface);
    font-family: var(--font);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
    text-align: start;
  }

  .m3-card--elevated {
    background-color: var(--c-surface-container-low);
    box-shadow: var(--e-1);
  }

  .m3-card--filled {
    background-color: var(--c-surface-container-highest);
  }

  .m3-card--outlined {
    border-color: var(--c-outline-variant);
    background-color: var(--c-surface);
  }

  .m3-card--clickable {
    inline-size: 100%;
  }

  .m3-card--clickable.m3-card--elevated:hover {
    box-shadow: var(--e-2);
  }

  .m3-card--clickable:disabled {
    opacity: var(--state-disabled);
  }
}
</style>
