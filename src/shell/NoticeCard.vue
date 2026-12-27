<script setup lang="ts">
/**
 * One state the user should know about, as a card: an icon, an optional
 * title, the text and at most one action row. `alarm` (error container) is
 * for security alarms and refusals, `info` (secondary container) for
 * everything that only informs. Colour never carries the meaning alone: the
 * icon and the words do.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { error, info } from "@/ui/icons/symbols";
import "@/ui/m3/m3.css";

const props = withDefaults(defineProps<{ tone?: "alarm" | "info"; title?: string }>(), { tone: "info", title: "" });
</script>

<template>
  <div :class="['notice-card', `notice-card--${props.tone}`]">
    <MaterialSymbol class="m3-icon" :icon="props.tone === 'alarm' ? error : info" />
    <div class="notice-card__text">
      <strong v-if="props.title" class="notice-card__title">{{ props.title }}</strong>
      <slot />
      <div v-if="$slots.actions" class="notice-card__actions"><slot name="actions" /></div>
    </div>
  </div>
</template>

<style>
@layer components {
  .notice-card {
    display: flex;
    align-items: flex-start;
    gap: var(--s-12);
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-medium);
    font-family: var(--font);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
    --_icon: var(--button-icon-m);
  }

  .notice-card--alarm {
    background-color: var(--c-error-container);
    color: var(--c-on-error-container);
  }

  /* Primary text on the error container falls under 4.5:1 in the light scheme. */
  .notice-card--alarm .m3-button--text {
    --_fg: var(--c-on-error-container);
  }

  .notice-card--info {
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
  }

  .notice-card__text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--s-4);
    min-inline-size: 0;
  }

  .notice-card__text p,
  .notice-card__text ul {
    margin: 0;
  }

  .notice-card__text ul {
    padding-inline-start: var(--s-24);
  }

  .notice-card__title {
    font-size: var(--t-title-small-size);
    font-weight: var(--t-title-small-weight);
    line-height: var(--t-title-small-line-height);
  }

  .notice-card__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--s-8);
  }

  /* What a page says of itself, on its own colour (the key changed, blocked): words, then its one main button. */
  .page-word.notice-card {
    padding: calc(2 * var(--u)) calc(16 * var(--u)) calc(16 * var(--u));
    background: none;
    color: inherit;
  }

  .page-word.notice-card > .m3-icon {
    display: none;
  }

  .page-word .notice-card__text {
    gap: calc(6 * var(--u));
    font-size: calc(15 * var(--t));
    font-weight: var(--w-500);
    line-height: var(--sheet-line);
  }

  .page-word .notice-card__title {
    padding-inline: calc(4 * var(--u));
    font-size: calc(20 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--lh-120);
  }

  .page-word p {
    max-inline-size: 560px;
    padding-inline: calc(4 * var(--u));
    color: var(--_quiet);
  }

  .page-word .notice-card__actions {
    margin-block-start: calc(8 * var(--u));
  }

  .page-word .m3-button {
    flex: 1 1 auto;
    max-inline-size: 360px;
    margin-inline-end: auto;
    --_h: 56px;
    --_r: 28px;
    --_bg: var(--_ink);
    --_fg: var(--_f);
  }

  @media (width < 600px) {
    .page-word .m3-button {
      max-inline-size: none;
    }
  }

  /* The others: a hollow of the page. */
  :where(.app-frame__detail[data-sheet]) .notice-card:not(.page-word) {
    border-radius: calc(20 * var(--u));
    background-color: var(--_strong);
    color: var(--_ink);
  }

  :where(.app-frame__detail[data-sheet]) .notice-card--alarm:not(.page-word) {
    background-color: var(--sheet-changed);
    color: var(--sheet-ink);
  }

  :where(.app-frame__detail[data-sheet]) .notice-card:not(.page-word) .m3-button {
    --_bg: transparent;
    --_fg: inherit;
  }

  .page-word--foot.notice-card {
    padding-block-start: calc(14 * var(--u));
  }
}
</style>
