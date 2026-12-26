<script setup lang="ts">
/**
 * Badge: a dot, or a count capped at 999+. Decorative: the control it sits
 * on carries the count in its accessible name.
 */
import { computed } from "vue";
import { numberFormat } from "@/utils/intl";

const props = defineProps<{ count?: number | undefined }>();
const MAX_SHOWN = 999;
const text = computed(() => (props.count === undefined ? "" : props.count > MAX_SHOWN ? `${MAX_SHOWN}+` : numberFormat().format(props.count)));
</script>

<template>
  <span :class="['m3-badge', { 'm3-badge--large': props.count !== undefined }]" aria-hidden="true">{{ text }}</span>
</template>

<style>
@layer primitives {
  .m3-badge {
    display: inline-block;
    box-sizing: border-box;
    min-inline-size: var(--badge-small);
    block-size: var(--badge-small);
    border-radius: var(--r-full);
    background-color: var(--c-error);
    color: var(--c-on-error);
  }

  .m3-badge--large {
    min-inline-size: var(--badge-large);
    block-size: var(--badge-large);
    padding-inline: var(--badge-pad);
    font-family: var(--font);
    font-size: var(--t-label-small-size);
    font-weight: var(--t-label-small-weight);
    line-height: var(--badge-large);
    text-align: center;
  }
}
</style>
