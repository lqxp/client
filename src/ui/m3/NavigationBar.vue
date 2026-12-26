<script setup lang="ts">
/**
 * Flexible navigation bar, 64 px high, for compact and medium windows.
 * Vertical items (label under the icon) suit a phone; the screen passes
 * `horizontal` from the medium size class up.
 */
import NavItemButton from "./NavItemButton.vue";
import type { NavItem } from "./types";

const props = withDefaults(defineProps<{ items: readonly NavItem[]; label: string; layout?: "vertical" | "horizontal" }>(), { layout: "vertical" });
const active = defineModel<string>({ required: true });
</script>

<template>
  <nav :class="['m3-nav-bar', `m3-nav-bar--${props.layout}`]" :aria-label="props.label">
    <NavItemButton v-for="item in props.items" :key="item.id" class="m3-nav-bar__item" :item="item" :active="item.id === active" :layout="props.layout" @select="active = $event" />
  </nav>
</template>

<style>
@layer primitives {
  .m3-nav-bar {
    display: flex;
    align-items: stretch;
    justify-content: space-around;
    box-sizing: border-box;
    min-block-size: var(--nav-bar-height);
    background-color: var(--c-surface-container);
    color: var(--c-on-surface-variant);
  }

  .m3-nav-bar__item {
    flex: 1 1 0;
  }

  .m3-nav-bar--horizontal {
    justify-content: center;
    gap: var(--s-4);
  }

  .m3-nav-bar--horizontal .m3-nav-bar__item {
    flex: 0 1 auto;
  }
}
</style>
