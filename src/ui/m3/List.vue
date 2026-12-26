<script setup lang="ts">
/**
 * A list of ListItem. Segmented: items 2 px apart on surface containers, with
 * round outer corners and small inner ones (the expressive list), on the
 * grouped-list background; `inPane` takes the one for lists inside a pane.
 */
const props = withDefaults(defineProps<{ segmented?: boolean; inPane?: boolean; label?: string | undefined }>(), { segmented: false, inPane: false, label: undefined });
</script>

<template>
  <ul :class="['m3-list', { 'm3-list--segmented': props.segmented, 'm3-list--in-pane': props.inPane }]" :aria-label="props.label">
    <slot />
  </ul>
</template>

<style>
@layer primitives {
  .m3-list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .m3-list--segmented {
    gap: var(--list-segmented-gap);
  }
}
</style>
