<script setup lang="ts">
/**
 * Tooltip of its trigger, shown on hover (after a short delay) and at once
 * on keyboard focus, in the page's one shared tooltip (tooltip.ts: top
 * layer, kept inside the window). It stays while the pointer is over it;
 * Escape, scrolling and losing the focus hide it (WCAG 1.4.13). The trigger
 * comes from the default slot and binds the `describedby` slot prop to
 * aria-describedby.
 */
import { computed, onBeforeUnmount, ref } from "vue";
import { tokenSource } from "@/design/tokens";
import { hideTooltip, leaveTooltip, showTooltip, tooltipOwner, TOOLTIP_ID } from "./tooltip";

const props = withDefaults(defineProps<{ text: string; subhead?: string }>(), { subhead: "" });
const anchor = ref<HTMLElement | null>(null);
const describedby = computed(() => (anchor.value !== null && tooltipOwner.value === anchor.value ? TOOLTIP_ID : undefined));
let timer: ReturnType<typeof setTimeout> | undefined;
const HOVER_DELAY_MS = tokenSource.motion.duration.medium4;

function show(delay: number): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (anchor.value) showTooltip(anchor.value, props.text, props.subhead);
  }, delay);
}

function hide(): void {
  clearTimeout(timer);
  if (anchor.value) hideTooltip(anchor.value);
}

function leave(): void {
  clearTimeout(timer);
  if (anchor.value) leaveTooltip(anchor.value);
}

onBeforeUnmount(hide);
</script>

<template>
  <span ref="anchor" data-tooltip @pointerenter="show(HOVER_DELAY_MS)" @pointerleave="leave" @focusin="show(0)" @focusout="hide">
    <slot :describedby="describedby" />
  </span>
</template>

<style>
@layer primitives {
  /* The shared popover (tooltip.ts): fixed in the top layer, placed by script. */
  .m3-tooltip {
    position: fixed;
    inset: auto;
    box-sizing: border-box;
    inline-size: max-content;
    max-inline-size: var(--tooltip-max);
    min-block-size: var(--tooltip-height);
    padding: var(--s-4) var(--tooltip-pad);
    border: 0;
    border-radius: var(--r-extra-small);
    background-color: var(--c-inverse-surface);
    color: var(--c-inverse-on-surface);
    font-family: var(--font);
    font-size: var(--t-body-small-size);
    line-height: var(--t-body-small-line-height);
  }

  /* No display here: the popover's own display: none must hide it when closed. */
  .m3-tooltip--rich {
    padding: var(--tooltip-rich-pad) var(--card-pad);
    border-radius: var(--r-medium);
    background-color: var(--c-surface-container);
    box-shadow: var(--e-2);
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
  }

  .m3-tooltip__subhead {
    display: block;
    margin-block-end: var(--s-4);
    color: var(--c-on-surface);
    font-size: var(--t-title-small-size);
    font-weight: var(--t-title-small-weight);
    line-height: var(--t-title-small-line-height);
  }
}
</style>
