<script setup lang="ts">
/**
 * Docs: the sidebar of pages (a "Contents" disclosure on a phone), the
 * page, and "On this page" on wide windows. Every code block follows one
 * language choice. This page is the sign-in guide: four steps, with the
 * reader's own client ID and redirect URI in the code.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import CodeBlock from "./CodeBlock.vue";
import { DOC_GROUPS, DOC_LANGUAGES, docSample, type DocLanguage, type DocPage } from "./docSamples";

const props = withDefaults(defineProps<{ issuer: string; clientId: string; redirect: string; language?: DocLanguage }>(), { language: "rust" });
const emit = defineEmits<{ open: [page: DocPage] }>();
const { t } = useI18n();
const lang = ref<DocLanguage>(props.language);
const values = computed(() => ({ issuer: props.issuer, client: props.clientId, redirect: props.redirect }));
const samples = (step: "authorize" | "token") => DOC_LANGUAGES.map((l) => ({ id: l.id, label: l.label, code: docSample(l.id, step, values.value) }));
const STEPS = ["step1", "step2", "step3", "step4"] as const;
// Contents start open where the sidebar has room, folded on a phone.
const wide = typeof matchMedia === "function" && matchMedia("(width >= 840px)").matches;
const groups = Object.entries(DOC_GROUPS) as [keyof typeof DOC_GROUPS, readonly DocPage[]][];
</script>

<template>
  <div class="docs" data-portal="docs">
    <nav class="docs__nav" :aria-label="t('dev.docs.contents')">
      <details class="docs__contents" :open="wide">
        <summary class="docs__summary m3-ring">{{ t("dev.docs.contents") }}</summary>
        <section v-for="[group, pages] in groups" :key="group" class="docs__group">
          <h2 class="docs__group-title">{{ t(`dev.docs.group.${group}`) }}</h2>
          <ul>
            <li v-for="page in pages" :key="page">
              <a :class="['docs__link', 'm3-ring', { 'is-current': page === 'signin' }]" :href="`#/docs/${page}`" :aria-current="page === 'signin' ? 'page' : undefined" @click.prevent="emit('open', page)">{{ t(`dev.docs.page.${page}`) }}</a>
            </li>
          </ul>
        </section>
      </details>
    </nav>
    <article class="docs__page">
      <header class="portal-page__head">
        <p class="docs__crumb">{{ t("dev.docs.group.start") }}</p>
        <h1 class="portal-page__title">{{ t("dev.docs.title") }}</h1>
        <p class="portal-page__lead">{{ t("dev.docs.lead") }}</p>
      </header>
      <ol class="docs__steps">
        <li v-for="(step, i) in STEPS" :id="`docs-${step}`" :key="step" class="docs__step">
          <h2 class="portal-page__section"><span class="docs__num">{{ i + 1 }}</span>{{ t(`dev.docs.${step}`) }}</h2>
          <p>{{ t(`dev.docs.${step}Body`) }}</p>
          <CodeBlock v-if="step === 'step2'" v-model="lang" :samples="samples('authorize')" :label="t('dev.docs.step2')" />
          <CodeBlock v-if="step === 'step3'" v-model="lang" :samples="samples('token')" :label="t('dev.docs.step3')" />
        </li>
      </ol>
    </article>
    <nav class="docs__toc" :aria-label="t('dev.docs.onThisPage')">
      <h2 class="docs__group-title">{{ t("dev.docs.onThisPage") }}</h2>
      <ul>
        <li v-for="step in STEPS" :key="step"><a class="docs__link m3-ring" :href="`#docs-${step}`">{{ t(`dev.docs.${step}`) }}</a></li>
      </ul>
    </nav>
  </div>
</template>

<style>
@layer components {
  .docs {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s-24);
  }

  .docs ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .docs__summary {
    min-block-size: var(--target-min);
    padding-block: var(--s-12);
    font: var(--t-title-small);
    cursor: pointer;
  }

  .docs__group {
    margin-block-end: var(--s-16);
  }

  .docs__group-title {
    margin: 0 0 var(--s-4);
    padding-inline: var(--s-12);
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .docs__link {
    display: flex;
    align-items: center;
    min-block-size: var(--s-40);
    padding-inline: var(--s-12);
    border-radius: var(--r-full);
    color: var(--c-on-surface);
    font: var(--t-body-medium);
    text-decoration: none;
  }

  .docs__link:hover {
    background-color: var(--c-surface-container-high);
  }

  .docs__link.is-current {
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
    font-weight: var(--t-body-medium-weight-emphasized);
  }

  .docs__toc {
    display: none;
  }

  .docs__page {
    display: flex;
    flex-direction: column;
    gap: var(--s-32);
    min-inline-size: 0;
    max-inline-size: var(--gate-wide);
  }

  .docs__crumb {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .docs__steps {
    display: flex;
    flex-direction: column;
    gap: var(--s-40);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .docs__step {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
    min-inline-size: 0;
  }

  .docs__step > p {
    max-inline-size: 65ch;
    margin: 0;
    font: var(--t-body-large);
  }

  .docs__num {
    margin-inline-end: var(--s-12);
    color: var(--c-primary);
    font-variant-numeric: tabular-nums;
  }

  @media (width >= 840px) {
    .docs {
      grid-template-columns: calc(var(--s-64) * 3.5) minmax(0, 1fr);
      align-items: start;
    }

    .docs__summary {
      display: none;
    }

    .docs__nav {
      position: sticky;
      inset-block-start: 0;
    }
  }

  @media (width >= 1600px) {
    .docs {
      grid-template-columns: calc(var(--s-64) * 3.5) minmax(0, 1fr) calc(var(--s-64) * 3);
    }

    .docs__toc {
      position: sticky;
      inset-block-start: 0;
      display: block;
    }
  }
}
</style>
