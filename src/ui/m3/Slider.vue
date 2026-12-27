<script setup lang="ts">
/**
 * Slider, drawn the Expressive way: an active track, a 4 px handle with a gap
 * on each side, and the inactive track. A native range input lies over it
 * (invisible), so pointer, touch, keyboard and screen readers behave as the
 * browser makes them. With `stops` the value is one of those numbers, shown
 * as dots on the inactive track and placed evenly whatever their spacing;
 * otherwise it runs from `min` to `max` by `step`. `valueText` is what a
 * screen reader says for a value (aria-valuetext).
 */
import { computed } from "vue";
import "./m3.css";

const props = withDefaults(
  defineProps<{
    label: string;
    stops?: readonly number[] | undefined;
    min?: number;
    max?: number;
    step?: number;
    valueText?: ((value: number) => string) | undefined;
    disabled?: boolean;
    /** The settings' bar: 50 high, its white end carries the value. */
    big?: boolean;
  }>(),
  { stops: undefined, min: 0, max: 100, step: 1, valueText: undefined, disabled: false, big: false },
);
const model = defineModel<number>({ required: true });

const stepped = computed(() => props.stops !== undefined && props.stops.length > 1);
// In stops mode the input moves over the stop indexes.
const range = computed(() => (stepped.value ? { min: 0, max: (props.stops?.length ?? 1) - 1, step: 1 } : { min: props.min, max: props.max, step: props.step }));
const position = computed(() => {
  if (!stepped.value) return model.value;
  const index = props.stops?.indexOf(model.value) ?? -1;
  return index < 0 ? 0 : index;
});
const fraction = computed(() => (range.value.max === range.value.min ? 0 : (position.value - range.value.min) / (range.value.max - range.value.min)));
const dots = computed(() => (stepped.value ? (props.stops ?? []).map((_, i, all) => i / (all.length - 1)).filter((f) => f > fraction.value) : []));

function onInput(event: Event): void {
  if (!(event.target instanceof HTMLInputElement)) return;
  const n = Number(event.target.value);
  model.value = stepped.value ? (props.stops?.[n] ?? model.value) : n;
}
</script>

<template>
  <div :class="['m3-slider', { 'is-disabled': props.disabled, 'is-big': props.big }]" :style="{ '--_p': String(fraction) }">
    <input
      class="m3-slider__input"
      type="range"
      :aria-label="props.label"
      :aria-valuetext="props.valueText?.(model)"
      :min="range.min"
      :max="range.max"
      :step="range.step"
      :value="position"
      :disabled="props.disabled"
      @input="onInput"
    />
    <span class="m3-slider__active" aria-hidden="true"></span>
    <span class="m3-slider__handle m3-ring" aria-hidden="true">{{ props.big ? (props.valueText?.(model) ?? model) : "" }}</span>
    <span class="m3-slider__rest" aria-hidden="true"></span>
    <span v-for="f in dots" :key="f" class="m3-slider__stop" :style="{ '--_at': String(f) }" aria-hidden="true"></span>
  </div>
</template>

<style>
@layer primitives {
  /* --_x: where the handle's centre sits for a fraction, the handle and its gaps kept inside the box. */
  .m3-slider {
    --_room: calc(var(--slider-handle) + 2 * var(--slider-handle-gap));
    position: relative;
    display: flex;
    align-items: center;
    block-size: var(--slider-height);
    min-inline-size: var(--target-min);
  }

  .m3-slider__active,
  .m3-slider__rest {
    block-size: var(--slider-track);
    background-color: var(--c-primary);
  }

  .m3-slider__active {
    inline-size: calc(var(--_p) * (100% - var(--_room)));
    border-radius: var(--r-full) var(--r-extra-small) var(--r-extra-small) var(--r-full);
  }

  .m3-slider__handle {
    flex: none;
    inline-size: var(--slider-handle);
    block-size: var(--slider-handle-height);
    margin-inline: var(--slider-handle-gap);
    border-radius: var(--r-full);
    background-color: var(--c-primary);
  }

  .m3-slider__rest {
    flex: 1 1 0;
    border-radius: var(--r-extra-small) var(--r-full) var(--r-full) var(--r-extra-small);
    background-color: var(--c-secondary-container);
  }

  .m3-slider__stop {
    position: absolute;
    inset-block-start: calc(50% - var(--slider-stop) / 2);
    inset-inline-start: calc(var(--_at) * (100% - var(--_room)) + var(--_room) / 2 - var(--slider-stop) / 2);
    inline-size: var(--slider-stop);
    block-size: var(--slider-stop);
    border-radius: var(--r-full);
    background-color: var(--c-on-secondary-container);
  }

  .m3-slider__input {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
    z-index: 1;
  }

  .m3-slider__input:focus-visible ~ .m3-slider__handle {
    outline: var(--focus-width) solid var(--c-secondary);
    outline-offset: var(--focus-offset);
  }

  .m3-slider.is-big {
    --_room: calc(76 * var(--u));

    block-size: calc(50 * var(--u));
    overflow: hidden;
    border-radius: calc(18 * var(--u));
    background-color: var(--_strong);
  }

  .m3-slider.is-big .m3-slider__active {
    align-self: stretch;
    block-size: auto;
    margin-inline-end: calc(-20 * var(--u));
    inline-size: calc(var(--_p) * (100% - var(--_room)) + 20 * var(--u));
    border-radius: 0;
    background-color: color-mix(in srgb, var(--_ink) 34%, var(--_strong));
  }

  .m3-slider.is-big .m3-slider__handle {
    z-index: 1;
    display: grid;
    place-items: center;
    inline-size: var(--_room);
    block-size: 100%;
    margin: 0;
    border-radius: calc(18 * var(--u));
    background-color: var(--sheet-ink);
    color: var(--_f, var(--sheet-on-ink));
    font: 700 calc(16 * var(--t)) / 1 var(--font);
    white-space: nowrap;
  }

  .m3-slider.is-big .m3-slider__rest {
    background: none;
  }

  .m3-slider.is-big .m3-slider__stop {
    background-color: var(--_ink);
  }

  :where(.m3-slider.is-big) .m3-slider__input:focus-visible ~ .m3-slider__handle {
    outline-color: var(--_f);
    outline-offset: -5px;
  }

  .m3-slider.is-disabled {
    opacity: var(--state-disabled);
  }

  .m3-slider.is-disabled .m3-slider__input {
    cursor: default;
  }
}
</style>
