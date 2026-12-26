<script setup lang="ts">
/** The mark of a status: a shape and a colour, so neither carries it alone. */
import type { StatusKind } from "@/qxp2/protocol";

defineProps<{ kind: StatusKind | "none" }>();
</script>

<template>
  <svg class="status-glyph" :class="`is-${kind}`" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
    <circle v-if="kind === 'online'" cx="6" cy="6" r="5.4" />
    <template v-else-if="kind === 'idle'">
      <path d="M6 .8a5.2 5.2 0 0 0 0 10.4z" />
      <circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" stroke-width="1.7" />
    </template>
    <path v-else-if="kind === 'doNotDisturb'" d="M2.4 2.4l7.2 7.2M9.6 2.4L2.4 9.6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" />
    <circle v-else-if="kind === 'invisible'" cx="6" cy="6" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2" />
    <path v-else d="M2 6h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
  </svg>
</template>

<style>
@layer components {
  .status-glyph {
    inline-size: var(--s-12);
    block-size: var(--s-12);
    color: var(--c-outline);
  }

  .status-glyph.is-online {
    color: var(--c-success);
  }

  .status-glyph.is-idle {
    color: var(--c-primary);
  }

  .status-glyph.is-doNotDisturb {
    color: var(--c-error);
  }
}
</style>
