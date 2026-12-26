<script setup lang="ts">
/**
 * One page of unlock or of an account that does not open: a title,
 * what the page asks, one line of status and the actions. `kind`: stacked,
 * whose status keeps its own line; lock, the cube beside the form. The pages
 * of sign-up and login are sheets (PilePage.vue).
 * Opening a page moves the focus to its first field, else to its title.
 */
import { onMounted, useTemplateRef } from "vue";
import CubeSpot from "@/ui/CubeSpot.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, error } from "@/ui/icons/symbols";
import { cube } from "@/ui/cubeStage";

const props = withDefaults(
  defineProps<{ title: string; titleId?: string; kind: "stacked" | "lock"; alarm?: boolean; status?: string; tone?: "" | "ok" | "no"; statusId?: string; focus?: "field" | "title" | "none" }>(),
  { titleId: "arrival-title", alarm: false, status: "", tone: "", statusId: "arrival-status", focus: "title" }
);
const emit = defineEmits<{ submit: [] }>();
const root = useTemplateRef<HTMLElement>("root");
const landing = cube.lands();

onMounted(() => {
  if (props.focus === "none") return;
  const field = props.focus === "field" ? root.value?.querySelector<HTMLElement>("input:not([type=file]), textarea") : null;
  (field ?? root.value?.querySelector<HTMLElement>("h1"))?.focus({ preventScroll: true });
});
</script>

<template>
  <main ref="root" :class="['arrival', `arrival--${props.kind}`, { 'is-landing': landing }]" :aria-labelledby="props.titleId">
    <form class="arrival__body" novalidate @submit.prevent="emit('submit')">
      <div v-if="props.kind !== 'lock'" class="arrival__top"><CubeSpot kind="rest" class="arrival__logo" /></div>
      <CubeSpot v-if="props.kind === 'lock'" kind="lock" class="arrival__cube" />
      <h1 :id="props.titleId" :class="['arrival__title', 'motion-page', { 'is-alarm': props.alarm }]" tabindex="-1">{{ props.title }}</h1>
      <div v-if="$slots['default']" class="arrival__in motion-page"><slot /></div>
      <div class="arrival__status motion-page">
        <slot name="status">
          <!-- Always there: a live region must exist before its words. -->
          <p :id="props.statusId" :class="['arrival__line', { 'is-ok': props.tone === 'ok', 'is-error': props.tone === 'no' }]" :role="props.tone === 'no' ? 'alert' : 'status'">
            <MaterialSymbol v-if="props.status && props.tone" class="m3-icon" :icon="props.tone === 'ok' ? check : error" /><span>{{ props.status }}</span>
          </p>
        </slot>
      </div>
      <div class="arrival__foot motion-page"><slot name="foot" /></div>
      <div v-if="$slots['more']" class="arrival__more motion-page"><slot name="more" /></div>
    </form>
  </main>
</template>

<style>
@layer components {
  .arrival {
    flex: 1 1 auto;
    min-block-size: 0;
    overflow: hidden auto;
    background-color: var(--c-surface);
    color: var(--c-on-surface);
    font: var(--t-body-large);
    --_view: var(--app-viewport-height, 100dvh);
  }

  .arrival__body {
    display: grid;
    grid-template: "top" auto "title" auto "in" auto "status" auto "gap" 1fr "foot" auto "more" auto / minmax(0, 1fr);
    box-sizing: border-box;
    min-block-size: 100%;
    max-inline-size: var(--arrival-narrow);
    margin-inline: auto;
    padding: min(var(--arrival-top), calc(var(--_view) * 0.06)) var(--s-24) min(var(--s-40), calc(var(--_view) * 0.047));
  }

  .arrival__top {
    display: flex;
    grid-area: top;
    align-items: center;
    gap: var(--s-12);
    min-block-size: var(--target-min);
    margin-block-end: var(--s-16);
  }

  .arrival__logo {
    inline-size: var(--arrival-logo);
    block-size: var(--arrival-logo);
  }

  .arrival__title {
    grid-area: title;
    margin: 0 0 var(--s-20);
    outline: none;
    /* Large text stops where a long word would break. */
    font-size: min(var(--t-display-small-size), 10vw);
    font-weight: var(--t-title-large-weight);
    line-height: var(--sheet-line-tight);
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .arrival__title.is-alarm {
    color: var(--c-error);
  }

  .arrival__in {
    display: grid;
    grid-area: in;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s-8);
    min-inline-size: 0;
  }

  .arrival__in p,
  .arrival__status p {
    margin: 0;
  }

  .arrival__status {
    grid-area: status;
    min-inline-size: 0;
    padding-block-start: var(--s-12);
  }

  .arrival__line {
    display: flex;
    gap: var(--s-8);
    padding-inline-start: var(--s-20);
    color: var(--c-on-surface-variant);
    --_icon: var(--button-icon-s);
  }

  .arrival__line.is-ok {
    color: var(--c-success);
  }

  .arrival__line.is-error {
    color: var(--c-error);
  }

  .arrival__line .m3-icon {
    flex: none;
    margin-block-start: var(--s-2);
  }

  .arrival__foot {
    display: flex;
    grid-area: foot;
    flex-direction: column;
    gap: var(--s-8);
    min-inline-size: 0;
    padding-block-start: var(--s-20);
  }

  .arrival__more {
    grid-area: more;
    min-inline-size: 0;
    padding-block-start: var(--s-16);
  }

  /* A long label takes a second line, it is never cut. */
  .arrival .m3-button__container {
    block-size: auto;
    min-block-size: var(--_h);
    padding-block: var(--s-4);
    white-space: normal;
    text-align: center;
    overflow-wrap: anywhere;
  }

  /* Looks off, still answers: pressing it says what is missing. */
  .arrival [aria-disabled="true"] .m3-button__container {
    background-color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled-container) * 100%), transparent);
    color: color-mix(in srgb, var(--c-on-surface) calc(var(--state-disabled) * 100%), transparent);
  }

  .arrival :where([aria-disabled="true"]).m3-button--text .m3-button__container {
    background-color: transparent;
  }

  .arrival__danger {
    --_fg: var(--c-error);
  }

  /* Locked. */
  .arrival--lock .arrival__body {
    grid-template: "cube" auto "title" auto "in" auto "status" auto "foot" auto "more" auto / minmax(0, 1fr);
    align-content: center;
  }

  .arrival__cube {
    grid-area: cube;
    justify-self: center;
    inline-size: min(var(--arrival-cube), calc(var(--_view) * 0.31));
    block-size: min(var(--arrival-cube), calc(var(--_view) * 0.31));
    margin-block-end: var(--s-16);
  }

  .arrival--lock .arrival__title {
    margin-block-end: var(--s-16);
    font-size: var(--t-headline-medium-size);
    line-height: var(--t-headline-medium-line-height);
    text-align: center;
  }

  .arrival--lock .arrival__foot {
    padding-block-start: var(--s-8);
  }

  .arrival--lock .arrival__status:has(:where(span):empty) {
    padding: 0;
  }

  @media (min-width: 840px) {
    .arrival__body {
      grid-template: "title title" auto "in in" auto "status foot" auto "more more" auto / minmax(11em, 1fr) auto;
      align-content: center;
      column-gap: var(--s-24);
      max-inline-size: calc(var(--arrival-column) + 2 * var(--s-24));
      padding-block: calc(var(--arrival-logo-wide) + var(--s-48));
    }

    .arrival--stacked .arrival__body {
      grid-template: "title" auto "in" auto "status" auto "foot" auto "more" auto / minmax(0, 1fr);
    }

    .arrival__top {
      position: absolute;
      inset: var(--s-24) auto auto var(--s-32);
      gap: var(--s-32);
      margin: 0;
    }

    .arrival__logo {
      inline-size: var(--arrival-logo-wide);
      block-size: var(--arrival-logo-wide);
    }

    .arrival__title {
      margin-block-end: var(--s-24);
      font-size: min(var(--t-display-large-size), 6.8vw);
      line-height: var(--sheet-line-tight);
    }

    .arrival .m3-button--m {
      --_h: var(--s-64);
      --_pad: var(--s-32);
    }

    .arrival__line {
      padding-inline-start: var(--s-32);
      font: var(--t-title-large);
      font-weight: var(--t-title-medium-weight);
    }

    .arrival__status {
      padding-block-start: var(--s-24);
    }

    .arrival__foot {
      flex-flow: row-reverse wrap;
      align-content: flex-start;
      padding-block-start: var(--s-24);
    }

    .arrival--stacked .arrival__status {
      padding-block-start: var(--s-12);
    }

    .arrival--stacked .arrival__foot {
      flex-direction: row;
      padding-block-start: var(--s-16);
    }

    .arrival--lock .arrival__body {
      grid-template: ". cube" 1fr "title cube" auto "in cube" auto "status cube" auto "foot cube" auto "more cube" auto ". cube" 1fr / minmax(0, var(--arrival-lock)) minmax(0, 1fr);
      max-inline-size: var(--arrival-wide);
      column-gap: var(--s-48);
    }

    .arrival__cube {
      align-self: center;
      inline-size: min(100%, var(--arrival-cube-wide));
      block-size: auto;
      aspect-ratio: 1;
      margin: 0;
    }

    .arrival--lock .arrival__title {
      margin-block-end: var(--s-24);
      font-size: min(var(--t-display-medium-size), 5.4vw);
      line-height: var(--sheet-line-tight);
      text-align: start;
    }

    .arrival--lock .arrival__foot {
      flex-flow: row wrap;
      padding-block-start: var(--s-16);
    }
  }
}
</style>
