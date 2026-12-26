<script setup lang="ts">
/** A line of a settings page that opens something: icon, words, the value it has. */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { chevronRight, type SymbolPaths } from "@/ui/icons/symbols";

defineProps<{ icon?: SymbolPaths; label: string; value?: string }>();
</script>

<template>
  <button type="button" class="huge-row m3-interactive">
    <MaterialSymbol v-if="icon" class="m3-icon" :icon="icon" />
    <span class="huge-row__label">{{ label }}</span>
    <span v-if="value" class="huge-row__value">{{ value }}</span>
    <MaterialSymbol class="m3-icon huge-row__more" :icon="chevronRight" />
  </button>
</template>
