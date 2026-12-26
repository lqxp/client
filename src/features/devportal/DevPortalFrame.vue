<script setup lang="ts">
/**
 * The developer portal's frame: an expanded rail with the portal's name on
 * wide windows, a bottom bar on phones and tablets, one page beside it.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import NavigationBar from "@/ui/m3/NavigationBar.vue";
import NavigationRail from "@/ui/m3/NavigationRail.vue";
import { apps, home, menuBook, smartToy } from "@/ui/icons/symbols";
import type { NavItem } from "@/ui/m3/types";
import type { PortalPage } from "./types";

const page = defineModel<PortalPage>({ required: true });
const { t } = useI18n();
const items = computed<NavItem[]>(() => [
  { id: "home", label: t("dev.nav.home"), icon: home },
  { id: "apps", label: t("dev.nav.apps"), icon: apps },
  { id: "bots", label: t("dev.nav.bots"), icon: smartToy },
  { id: "docs", label: t("dev.nav.docs"), icon: menuBook },
]);
const selected = computed({
  get: (): string => page.value,
  set: (id: string) => {
    const found = (["home", "apps", "bots", "docs"] as const).find((p) => p === id);
    if (found) page.value = found;
  },
});
</script>

<template>
  <div class="portal">
    <div class="portal__rail">
      <NavigationRail v-model="selected" :items="items" :label="t('dev.nav.label')" expanded>
        <template #top>
          <span class="portal__brand"><img src="/favicon.svg" alt="" width="32" height="32" /><span>{{ t("dev.brand") }}</span></span>
        </template>
      </NavigationRail>
    </div>
    <main class="portal__main"><slot /></main>
    <NavigationBar v-model="selected" class="portal__bar" :items="items" :label="t('dev.nav.label')" />
  </div>
</template>

<style>
@layer components {
  .portal {
    display: grid;
    grid-template: "main" minmax(0, 1fr) "bar" auto / minmax(0, 1fr);
    block-size: 100dvh;
    background-color: var(--c-surface-container);
    color: var(--c-on-surface);
    font-family: var(--font);
  }

  .portal__rail {
    display: none;
  }

  .portal__main {
    grid-area: main;
    min-block-size: 0;
    padding: var(--s-24) var(--s-16) var(--s-32);
    overflow: auto;
    background-color: var(--c-surface);
  }

  .portal__bar {
    grid-area: bar;
  }


  .portal__brand {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    padding: var(--s-8) var(--s-16) var(--s-24);
    font: var(--t-title-medium);
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .portal__brand img {
    inline-size: var(--s-32);
    block-size: var(--s-32);
  }

  .portal-page {
    display: flex;
    flex-direction: column;
    gap: var(--s-32);
    max-inline-size: var(--gate-split);
  }

  .portal-page__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-12);
  }

  .portal-section {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .portal-start {
    align-self: flex-start;
  }

  .portal-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-12);
    padding: var(--s-48) var(--s-24);
    border-radius: var(--r-extra-large);
    background-color: var(--c-surface-container-low);
    text-align: center;
  }

  .portal-empty__mark {
    color: var(--c-primary);
    --_icon: var(--s-48);
  }

  .portal-empty__title {
    margin: 0;
    font: var(--t-title-large);
  }

  .portal-empty__body {
    max-inline-size: 48ch;
    margin: 0;
    color: var(--c-on-surface-variant);
  }

  .portal-empty__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s-8);
  }

  .portal-icon-row,
  .portal-bot {
    display: flex;
    align-items: center;
    gap: var(--s-16);
  }

  .portal-icon-row__text,
  .portal-bot__text {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-4);
  }

  .portal-bot__name {
    font: var(--t-title-large);
  }

  .portal-savebar {
    position: sticky;
    inset-block-end: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--s-8) var(--s-12);
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container-highest);
    box-shadow: var(--e-2);
  }

  .portal-savebar > span {
    flex: 1 1 auto;
  }

  .portal-sheet {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
  }

  .portal-sheet p {
    margin: 0;
  }

  .portal-sheet__label {
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .portal-rows {
    display: flex;
    flex-direction: column;
    gap: var(--list-segmented-gap);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .portal-rows__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-12) var(--s-16);
    padding: var(--s-16);
    border-radius: var(--r-extra-small);
    background-color: var(--c-surface-container);
  }

  .portal-rows__row:first-child {
    border-start-start-radius: var(--r-large-increased);
    border-start-end-radius: var(--r-large-increased);
  }

  .portal-rows__row:last-child {
    border-end-start-radius: var(--r-large-increased);
    border-end-end-radius: var(--r-large-increased);
  }

  .portal-rows__text {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: var(--s-4);
    min-inline-size: calc(var(--s-64) * 3);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .portal-rows__name {
    color: var(--c-on-surface);
    font: var(--t-title-medium);
  }

  .portal-rows__handle {
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .portal-page__head {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .portal-page__title {
    margin: 0;
    font: var(--t-headline-medium);
  }

  .portal-page__lead {
    max-inline-size: 60ch;
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-large);
  }

  .portal-page__section {
    margin: 0;
    font: var(--t-title-medium);
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .portal-page__note {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .portal-facts {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--s-8) var(--s-24);
    margin: 0;
    font: var(--t-body-medium);
  }

  .portal-facts dt {
    color: var(--c-on-surface-variant);
  }

  .portal-facts dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .portal-facts code {
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--code-tracking);
  }

  @media (width < 600px) {
    .portal-facts {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--s-2);
    }

    .portal-facts dd + dt {
      margin-block-start: var(--s-8);
    }
  }

  @media (width >= 840px) {
    .portal {
      grid-template: "rail main" minmax(0, 1fr) / auto minmax(0, 1fr);
    }

    .portal__rail {
      display: block;
      grid-area: rail;
    }

    .portal__rail .m3-nav-rail {
      block-size: 100%;
      padding-block-start: var(--s-24);
    }

    .portal__bar {
      display: none;
    }

    .portal__main {
      margin: var(--s-12) var(--s-12) var(--s-12) 0;
      padding: var(--s-40) var(--s-48);
      border-radius: var(--r-extra-large);
    }
  }
}
</style>
