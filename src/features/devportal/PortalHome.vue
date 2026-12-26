<script setup lang="ts">
/**
 * Portal home: what you have (apps, bots) on the left, where to read next
 * and what changed on the right. Someone with nothing yet sees one panel
 * with the two things to start with instead.
 */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, chevronRight, menuBook } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { DOC_PAGES, type DocPage } from "./docSamples";
import type { AppBot, DevApp } from "./types";

defineProps<{ apps: readonly DevApp[]; bots: readonly AppBot[]; changes: readonly { readonly day: string; readonly text: string }[] }>();
const emit = defineEmits<{ createApp: []; createBot: []; openApp: [id: string]; apps: []; bots: []; docs: [page: DocPage] }>();
const { t } = useI18n();
</script>

<template>
  <div class="portal-page" data-portal="home">
    <header class="portal-page__head">
      <h1 class="portal-page__title">{{ t("dev.home.title") }}</h1>
      <p class="portal-page__lead">{{ t("dev.home.lead") }}</p>
    </header>
    <div class="portal-home">
      <div class="portal-home__main">
        <section v-if="!apps.length && !bots.length" class="portal-home__start" aria-labelledby="home-start">
          <h2 id="home-start" class="portal-page__section">{{ t("dev.home.startTitle") }}</h2>
          <p>{{ t("dev.home.signInBody") }}</p>
          <p>{{ t("dev.home.botsBody") }}</p>
          <div class="portal-empty__actions">
            <Button :icon="add" @click="emit('createApp')">{{ t("dev.apps.emptyCreate") }}</Button>
            <Button variant="tonal" :icon="add" @click="emit('createBot')">{{ t("bots.mine.create") }}</Button>
          </div>
        </section>
        <template v-else>
          <section class="portal-section" aria-labelledby="home-apps">
            <div class="portal-page__bar">
              <h2 id="home-apps" class="portal-page__section">{{ t("dev.apps.title") }}</h2>
              <Button variant="text" @click="emit('apps')">{{ t("dev.home.seeAll") }}</Button>
            </div>
            <ul class="portal-rows">
              <li v-for="app in apps.slice(0, 3)" :key="app.id">
                <button type="button" class="portal-rows__row portal-rows__link m3-interactive m3-ring" @click="emit('openApp', app.id)">
                  <span class="m3-state motion-state" aria-hidden="true"></span>
                  <Avatar :name="app.name" :src="app.iconSrc" :accent="accentFor(app.id)" size="md" square />
                  <span class="portal-rows__text"><strong class="portal-rows__name">{{ app.name }}</strong><span>…{{ app.clientId.slice(-6) }}</span></span>
                  <MaterialSymbol class="m3-icon" :icon="chevronRight" />
                </button>
              </li>
            </ul>
          </section>
          <section class="portal-section" aria-labelledby="home-bots">
            <div class="portal-page__bar">
              <h2 id="home-bots" class="portal-page__section">{{ t("bots.mine.title") }}</h2>
              <Button variant="text" @click="emit('bots')">{{ t("dev.home.seeAll") }}</Button>
            </div>
            <ul class="portal-rows">
              <li v-for="bot in bots.slice(0, 3)" :key="bot.id" class="portal-rows__row">
                <Avatar :name="bot.name" :src="bot.avatarSrc" :accent="accentFor(bot.id)" size="md" />
                <span class="portal-rows__text"><strong class="portal-rows__name">{{ bot.name }}</strong><span>{{ t("bots.mine.places", { count: String(bot.places) }) }}</span></span>
              </li>
            </ul>
          </section>
        </template>
      </div>
      <aside class="portal-home__side">
        <section class="portal-section" aria-labelledby="home-read">
          <h2 id="home-read" class="portal-page__section">{{ t("dev.home.startHere") }}</h2>
          <ul class="portal-links">
            <li v-for="page in DOC_PAGES" :key="page">
              <button type="button" class="portal-links__link m3-interactive m3-ring" @click="emit('docs', page)">
                <MaterialSymbol class="m3-icon" :icon="menuBook" />{{ t(`dev.docs.page.${page}`) }}
              </button>
            </li>
          </ul>
        </section>
        <section class="portal-section" aria-labelledby="home-changes">
          <h2 id="home-changes" class="portal-page__section">{{ t("dev.home.changes") }}</h2>
          <ol class="portal-changes">
            <li v-for="c in changes" :key="c.day + c.text"><span class="portal-changes__day">{{ c.day }}</span>{{ c.text }}</li>
          </ol>
        </section>
        <section class="portal-section" aria-labelledby="home-endpoints">
          <h2 id="home-endpoints" class="portal-page__section">{{ t("dev.home.endpoints") }}</h2>
          <p class="portal-page__note">{{ t("dev.home.flows") }}</p>
        </section>
      </aside>
    </div>
  </div>
</template>

<style>
@layer components {
  .portal-home {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s-32);
  }

  .portal-home__main,
  .portal-home__side {
    display: flex;
    flex-direction: column;
    gap: var(--s-32);
  }

  .portal-home__start {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
    padding: var(--s-24);
    border-radius: var(--r-extra-large);
    background-color: var(--c-surface-container);
  }

  .portal-home__start p {
    max-inline-size: 60ch;
    margin: 0;
  }

  .portal-rows__link {
    position: relative;
    box-sizing: border-box;
    inline-size: 100%;
    border: 0;
    color: inherit;
    font: inherit;
    text-align: start;
  }

  .portal-links {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .portal-links__link {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    inline-size: 100%;
    min-block-size: var(--target-min);
    padding-inline: var(--s-8);
    border: 0;
    border-radius: var(--r-medium);
    background: none;
    color: var(--c-primary);
    font: var(--t-body-large);
    text-align: start;
  }

  .portal-changes {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
    margin: 0;
    padding: 0;
    list-style: none;
    font: var(--t-body-medium);
  }

  .portal-changes__day {
    display: block;
    color: var(--c-on-surface-variant);
    font: var(--t-label-medium);
    font-variant-numeric: tabular-nums;
  }

  @media (width >= 1200px) {
    .portal-home {
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      align-items: start;
    }
  }
}
</style>
