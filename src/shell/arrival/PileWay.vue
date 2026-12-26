<script setup lang="ts">
/** Another way out of a page: a sheet that waits below it, or at its right on a computer. The whole sheet is the button. */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { SymbolPaths } from "@/ui/icons/symbols";
import { pressWay } from "./pile";

const props = defineProps<{ ground: "ink" | "slate" | "gold" | "olive"; icon?: SymbolPaths }>();
const press = (event: MouseEvent): void => {
  if (event.currentTarget instanceof HTMLElement) pressWay(event.currentTarget);
};
</script>

<template>
  <button type="button" class="pile__way" :data-sheet="props.ground" @click.capture="press">
    <MaterialSymbol v-if="props.icon" class="m3-icon" :icon="props.icon" />
    <span class="pile__way-text"><slot /></span>
  </button>
</template>
