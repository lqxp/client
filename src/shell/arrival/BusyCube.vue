<script setup lang="ts">
/** Something loads: the cube alone, its layers turning. `label` is for screen readers. */
import CubeSpot from "@/ui/CubeSpot.vue";

const props = withDefaults(defineProps<{ label?: string }>(), { label: "" });
</script>

<template>
  <div class="arrival-busy" role="status">
    <CubeSpot kind="busy" class="arrival-busy__cube" />
    <span class="m3-visually-hidden">{{ props.label }}</span>
  </div>
</template>

<style>
@layer components {
  .arrival-busy {
    display: grid;
    flex: 1 1 auto;
    min-block-size: 100%;
    place-content: center;
    background-color: var(--c-surface);
  }

  .arrival-busy__cube {
    inline-size: min(var(--arrival-start), 80vw);
    aspect-ratio: 1;
  }

  @media (min-width: 840px) {
    .arrival-busy__cube {
      inline-size: min(var(--arrival-start-wide), 70vh);
    }
  }
}
</style>
