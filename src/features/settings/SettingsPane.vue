<script setup lang="ts">
/** The detail pane of Settings: one page at a time, and the shared page layout (head, blocks). */
</script>

<template>
  <!-- Focusable so the keyboard can scroll a page that has no control of its own. -->
  <div class="settings-pane" tabindex="0"><slot /></div>
</template>

<style>
@layer components {
  .settings-pane {
    block-size: 100%;
    padding: 0 var(--s-40) var(--s-32);
    overflow: auto;
    color: var(--c-on-surface);
  }

  .settings-pane__body {
    display: flex;
    flex-direction: column;
    gap: var(--s-24);
    max-inline-size: var(--gate-wide);
    margin: 0 auto;
  }

  .settings-pane__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-16);
    padding-block-start: var(--s-24);
  }

  .settings-pane__body.is-wide {
    max-inline-size: none;
  }

  .settings-pane__title {
    min-inline-size: 0;
    margin: 0;
    overflow-wrap: anywhere;
    hyphens: auto;
    font: var(--t-headline-medium);
  }

  .settings-pane__block:empty {
    display: none;
  }

  .settings-pane__block,
  .settings-block {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .settings-block__label {
    margin: 0;
    font: var(--t-label-large);
    font-weight: var(--t-label-large-weight-emphasized);
  }

  .settings-block__hint,
  .settings-block__error {
    margin: 0;
    color: var(--_quiet, var(--c-on-surface-variant));
    font: var(--t-body-small);
  }

  .settings-block__error {
    color: var(--c-error);
  }

  .settings-block__facts {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--s-4) var(--s-12);
    margin: 0;
  }

  .settings-block__facts dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .settings-block__pair {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-16);
  }

  .settings-block__start {
    align-self: flex-start;
  }

  /* A long button label wraps at large text: the pane never scrolls sideways. */
  .settings-pane .m3-button {
    max-inline-size: 100%;
  }

  .settings-pane .m3-button__container {
    min-inline-size: 0;
    block-size: auto;
    min-block-size: var(--_h);
    padding-block: var(--s-4);
    text-align: center;
    white-space: normal;
  }

  .settings-block__size {
    display: flex;
    align-items: center;
    gap: var(--s-16);
  }

  .settings-block__slider {
    flex: 1 1 auto;
  }

  .settings-block__a {
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .settings-block__a--big {
    font: var(--t-title-large);
  }

  .settings-block__value {
    min-inline-size: var(--s-48);
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  .settings-block__value--wide {
    min-inline-size: var(--s-64);
  }

  @media (width < 600px) {
    .settings-pane {
      padding: 0 var(--s-16) var(--s-24);
    }
  }
}
</style>
