<script setup lang="ts">
/**
 * Loading indicator: a 38 px shape in a 48 px box that turns and morphs
 * through seven Material shapes, for waits too short for a progress bar.
 * `contained` puts it on a primary-container disc. Under reduced motion it
 * holds still; the progressbar role and `label` still say something loads.
 */
import { ref } from "vue";
import { useOnScreen } from "@/ui/motion/onScreen";
import "@/styles/shapes.css";
import "@/ui/motion/indicators.css";
import "@/ui/motion/indicators.generated.css";

const props = withDefaults(defineProps<{ label: string; contained?: boolean }>(), { contained: false });
const root = ref<HTMLElement | null>(null);
const onScreen = useOnScreen(root);
</script>

<template>
  <div ref="root" role="progressbar" :aria-label="props.label" :class="['m3-loading', { 'm3-loading--contained': props.contained }]" :data-offscreen="onScreen ? undefined : ''">
    <span class="m3-loading__turn motion-loading">
      <span class="m3-loading__shape motion-loading-morph"></span>
    </span>
  </div>
</template>

<style>
@layer primitives {
  .m3-loading {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    inline-size: var(--loading-container);
    block-size: var(--loading-container);
    border-radius: var(--r-full);
    color: var(--c-primary);
  }

  .m3-loading--contained {
    background-color: var(--c-primary-container);
    color: var(--c-on-primary-container);
  }

  .m3-loading__turn {
    display: flex;
  }

  .m3-loading__shape {
    inline-size: var(--loading-shape);
    block-size: var(--loading-shape);
    background-color: currentColor;
    clip-path: var(--polygon-soft-burst);
  }
}
</style>
