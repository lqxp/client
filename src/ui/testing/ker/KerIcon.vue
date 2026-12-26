<script setup lang="ts">
/**
 * A Kêr's own icon, as its admins would upload it: made-up flat shapes on
 * one tone (no brand, no gradient). Decorative: the Kêr's name sits next to
 * it or names the button around it. The parent sets the size and the shape.
 */
import type { KerArt } from "./kerFixtures";

const props = defineProps<{ art: KerArt }>();
const GROUND: Readonly<Record<KerArt, string>> = {
  menhir: "#2e6b4f",
  waves: "#1d4e73",
  pipes: "#9c4128",
  words: "#8a6417",
  pad: "#37474f",
  dawn: "#00695c",
};
</script>

<template>
  <svg class="ker-icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false" data-illustration>
    <rect width="48" height="48" :fill="GROUND[props.art]" />
    <g v-if="props.art === 'menhir'" fill="#f1eee4">
      <path d="M18 40 L20 14 Q22 9 26 11 L30 16 L31 40 Z" />
      <circle cx="35" cy="12" r="4" />
      <rect x="10" y="38" width="28" height="3" rx="1.5" />
    </g>
    <g v-else-if="props.art === 'waves'" fill="none" stroke="#e8f1f8" stroke-width="3.5" stroke-linecap="round">
      <path d="M9 19 q5 -6 10 0 t10 0 t10 0" />
      <path d="M9 28 q5 -6 10 0 t10 0 t10 0" />
      <path d="M9 37 q5 -6 10 0 t10 0 t10 0" />
    </g>
    <g v-else-if="props.art === 'pipes'" fill="#f6e9df">
      <rect x="13" y="10" width="4" height="26" rx="2" />
      <rect x="22" y="14" width="4" height="22" rx="2" />
      <rect x="31" y="18" width="4" height="18" rx="2" />
      <rect x="10" y="34" width="28" height="5" rx="2.5" />
    </g>
    <g v-else-if="props.art === 'words'" fill="#fbf1dc">
      <rect x="9" y="12" width="22" height="16" rx="4" />
      <rect x="19" y="22" width="20" height="14" rx="4" fill="#8a6417" stroke="#fbf1dc" stroke-width="3" />
    </g>
    <g v-else-if="props.art === 'pad'" fill="#e3e8eb">
      <path d="M20 10 h8 v10 h10 v8 h-10 v10 h-8 v-10 h-10 v-8 h10 z" />
    </g>
    <g v-else fill="#e0f2ef">
      <path d="M12 32 a12 12 0 0 1 24 0 z" />
      <rect x="8" y="35" width="32" height="3" rx="1.5" />
    </g>
  </svg>
</template>

<style>
@layer components {
  .ker-icon {
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
}
</style>
