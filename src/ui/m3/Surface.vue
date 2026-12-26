<script setup lang="ts">
/** A container: surface level, corner and elevation as props. */
import type { ShapeName } from "@/design/tokens";

export type SurfaceLevel = "surface" | "lowest" | "low" | "container" | "high" | "highest";

const props = withDefaults(
  defineProps<{ level?: SurfaceLevel; shape?: ShapeName | "full"; elevation?: 0 | 1 | 2 | 3 | 4 | 5; tag?: "div" | "section" | "article" | "aside" }>(),
  { level: "container", shape: "medium", elevation: 0, tag: "div" },
);
</script>

<template>
  <component :is="props.tag" :class="['m3-surface', `m3-surface--${props.level}`, `m3-surface--r-${props.shape}`, `m3-surface--elevation-${props.elevation}`]">
    <slot />
  </component>
</template>

<style>
@layer primitives {
  .m3-surface {
    color: var(--c-on-surface);
  }

  .m3-surface--surface { background-color: var(--c-surface); }
  .m3-surface--lowest { background-color: var(--c-surface-container-lowest); }
  .m3-surface--low { background-color: var(--c-surface-container-low); }
  .m3-surface--container { background-color: var(--c-surface-container); }
  .m3-surface--high { background-color: var(--c-surface-container-high); }
  .m3-surface--highest { background-color: var(--c-surface-container-highest); }

  .m3-surface--r-none { border-radius: var(--r-none); }
  .m3-surface--r-extra-small { border-radius: var(--r-extra-small); }
  .m3-surface--r-small { border-radius: var(--r-small); }
  .m3-surface--r-medium { border-radius: var(--r-medium); }
  .m3-surface--r-large { border-radius: var(--r-large); }
  .m3-surface--r-large-increased { border-radius: var(--r-large-increased); }
  .m3-surface--r-extra-large { border-radius: var(--r-extra-large); }
  .m3-surface--r-extra-large-increased { border-radius: var(--r-extra-large-increased); }
  .m3-surface--r-extra-extra-large { border-radius: var(--r-extra-extra-large); }
  .m3-surface--r-full { border-radius: var(--r-full); }

  .m3-surface--elevation-1 { box-shadow: var(--e-1); }
  .m3-surface--elevation-2 { box-shadow: var(--e-2); }
  .m3-surface--elevation-3 { box-shadow: var(--e-3); }
  .m3-surface--elevation-4 { box-shadow: var(--e-4); }
  .m3-surface--elevation-5 { box-shadow: var(--e-5); }
}
</style>
