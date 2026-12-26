<script setup lang="ts">
/**
 * Floating toolbar: a 64 px pill of controls on surfaceContainerHigh, raised
 * one level (the call controls). It is a named toolbar; its slot holds
 * buttons and icon buttons, which keep their own tab stops.
 */
const props = defineProps<{ label: string }>();
</script>

<template>
  <div class="m3-toolbar" role="toolbar" :aria-label="props.label">
    <slot />
  </div>
</template>

<style>
@layer primitives {
  .m3-toolbar {
    display: inline-flex;
    align-items: center;
    gap: var(--toolbar-gap);
    box-sizing: border-box;
    block-size: var(--toolbar-height);
    padding-inline: var(--toolbar-pad);
    border-radius: var(--r-full);
    background-color: var(--c-surface-container-high);
    box-shadow: var(--e-1);
    color: var(--c-on-surface-variant);
  }
}
</style>
