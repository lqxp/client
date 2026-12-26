<script setup lang="ts" generic="L extends string">
/**
 * A code sample in several languages: the language tabs, a label, a copy
 * button that copies exactly what is shown. The language is a model so a
 * page keeps every block on the reader's language. SN Pro is the only face
 * we ship, so code uses it with tabular figures and a little tracking.
 */
import { computed } from "vue";
import { useCopy } from "@/composables/useCopy";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import { check, contentCopy } from "@/ui/icons/symbols";

export interface CodeSample<Id extends string> {
  readonly id: Id;
  readonly label: string;
  readonly code: string;
}

const props = defineProps<{ samples: readonly CodeSample<L>[]; label: string }>();
const language = defineModel<L>({ required: true });
const { t } = useI18n();
const { copied, failed, copy } = useCopy();
const shown = computed(() => props.samples.find((s) => s.id === language.value) ?? props.samples[0]);

function onTabKey(event: KeyboardEvent): void {
  const i = props.samples.findIndex((s) => s.id === language.value);
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: props.samples.length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  const next = props.samples[(to + props.samples.length) % props.samples.length];
  if (!next) return;
  language.value = next.id;
  const bar = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  requestAnimationFrame(() => bar?.querySelector<HTMLElement>("[aria-selected=true]")?.focus());
}
</script>

<template>
  <figure class="code-block">
    <figcaption class="code-block__head">
      <span class="code-block__tabs" role="tablist" :aria-label="props.label" @keydown="onTabKey">
        <button
          v-for="s in props.samples"
          :key="s.id"
          type="button"
          role="tab"
          :aria-selected="s.id === shown?.id"
          :tabindex="s.id === shown?.id ? 0 : -1"
          :class="['code-block__tab', 'm3-interactive', 'm3-ring', { 'is-selected': s.id === shown?.id }]"
          @click="language = s.id"
        >{{ s.label }}</button>
      </span>
      <span class="code-block__label">{{ props.label }}</span>
      <span class="m3-visually-hidden" aria-live="polite">{{ copied ? t("secrets.copied") : failed ? t("secrets.copyFailed") : "" }}</span>
      <IconButton :icon="copied ? check : contentCopy" :label="t('dev.docs.copyCode', { label: props.label })" @click="copy(shown?.code ?? '', shown?.id)" />
    </figcaption>
    <pre class="code-block__pre" tabindex="0" role="tabpanel" :aria-label="`${shown?.label ?? ''} · ${props.label}`"><code>{{ shown?.code }}</code></pre>
  </figure>
</template>

<style>
@layer components {
  .code-block {
    margin: 0;
    overflow: hidden;
    border-radius: var(--r-large);
    background-color: var(--c-surface-container-high);
  }

  .code-block__head {
    display: flex;
    /* Large text on a phone: the label goes under the tabs rather than off the edge. */
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8);
    padding-inline: var(--s-4);
    border-block-end: var(--card-outline) solid var(--c-outline-variant);
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .code-block__tabs {
    display: flex;
    flex-wrap: wrap;
  }

  .code-block__tab {
    min-block-size: var(--target-min);
    padding-inline: var(--s-12);
    border: 0;
    border-block-end: var(--s-2) solid transparent;
    background: none;
    color: inherit;
    font: inherit;
  }

  .code-block__tab.is-selected {
    border-block-end-color: var(--c-primary);
    color: var(--c-primary);
    font-weight: var(--t-label-large-weight-emphasized);
  }

  .code-block__label {
    flex: 1 1 auto;
    min-inline-size: 0;
    overflow: hidden;
    text-align: end;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .code-block__pre {
    margin: 0;
    padding: var(--s-16);
    overflow-x: auto;
    color: var(--c-on-surface);
    font: var(--t-body-medium);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--code-tracking);
    tab-size: 4;
  }

  .code-block__pre:focus-visible {
    outline: var(--focus-width) solid var(--c-secondary);
    outline-offset: calc(-1 * var(--focus-width));
  }

  /* A phone wraps long lines instead of hiding them sideways. */
  @media (width < 600px) {
    .code-block__label {
      display: none;
    }

    .code-block__pre {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  }
}
</style>
