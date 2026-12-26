<script setup lang="ts">
/**
 * Layout of the status pages that stop the app. Full bleed on compact
 * windows, a centred card from medium up. A page passes `icon` and `tone`.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { SymbolPaths } from "@/ui/icons/symbols";
import "@/ui/m3/m3.css";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    title: string;
    titleId: string;
    lead?: string;
    icon?: SymbolPaths | undefined;
    tone?: "neutral" | "error";
    tag?: "main" | "div";
  }>(),
  { lead: "", icon: undefined, tone: "neutral", tag: "main" },
);
</script>

<template>
  <component :is="props.tag" :class="['gate', `gate--${props.tone}`]">
    <div class="gate__card" :aria-labelledby="props.titleId" v-bind="$attrs">
      <header class="gate__hero">
        <span v-if="props.icon" class="gate__icon" aria-hidden="true"><MaterialSymbol class="m3-icon" :icon="props.icon" /></span>
        <img v-else class="gate__logo" src="/favicon.svg" alt="" width="40" height="40" />
        <h1 :id="props.titleId" class="gate__title">{{ props.title }}</h1>
        <p v-if="props.lead" class="gate__lead">{{ props.lead }}</p>
        <slot name="hero" />
      </header>
      <div class="gate__body">
        <slot />
      </div>
    </div>
  </component>
</template>

<style>
@layer components {
  .gate {
    display: grid;
    flex: 1 1 auto;
    min-block-size: 100dvh;
    overflow-y: auto;
    background-color: var(--c-surface);
    color: var(--c-on-surface);
    font-family: var(--font);
  }

  .shell .gate {
    min-block-size: 0;
  }

  .gate__card {
    display: flex;
    flex-direction: column;
    gap: var(--s-24);
    box-sizing: border-box;
    inline-size: 100%;
    padding: var(--s-24) var(--s-16) var(--s-32);
  }

  .gate__hero {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-8);
  }

  .gate__logo {
    inline-size: var(--gate-logo);
    block-size: var(--gate-logo);
  }

  .gate__icon {
    display: inline-grid;
    place-items: center;
    inline-size: var(--gate-icon);
    block-size: var(--gate-icon);
    border-radius: var(--r-large);
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
    --_icon: var(--button-icon-l);
  }

  .gate--error .gate__icon {
    background-color: var(--c-error-container);
    color: var(--c-on-error-container);
  }

  .gate__title {
    margin: var(--s-8) 0 0;
    font-size: var(--t-headline-small-size);
    font-weight: var(--t-headline-small-weight);
    line-height: var(--t-headline-small-line-height);
  }

  .gate__lead {
    margin: 0;
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
  }

  .gate__body {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
    min-inline-size: 0;
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
  }

  .gate__body p {
    margin: 0;
  }

  .gate__hint {
    margin: 0;
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-small-size);
    line-height: var(--t-body-small-line-height);
  }

  .gate__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--s-8);
  }

  @media (min-width: 600px) {
    .gate {
      place-items: center;
      padding: var(--s-24);
      background-color: var(--c-surface-container);
    }

    .gate__card {
      max-inline-size: var(--gate-card);
      padding: var(--s-32);
      border-radius: var(--r-extra-large);
      background-color: var(--c-surface);
    }
  }
}
</style>
