<script setup lang="ts" generic="T extends string">
/**
 * Primary tabs: a tablist whose arrows, Home and End move and choose, one
 * tab stop, an indicator under the chosen tab. It scrolls sideways on a
 * phone rather than wrapping. `tone` marks one tab in error colour while
 * it is chosen (a danger zone).
 */
import { nextTick, useId } from "vue";

const props = defineProps<{ tabs: readonly { id: T; label: string }[]; label: string; danger?: T | undefined }>();
const tab = defineModel<T>({ required: true });
const id = useId();
defineSlots<{ default(props: { panelId: string; tabId: string }): unknown }>();

async function onKey(event: KeyboardEvent): Promise<void> {
  const i = props.tabs.findIndex((x) => x.id === tab.value);
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: props.tabs.length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  const next = props.tabs[(to + props.tabs.length) % props.tabs.length];
  if (!next) return;
  tab.value = next.id;
  await nextTick();
  document.getElementById(`${id}-${next.id}`)?.focus();
}
</script>

<template>
  <div class="portal-tabs" role="tablist" :aria-label="props.label" @keydown="onKey">
    <button
      v-for="x in props.tabs"
      :id="`${id}-${x.id}`"
      :key="x.id"
      type="button"
      role="tab"
      :aria-selected="x.id === tab"
      :aria-controls="`${id}-panel`"
      :tabindex="x.id === tab ? 0 : -1"
      :class="['portal-tabs__tab', 'm3-interactive', 'm3-ring', { 'is-selected': x.id === tab, 'is-danger': x.id === props.danger }]"
      :data-tab="x.id"
      @click="tab = x.id"
    >{{ x.label }}</button>
  </div>
  <div :id="`${id}-panel`" class="portal-tabs__panel" role="tabpanel" :aria-labelledby="`${id}-${tab}`" tabindex="0">
    <slot :panel-id="`${id}-panel`" :tab-id="`${id}-${tab}`" />
  </div>
</template>

<style>
@layer components {
  .portal-tabs {
    display: flex;
    gap: var(--s-4);
    overflow-x: auto;
    border-block-end: var(--card-outline) solid var(--c-outline-variant);
    scrollbar-width: none;
  }

  .portal-tabs__tab {
    flex: none;
    min-block-size: var(--target-min);
    padding-inline: var(--s-16);
    border: 0;
    border-block-end: var(--s-4) solid transparent;
    border-radius: var(--r-small) var(--r-small) var(--r-none) var(--r-none);
    background: none;
    color: var(--c-on-surface-variant);
    font: var(--t-title-small);
  }

  .portal-tabs__tab.is-selected {
    border-block-end-color: var(--c-primary);
    color: var(--c-primary);
    font-weight: var(--t-title-small-weight-emphasized);
  }

  .portal-tabs__tab.is-danger.is-selected {
    border-block-end-color: var(--c-error);
    color: var(--c-error);
  }

  .portal-tabs__panel {
    display: flex;
    flex-direction: column;
    gap: var(--s-32);
    max-inline-size: var(--gate-wide);
    padding-block-start: var(--s-24);
  }

  .portal-tabs__panel:focus-visible {
    outline: var(--focus-width) solid var(--c-secondary);
  }
}
</style>
