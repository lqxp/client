<script setup lang="ts">
/**
 * Navigation rail, 96 px wide collapsed; expanded (220-360 px) it puts each
 * label beside its icon. The `top` slot holds a menu button or a FAB; items
 * marked `end` sit at the bottom. It lies on the window's background.
 */
import { computed } from "vue";
import NavItemButton from "./NavItemButton.vue";
import type { NavItem } from "./types";

const props = withDefaults(defineProps<{ items: readonly NavItem[]; label: string; expanded?: boolean }>(), { expanded: false });
const active = defineModel<string>({ required: true });
const groups = computed(() => [props.items.filter((i) => !i.end), props.items.filter((i) => i.end)]);
</script>

<template>
  <nav :class="['m3-nav-rail', 'motion-rail', { 'is-expanded': props.expanded }]" :aria-label="props.label">
    <div v-if="$slots.top" class="m3-nav-rail__top"><slot name="top" /></div>
    <template v-for="(group, g) in groups" :key="g">
      <span v-if="g === 1 && group.length" class="m3-nav-rail__space" aria-hidden="true"></span>
      <NavItemButton
        v-for="item in group"
        :key="item.id"
        class="m3-nav-rail__item"
        :item="item"
        :active="item.id === active"
        :layout="props.expanded ? 'horizontal' : 'vertical'"
        @select="active = $event"
      />
    </template>
  </nav>
</template>

<style>
@layer primitives {
  .m3-nav-rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--nav-rail-gap);
    box-sizing: border-box;
    inline-size: var(--nav-rail-width);
    padding-block: var(--nav-rail-top) var(--s-16);
    color: var(--c-on-surface-variant);
  }

  .m3-nav-rail__space {
    flex: 1 1 auto;
  }

  /* Without calc-size() (no animation then), the content's own width. */
  .m3-nav-rail.is-expanded {
    align-items: stretch;
    inline-size: auto;
    inline-size: calc-size(max-content, clamp(var(--nav-rail-expanded-min), size, var(--nav-rail-expanded-max)));
    padding-inline: var(--nav-rail-gap) var(--s-24);
  }

  /* Positioned: a menu of its last button opens below it. */
  .m3-nav-rail__top {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-4);
    margin-block-end: var(--s-24);
  }

  .m3-nav-rail.is-expanded .m3-nav-rail__top {
    align-items: flex-start;
  }

  .m3-nav-rail__item {
    min-block-size: var(--nav-rail-item);
  }

  .m3-nav-rail.is-expanded .m3-nav-rail__item {
    align-items: stretch;
    min-block-size: var(--nav-rail-expanded-indicator);
  }

  .m3-nav-rail.is-expanded .m3-nav-item__indicator {
    justify-content: flex-start;
    block-size: var(--nav-rail-expanded-indicator);
  }
}
</style>
