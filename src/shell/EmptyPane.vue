<script setup lang="ts">
/**
 * A pane with nothing to show yet: a shape with the destination's icon, what
 * goes here, and one action to get started (a second, tonal one in the slot).
 */
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { SymbolPaths } from "@/ui/icons/symbols";

const props = defineProps<{ icon: SymbolPaths; title?: string | undefined; body?: string | undefined; action?: string | undefined; actionIcon?: SymbolPaths | undefined }>();
const emit = defineEmits<{ action: [] }>();
</script>

<template>
  <div class="empty-pane">
    <span class="empty-pane__shape"><MaterialSymbol class="m3-icon" :icon="props.icon" /></span>
    <p v-if="props.title" class="empty-pane__title">{{ props.title }}</p>
    <p v-if="props.body" class="empty-pane__body">{{ props.body }}</p>
    <Button v-if="props.action" variant="filled" :icon="props.actionIcon" @click="emit('action')">{{ props.action }}</Button>
    <slot />
  </div>
</template>

<style>
@layer components {
  .empty-pane {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-16);
    max-inline-size: var(--gate-narrow);
    margin: auto;
    padding: var(--s-24);
    color: var(--c-on-surface-variant);
    text-align: center;
  }

  .empty-pane p {
    margin: 0;
  }

  .empty-pane__title {
    color: var(--c-on-surface);
    font: var(--t-title-medium);
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .empty-pane__body {
    font: var(--t-body-medium);
  }

  .empty-pane__shape {
    display: grid;
    place-items: center;
    inline-size: var(--fab-size-l);
    block-size: var(--fab-size-l);
    margin-block-end: var(--s-8);
    clip-path: var(--polygon-cookie-9);
    background-color: var(--c-primary-container);
    color: var(--c-on-primary-container);
    --_icon: var(--fab-icon-l);
  }
}
</style>
