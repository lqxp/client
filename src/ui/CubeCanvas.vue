<script setup lang="ts">
/** The one canvas the cube is drawn on, over the whole window. It takes no input. */
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { cube } from "./cubeStage";

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let unmount: (() => void) | undefined;
onMounted(() => {
  if (canvas.value) unmount = cube.mount(canvas.value);
});
onBeforeUnmount(() => unmount?.());
</script>

<template>
  <canvas ref="canvas" class="cube-canvas" aria-hidden="true"></canvas>
</template>

<style>
@layer primitives {
  .cube-canvas {
    position: fixed;
    inset: 0;
    z-index: 1;
    inline-size: 100%;
    block-size: 100%;
    pointer-events: none;
  }
}
</style>
