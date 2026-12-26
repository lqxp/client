<script setup lang="ts">
/**
 * A QR code as one inline SVG (no image URL, no HTML string), near
 * black on a light tint of the page's or friend's colour (`colour`), the same
 * in both themes; black on white in high contrast. Its quiet zone is part of
 * it, so no surface around it has to give one.
 */
import { computed } from "vue";
import { codeColours } from "@/design/chatColour";
import { BUBBLES, qrDraw, qrMatrix } from "@/ui/qr";

const props = withDefaults(defineProps<{ value: string; label: string; size?: number; colour?: string | undefined }>(), { size: 220, colour: "#00695c" });

const drawn = computed(() => qrDraw(qrMatrix(props.value)));
const colours = computed(() => codeColours(props.colour));
/** The bubbles' box, 23.36 wide around 8, 8, laid over the disc. */
const mark = computed(() => {
  const { c, r } = drawn.value.disc;
  const scale = (2 * r) / 23.36;
  return `translate(${c} ${c}) scale(${scale}) translate(-8 -8)`;
});
</script>

<template>
  <svg class="qr-code" role="img" :aria-label="label" :width="size" :height="size" :viewBox="`0 0 ${drawn.size} ${drawn.size}`" :style="{ '--code-ground': colours.ground, '--code-ink': colours.ink }" data-qr data-illustration>
    <rect class="qr-code__ground" x="0" y="0" :width="drawn.size" :height="drawn.size" />
    <path class="qr-code__ink" :d="drawn.d" />
    <template v-for="[x, y] in drawn.eyes" :key="`${x} ${y}`">
      <rect class="qr-code__ink" :x="x" :y="y" width="7" height="7" rx="2.3" />
      <rect class="qr-code__ground" :x="x + 1" :y="y + 1" width="5" height="5" rx="1.35" />
      <rect class="qr-code__ink" :x="x + 2" :y="y + 2" width="3" height="3" rx="1.05" />
    </template>
    <g :transform="mark">
      <circle class="qr-code__ink" cx="8" cy="8" r="11.68" />
      <g class="qr-code__ground" transform="translate(16 0) scale(-1 1) translate(0 1)">
        <path v-for="d in BUBBLES" :key="d" :d="d" />
      </g>
    </g>
  </svg>
</template>

<style>
@layer components {
  .qr-code {
    display: block;
    max-inline-size: 100%;
    block-size: auto;
    margin-inline: auto;
    overflow: hidden;
    border-radius: calc(20 * var(--u));
    forced-color-adjust: none;
  }

  .qr-code__ground {
    fill: var(--code-ground);
  }

  .qr-code__ink {
    fill: var(--code-ink);
  }

  :root[data-contrast="high"] .qr-code__ground {
    fill: var(--qr-light);
  }

  :root[data-contrast="high"] .qr-code__ink {
    fill: var(--qr-dark);
  }

  @media (forced-colors: active) {
    .qr-code .qr-code__ground {
      fill: var(--qr-light);
    }

    .qr-code .qr-code__ink {
      fill: var(--qr-dark);
    }
  }
}
</style>
