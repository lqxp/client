<script setup lang="ts">
/**
 * The place of the cube on a page, and why it is there (cubeStage.ts). At
 * rest the page draws the logo itself; otherwise the one canvas of
 * CubeCanvas.vue draws the cube over this empty box.
 */
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";
import { cube, type SpotKind } from "./cubeStage";

const props = defineProps<{ kind: SpotKind }>();
const spot = useTemplateRef<HTMLElement>("spot");

onMounted(() => {
  if (spot.value) cube.enter(spot.value, props.kind);
});
watch(
  () => props.kind,
  (kind) => {
    if (spot.value) cube.enter(spot.value, kind);
  },
  { flush: "post" }
);
onBeforeUnmount(() => {
  if (spot.value) cube.leave(spot.value);
});
</script>

<template>
  <span ref="spot" class="cube-spot" :data-cube="props.kind" aria-hidden="true">
    <!-- There from the start, hidden: the logo is loaded with its page, not when the cube lands. -->
    <img v-if="props.kind === 'rest'" v-show="cube.state.resting" class="cube-spot__logo" src="/favicon.svg" alt="" />
  </span>
</template>

<style>
@layer primitives {
  .cube-spot {
    display: block;
    flex: none;
    pointer-events: none;
  }

  .cube-spot__logo {
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
}
</style>
