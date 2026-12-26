<script setup lang="ts" generic="T extends string">
/**
 * A colour choice: a row of swatches with radio semantics. The selected
 * swatch morphs from a circle to a rounded square, gains a ring and shows a
 * check, so the choice never rests on colour alone. `color` is any CSS
 * colour, set on the swatch alone; each swatch is named by its label.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check } from "@/ui/icons/symbols";
import { onRadioGroupKey, tabStopValue } from "./radioGroup";
import type { SwatchOption } from "./types";
import "./m3.css";


const props = defineProps<{ options: readonly SwatchOption<T>[]; label: string }>();
const model = defineModel<T>({ required: true });

function choose(option: SwatchOption<T>): void {
  if (!option.disabled) model.value = option.value;
}
</script>

<template>
  <div class="m3-swatches" role="radiogroup" :aria-label="props.label" @keydown="onRadioGroupKey">
    <button
      v-for="option in props.options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="option.value === model"
      :aria-disabled="option.disabled || undefined"
      :aria-label="option.label"
      :tabindex="option.value === tabStopValue(props.options, model) ? 0 : -1"
      :class="['m3-swatch', 'm3-interactive', 'motion-state', { 'is-selected': option.value === model }]"
      :style="{ '--_swatch': option.color }"
      @click="choose(option)"
    >
      <span class="m3-swatch__ring m3-ring motion-state" aria-hidden="true"></span>
      <MaterialSymbol v-if="option.value === model" class="m3-icon" :icon="check" />
    </button>
    <slot />
  </div>
</template>

<style>
@layer primitives {
  .m3-swatches {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-12);
  }

  .m3-swatch {
    display: grid;
    place-items: center;
    inline-size: var(--swatch-size);
    block-size: var(--swatch-size);
    padding: 0;
    border: 0;
    border-radius: calc(var(--swatch-size) / 2);
    background-color: var(--_swatch);
    color: var(--c-surface-container-lowest);
    --_icon: var(--swatch-icon);
  }

  /* The colour is the choice itself: forced colours must not paint over it. */
  @media (forced-colors: active) {
    .m3-swatch {
      border: 1px solid CanvasText;
      forced-color-adjust: none;
    }
  }

  .m3-swatch.is-selected {
    border-radius: var(--r-large);
  }

  /* The ring outside a selected swatch; the focus ring uses the same box. */
  .m3-swatch__ring {
    position: absolute;
    inset: calc(-1 * var(--swatch-ring-gap));
    border-radius: inherit;
    pointer-events: none;
  }

  .m3-swatch.is-selected .m3-swatch__ring {
    border-radius: var(--r-large-increased);
    box-shadow: 0 0 0 var(--swatch-ring) var(--c-on-surface);
  }

  .m3-swatch[aria-disabled="true"] {
    opacity: var(--state-disabled);
  }
}
</style>
