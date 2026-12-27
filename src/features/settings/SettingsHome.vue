<script setup lang="ts">
/**
 * The settings' entrance (S/settings, t-entree): one block a page, each in its
 * colour with what it holds, held by an edge then the other on a phone. In a
 * wide window the open one runs into its page. While a search runs, the
 * matching rows take the place of the blocks.
 */
import { computed, nextTick, ref } from "vue";
import { loadAllLocales, useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { close, search } from "@/ui/icons/symbols";
import IconButton from "@/ui/m3/IconButton.vue";
import HugeRow from "./HugeRow.vue";
import { SECTION_LOOK, searchSettings, shownPages, type PageId } from "./sections";
import type { SettingsHomeView } from "./types";

const props = defineProps<{ view: SettingsHomeView; active?: PageId | null }>();
const emit = defineEmits<{ open: [page: PageId, subject?: string] }>();
const { t, availableLocales } = useI18n();
// The search finds a setting by its name in any language.
void loadAllLocales();
const query = ref("");
const searching = ref(false);
const field = ref<HTMLInputElement | null>(null);
const hits = computed(() => (query.value.trim() ? searchSettings(query.value, t, props.view.developer, availableLocales) : []));
const pages = computed(() => shownPages(props.view.admin !== null));
const ACCENTS = ["amber", "emerald", "blue"] as const;

async function startSearch(): Promise<void> {
  searching.value = true;
  await nextTick();
  field.value?.focus();
}
function stopSearch(): void {
  searching.value = false;
  query.value = "";
}
/** What a block says over its name. */
function says(id: PageId): string {
  if (id === "notifications") return t(props.view.notify === false ? "prefs.x.nothing" : "prefs.x.newMessage");
  if (id === "calls") return t("prefs.x.voice");
  if (id === "about") return `QxChat ${props.view.version ?? ""}`.trim();
  return "";
}
</script>

<template>
  <div class="settings-home" data-settings-home>
    <div class="settings-home__head">
      <template v-if="searching">
        <input ref="field" v-model="query" class="settings-home__search" type="search" :placeholder="t('prefs.search')" :aria-label="t('prefs.search')" data-settings-search @keydown.esc="stopSearch" />
        <IconButton :icon="close" :label="t('prefs.searchClose')" @click="stopSearch" />
      </template>
      <template v-else>
        <h1 class="settings-home__title">{{ t("shell.settings.title") }}</h1>
        <IconButton :icon="search" :label="t('prefs.search')" @click="startSearch" />
      </template>
    </div>

    <template v-if="searching && query.trim()">
      <div v-if="hits.length" class="settings-home__hits" role="group" :aria-label="t('prefs.search')">
        <HugeRow v-for="hit in hits" :key="hit.row" :icon="SECTION_LOOK[hit.page].icon" :label="hit.label" :data-settings-hit="hit.row" @click="emit('open', hit.page, hit.subject)" />
      </div>
      <p v-else class="settings-home__empty" role="status">{{ t("prefs.noResults", { query: query.trim() }) }}</p>
    </template>

    <nav v-else :aria-label="t('shell.settings.title')">
      <ul class="settings-home__list">
        <li v-for="id in pages" :key="id" :class="['settings-home__line', { 'is-open': id === active }]" :data-sheet="SECTION_LOOK[id].sheet" :style="id === 'profile' ? view.tint : undefined" :data-settings-section="id">
          <button type="button" class="settings-home__open m3-interactive" :aria-current="id === active ? 'page' : undefined" :data-settings-profile="id === 'profile' || undefined" @click="emit('open', id)">
            <template v-if="id === 'profile'">
              <Avatar :name="view.name" :src="view.avatar ?? ''" size="lg" />
              <span class="settings-home__name">{{ view.name }}</span>
            </template>
            <template v-else>
              <span class="settings-home__holds">
                <template v-if="id === 'appearance'">
                  <span v-if="view.theirs" class="settings-home__say" data-sheet="still" aria-hidden="true">{{ view.theirs }}</span>
                  <span class="settings-home__dots" aria-hidden="true"><i v-for="name in ACCENTS" :key="name" :data-accent="name"></i></span>
                </template>
                <template v-else-if="id === 'privacy'">
                  <span v-if="view.ours" class="settings-home__say is-ours" aria-hidden="true"><span data-sheet="steel">{{ view.ours }}</span></span>
                  <MaterialSymbol class="m3-icon" :icon="SECTION_LOOK[id].icon" />
                </template>
                <template v-else>
                  <img v-if="id === 'about'" class="settings-home__logo" src="/favicon.svg" alt="" />
                  <MaterialSymbol v-else class="m3-icon" :icon="SECTION_LOOK[id].icon" />
                  <span v-if="id === 'devices'" class="settings-home__what"><span v-for="name in (view.deviceNames ?? []).slice(0, 2)" :key="name">{{ name }}</span></span>
                  <span v-else class="settings-home__what">{{ says(id) }}</span>
                </template>
              </span>
              <span class="settings-home__label">{{ t(`prefs.section.${id}`) }}</span>
            </template>
          </button>
        </li>
      </ul>
    </nav>
  </div>
</template>

<style>
@layer components {
  .settings-home {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    overflow: hidden auto;
    padding-block-end: calc(24 * var(--u));
    color: var(--c-on-surface);
    font-family: var(--font);
    scrollbar-width: none;
    --_icon: calc(28 * var(--u));
  }

  .settings-home__head {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: calc(8 * var(--u));
    min-block-size: calc(70 * var(--u));
    padding-inline: calc(20 * var(--u)) calc(12 * var(--u));
    --_icon: calc(24 * var(--u));
  }

  .settings-home__title {
    margin: 0;
    font-size: calc(28 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--lh-120);
  }

  .settings-home__search {
    flex: 1 1 auto;
    min-inline-size: 0;
    min-block-size: 48px;
    padding-inline: calc(18 * var(--u));
    border: 0;
    border-radius: calc(24 * var(--u));
    background-color: var(--c-surface-container-highest);
    color: var(--c-on-surface);
    font: 600 calc(17 * var(--t)) / 1.3 var(--font);
  }

  .settings-home__hits,
  .settings-home__empty {
    margin: 0;
    padding-inline: calc(20 * var(--u));
    font-size: calc(16 * var(--t));
    --_icon: calc(24 * var(--u));
  }

  .settings-home__hits .huge-row {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    inline-size: 100%;
    min-block-size: calc(56 * var(--u));
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: 700 calc(17 * var(--t)) / 1.25 var(--font);
    text-align: start;
    cursor: pointer;
  }

  .settings-home__hits .huge-row__label {
    flex: 1 1 auto;
  }

  .settings-home__list {
    display: flex;
    flex-direction: column;
    gap: calc(14 * var(--u));
    margin: 0;
    padding: calc(2 * var(--u)) 0 0;
    list-style: none;
  }

  .settings-home__line {
    position: relative;
    box-sizing: border-box;
    inline-size: 84%;
  }

  .settings-home__line:nth-child(odd) {
    align-self: flex-end;
    border-radius: calc(20 * var(--u)) 0 0 calc(20 * var(--u));
  }

  .settings-home__line:nth-child(even) {
    align-self: flex-start;
    border-radius: 0 calc(20 * var(--u)) calc(20 * var(--u)) 0;
  }

  .settings-home__line:first-child {
    inline-size: 62%;
  }

  .settings-home__line::before,
  .settings-home__line::after {
    position: absolute;
    inline-size: 12px;
    block-size: 12px;
    content: "";
    pointer-events: none;
  }

  .settings-home__line::before { inset-block-end: 100%; }
  .settings-home__line::after { inset-block-start: 100%; }
  .settings-home__line:nth-child(odd)::before { inset-inline-end: 0; background: radial-gradient(circle at 0 0, transparent 12px, var(--_f) 12.5px); }
  .settings-home__line:nth-child(odd)::after { inset-inline-end: 0; background: radial-gradient(circle at 0 100%, transparent 12px, var(--_f) 12.5px); }
  .settings-home__line:nth-child(even)::before { inset-inline-start: 0; background: radial-gradient(circle at 100% 0, transparent 12px, var(--_f) 12.5px); }
  .settings-home__line:nth-child(even)::after { inset-inline-start: 0; background: radial-gradient(circle at 100% 100%, transparent 12px, var(--_f) 12.5px); }

  .settings-home__open {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: calc(8 * var(--u));
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: calc(100 * var(--u));
    padding: calc(12 * var(--u)) calc(18 * var(--u));
    border: 0;
    border-radius: inherit;
    background: none;
    color: inherit;
    font: 700 calc(18 * var(--t)) / 1.25 var(--font);
    text-align: start;
    cursor: pointer;
  }

  .settings-home__open:focus-visible {
    outline: var(--focus-width) solid var(--_ink);
    outline-offset: -5px;
  }

  .settings-home__line:first-child .settings-home__open {
    flex-flow: row wrap;
    align-items: center;
    justify-content: flex-start;
    gap: calc(14 * var(--u));
    min-block-size: calc(88 * var(--u));
  }

  .settings-home__name {
    min-inline-size: 0;
    font-size: calc(22 * var(--t));
    overflow-wrap: anywhere;
  }

  .settings-home__holds {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    min-inline-size: 0;
    min-block-size: calc(38 * var(--u));
  }

  .settings-home__what {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    font-size: calc(17 * var(--t));
  }

  .settings-home__say {
    min-inline-size: 0;
    padding: calc(8 * var(--u)) calc(14 * var(--u));
    overflow: hidden;
    border-radius: calc(16 * var(--u));
    font-size: calc(15 * var(--t));
    font-weight: var(--sheet-plain);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Our words on the ground of a chat, held by its edge. */
  .settings-home__say.is-ours {
    flex: 0 1 calc(210 * var(--u));
    padding: 0 0 0 calc(40 * var(--u));
    background-color: var(--c-surface);
    text-align: end;
  }

  .settings-home__say.is-ours > span {
    display: block;
    padding: calc(8 * var(--u)) calc(14 * var(--u));
    overflow: hidden;
    border-radius: calc(16 * var(--u));
    text-overflow: ellipsis;
  }

  .settings-home__dots {
    display: flex;
    margin-inline-start: auto;
  }

  .settings-home__dots i {
    inline-size: calc(34 * var(--u));
    block-size: calc(34 * var(--u));
    border-radius: 50%;
    background-color: var(--swatch-blue);
  }

  .settings-home__dots [data-accent="amber"] { background-color: var(--swatch-amber); }
  .settings-home__dots [data-accent="emerald"] { background-color: var(--swatch-emerald); }

  .settings-home__dots i + i {
    margin-inline-start: calc(-8 * var(--u));
  }

  .settings-home__logo {
    inline-size: calc(38 * var(--u));
    block-size: calc(38 * var(--u));
  }

  .settings-home__label {
    overflow-wrap: break-word;
  }

  @media (width >= 840px) {
    .app-frame:has([data-settings-home]) {
      --_list: calc(312 * var(--u));
    }

    .settings-home {
      margin-block: calc(8 * var(--u));
      padding-block-end: 0;
    }

    .settings-home__title {
      font-size: calc(24 * var(--t));
    }

    .settings-home__list {
      gap: calc(10 * var(--u));
      padding: 0;
    }

    .settings-home__line,
    .settings-home__line:first-child {
      inline-size: calc(100% - 16 * var(--u));
    }

    .settings-home__line:nth-child(n) {
      align-self: flex-start;
      border-radius: calc(20 * var(--u));
    }

    .settings-home__line:nth-child(n)::before,
    .settings-home__line:nth-child(n)::after {
      display: none;
    }

    /* The open line runs into its page. */
    .settings-home__line.is-open:nth-child(n) {
      inline-size: 100%;
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }

    .settings-home__line:where(.is-open):nth-child(n)::before,
    .settings-home__line:where(.is-open):nth-child(n)::after {
      inset-inline: auto 0;
      display: block;
    }

    .settings-home__line:where(.is-open):nth-child(n)::before { background: radial-gradient(circle at 0 0, transparent 12px, var(--_f) 12.5px); }
    .settings-home__line:where(.is-open):nth-child(n)::after { background: radial-gradient(circle at 0 100%, transparent 12px, var(--_f) 12.5px); }

    .settings-home__open {
      min-block-size: calc(93 * var(--u));
      padding: calc(10 * var(--u)) calc(14 * var(--u)) calc(10 * var(--u)) calc(18 * var(--u));
      font-size: calc(16 * var(--t));
    }

    .settings-home__line:first-child .settings-home__open {
      min-block-size: calc(72 * var(--u));
      padding-block: calc(6 * var(--u));
    }

    .settings-home__name {
      font-size: calc(20 * var(--t));
    }
  }
}
</style>
