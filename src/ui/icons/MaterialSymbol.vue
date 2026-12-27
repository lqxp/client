<script setup lang="ts">
/**
 * One of QxChat's signs (icons/). Pass the paths themselves
 * (`import { send } from "@/ui/icons/symbols"`) so a build keeps only the
 * symbols in use. Decorative unless `label` is given. 24 px unless the
 * parent sets `--_icon` through `.m3-icon`; at 18 px and less it also sets
 * `small`, the heavier cut some signs have.
 */
import { computed } from "vue";
import type { SymbolPaths } from "./symbols";

const props = defineProps<{ icon: SymbolPaths; filled?: boolean; small?: boolean; label?: string }>();
const paths = computed(() => (props.small && props.icon.small) || props.icon);
</script>

<template>
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" :class="{ 'is-mirrored': props.icon.mirrored }" data-symbol
    :role="props.label ? 'img' : undefined" :aria-label="props.label" :aria-hidden="props.label ? undefined : 'true'" focusable="false">
    <path :d="(props.filled && paths.filled) || paths.outlined" />
  </svg>
</template>

<style scoped>
  @layer primitives {
    [dir="rtl"] .is-mirrored {
      scale: -1 1;
    }
  }
</style>
