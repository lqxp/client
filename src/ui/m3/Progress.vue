<script setup lang="ts">
/**
 * Progress indicator, linear or circular, flat or wavy. A `value` between 0
 * and 1 makes it determinate (reported to screen readers in percent);
 * without one it loops. `label` names what is in progress.
 */
import { computed, ref } from "vue";
import { tokenSource } from "@/design/tokens";
import { useOnScreen } from "@/ui/motion/onScreen";
import { circle, wavePath } from "./progressGeometry";
import "@/ui/motion/indicators.css";
import "@/ui/motion/indicators.generated.css";

const props = withDefaults(defineProps<{ label: string; kind?: "linear" | "circular"; value?: number | undefined; wavy?: boolean }>(), {
  kind: "linear",
  value: undefined,
  wavy: false,
});

const progress = tokenSource.components.progress;
const determinate = computed(() => props.value !== undefined);
const clamped = computed(() => Math.min(1, Math.max(0, props.value ?? 0)));
const wave = computed(() => wavePath(determinate.value ? progress.wavelength : progress["indeterminate-wavelength"]));
const ring = computed(() => circle(props.wavy));
const root = ref<HTMLElement | null>(null);
const onScreen = useOnScreen(root);
const vars = computed(() => ({ "--m3-progress": String(clamped.value), "--m3-progress-gap": String(ring.value.gap) }));
</script>

<template>
  <div
    ref="root"
    role="progressbar"
    :aria-label="props.label"
    :data-offscreen="onScreen ? undefined : ''"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="determinate ? Math.round(clamped * 100) : undefined"
    :class="['m3-progress', `m3-progress--${props.kind}`, { 'is-wavy': props.wavy, 'is-indeterminate': !determinate }]"
    :style="vars"
  >
    <template v-if="props.kind === 'linear'">
      <span class="m3-progress__track motion-progress"></span>
      <template v-if="determinate">
        <span class="m3-progress__active motion-progress">
          <svg v-if="props.wavy" class="m3-progress__wave motion-wave" data-illustration aria-hidden="true" focusable="false"><path :d="wave" /></svg>
        </span>
      </template>
      <template v-else>
        <span v-for="line in ['first', 'second']" :key="line" :class="['m3-progress__active', 'm3-progress__line', `m3-progress__line--${line}`, `motion-linear-${line}`]">
          <svg v-if="props.wavy" class="m3-progress__wave motion-wave" data-illustration aria-hidden="true" focusable="false"><path :d="wave" /></svg>
        </span>
      </template>
    </template>
    <svg v-else class="m3-progress__ring" data-illustration :viewBox="`0 0 ${ring.size} ${ring.size}`" aria-hidden="true" focusable="false">
      <path v-if="determinate" class="m3-progress__ring-track motion-progress" :d="ring.track" pathLength="100" />
      <path :class="['m3-progress__ring-active', determinate ? 'motion-progress' : 'motion-circular']" :d="ring.path" pathLength="100" />
    </svg>
  </div>
</template>

<style>
@layer primitives {
  .m3-progress {
    position: relative;
    --m-wave-length: var(--progress-wavelength);
  }

  .m3-progress--linear {
    display: block;
    block-size: var(--progress-thickness);
  }

  .m3-progress--linear.is-wavy {
    block-size: var(--progress-wave-height);
  }

  .m3-progress--linear.is-wavy.is-indeterminate {
    --m-wave-length: var(--progress-indeterminate-wavelength);
  }

  .m3-progress__track,
  .m3-progress__active {
    position: absolute;
    inset-inline: 0;
    inset-block-start: calc(50% - var(--progress-thickness) / 2);
    block-size: var(--progress-thickness);
    border-radius: var(--r-full);
  }

  .m3-progress__track {
    background-color: var(--c-secondary-container);
    clip-path: inset(0 0 0 calc(var(--m3-progress) * 100% + var(--progress-gap)));
  }

  .m3-progress.is-indeterminate .m3-progress__track {
    clip-path: none;
  }

  .m3-progress__active {
    background-color: var(--c-primary);
    clip-path: inset(0 calc((1 - var(--m3-progress)) * 100%) 0 0 round var(--r-full));
  }

  .m3-progress.is-wavy .m3-progress__active {
    inset-block: 0;
    block-size: auto;
    overflow: hidden;
    background: none;
  }

  .m3-progress__wave {
    display: block;
    inline-size: calc(100% + var(--m-wave-length));
    block-size: 100%;
    fill: none;
    stroke: var(--c-primary);
    stroke-width: var(--progress-thickness);
    stroke-linecap: round;
  }

  /* Without motion the first line fills the bar and the second is hidden. */
  .m3-progress__line--first {
    clip-path: inset(0);
  }

  .m3-progress__line--second {
    clip-path: inset(0 100% 0 0);
  }

  .m3-progress--circular {
    display: inline-block;
    inline-size: var(--progress-circular);
    block-size: var(--progress-circular);
  }

  .m3-progress--circular.is-wavy {
    inline-size: var(--progress-circular-wave);
    block-size: var(--progress-circular-wave);
  }

  .m3-progress__ring {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    fill: none;
    stroke-width: var(--progress-thickness);
    stroke-linecap: round;
  }

  .m3-progress__ring-track {
    stroke: var(--c-secondary-container);
    stroke-dasharray: calc(100 - var(--m3-progress) * 100 - 2 * var(--m3-progress-gap)) 100;
    stroke-dashoffset: calc(-1 * (var(--m3-progress) * 100 + var(--m3-progress-gap)));
  }

  .m3-progress__ring-active {
    stroke: var(--c-primary);
    stroke-dasharray: calc(var(--m3-progress) * 100) 100;
    transform-box: fill-box;
    transform-origin: center;
  }

  .m3-progress.is-indeterminate .m3-progress__ring-active {
    stroke-dasharray: var(--m-circular-arc-min) 100;
  }
}
</style>
