<script setup lang="ts">
/**
 * The Kêr destination with fixture data: from 600 px the Kêr
 * strip beside the Kêr home, and the announcements room in the detail pane;
 * on a phone the Kêr home alone. Development only.
 */
import { reactive, ref } from "vue";
import AppFrame from "@/shell/AppFrame.vue";
import Avatar from "@/ui/Avatar.vue";
import Badge from "@/ui/m3/Badge.vue";
import Chip from "@/ui/m3/Chip.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, campaign, keep, keyboardArrowDown, moreVert, personAdd } from "@/ui/icons/symbols";
import KerIcon from "./KerIcon.vue";
import "./ker.css";
import bannerUrl from "./banner-korriganed.svg?url";
import { ANNOUNCEMENTS, HOME, KER_BAR, KER_NAV, KER_TEXT, MY_KERS, ROOM_ICON, roleTone, type KerSummary } from "./kerFixtures";

const destination = ref("ker");
const picks = reactive(HOME.picks.options.map((o) => ({ ...o })));
const open = reactive(HOME.categories.map((c) => c.open));

function stripLabel(k: KerSummary): string {
  if (k.mentions) return `${k.name}, ${k.mentions} mentions`;
  return k.unread ? `${k.name}, unread` : k.name;
}
function roleStyle(role: string | undefined): Record<string, string> {
  const t = role ? roleTone(role) : null;
  return t ? { "--ker-role-light": t.light, "--ker-role-dark": t.dark } : {};
}
</script>

<template>
  <div class="ker-mock ker-mock--tall">
    <AppFrame v-model="destination" class="ker-mock__frame" :items="KER_NAV" :bar-items="KER_BAR" :text="KER_TEXT" :list-label="HOME.ker.name" :detail-label="ANNOUNCEMENTS.title" :detail-open="false">
      <template #list>
        <div class="ker-split">
          <nav class="ker-strip" :aria-label="HOME.strip">
            <ul class="ker-strip__list">
              <li v-for="k in MY_KERS" :key="k.id" class="ker-strip__entry">
                <span v-if="k.id === HOME.ker.id" class="ker-strip__pill" aria-hidden="true"></span>
                <button type="button" :class="['ker-strip__item', 'm3-interactive', 'm3-ring', { 'is-selected': k.id === HOME.ker.id }]" :aria-label="stripLabel(k)" :aria-current="k.id === HOME.ker.id ? 'page' : undefined">
                  <KerIcon :art="k.art" />
                </button>
                <Badge v-if="k.mentions" class="ker-strip__badge" :count="k.mentions" />
                <Badge v-else-if="k.unread" class="ker-strip__badge ker-strip__badge--dot" />
              </li>
            </ul>
            <IconButton :icon="add" :label="HOME.add" variant="tonal" />
          </nav>

          <div class="ker-home">
            <div class="ker-banner"><img :src="bannerUrl" alt="" /></div>
            <header class="ker-home__head">
              <span class="ker-home__icon"><KerIcon :art="HOME.ker.art" /></span>
              <div class="ker-home__who">
                <h1 class="ker-home__title m3-ellipsis">{{ HOME.ker.name }}</h1>
                <p class="ker-home__bucket">{{ HOME.bucket }}</p>
              </div>
              <IconButton :icon="personAdd" :label="HOME.invite" variant="tonal" />
              <IconButton :icon="moreVert" :label="HOME.more" />
            </header>

            <section class="ker-card ker-card--pinned" :aria-label="HOME.pinned.where">
              <p class="ker-card__over"><MaterialSymbol class="m3-icon" :icon="keep" />{{ HOME.pinned.where }}</p>
              <p class="ker-card__text">{{ HOME.pinned.text }}</p>
              <p class="ker-card__meta">{{ HOME.pinned.readBy }}</p>
            </section>

            <div class="ker-cats">
              <section v-for="(cat, ci) in HOME.categories" :key="cat.name" class="ker-cat">
                <h2 class="ker-cat__head">
                  <button type="button" class="ker-cat__toggle m3-interactive m3-ring" :aria-expanded="open[ci]" @click="open[ci] = !open[ci]">
                    <MaterialSymbol :class="['m3-icon', 'ker-cat__chevron', { 'is-closed': !open[ci] }]" :icon="keyboardArrowDown" />
                    {{ cat.name }}
                  </button>
                </h2>
                <ul v-if="open[ci]" class="ker-cat__rooms">
                  <li v-for="room in cat.rooms" :key="room.name">
                    <button type="button" :class="['ker-room', 'm3-interactive', 'm3-ring-in', { 'is-selected': room.selected, 'is-unread': room.unread || room.dot }]" :aria-current="room.selected ? 'page' : undefined">
                      <MaterialSymbol class="m3-icon" :icon="ROOM_ICON[room.kind]" />
                      <span class="ker-room__name m3-ellipsis">{{ room.name }}</span>
                      <span v-if="room.detail" class="ker-room__detail m3-ellipsis">{{ room.detail }}</span>
                      <Badge v-if="room.unread" :count="room.unread" />
                      <span v-if="room.unread" class="m3-visually-hidden">{{ room.unread }} unread</span>
                      <Badge v-else-if="room.dot" />
                    </button>
                    <ul v-if="room.people" class="ker-room__people" :aria-label="`In ${room.name}`">
                      <li v-for="p in room.people.slice(0, 6)" :key="p.name" :class="['ker-room__face', { 'is-speaking': p.speaking }]" :title="p.name">
                        <Avatar :name="p.name" :accent="p.accent" size="sm" />
                        <span class="m3-visually-hidden">{{ p.name }}{{ p.speaking ? ", speaking" : "" }}</span>
                      </li>
                      <li v-if="room.people.length > 6" class="ker-room__more">+{{ room.people.length - 6 }}</li>
                    </ul>
                  </li>
                </ul>
              </section>
            </div>

            <section class="ker-card ker-card--picks" :aria-labelledby="'ker-picks'">
              <h2 id="ker-picks" class="ker-card__title">{{ HOME.picks.title }}</h2>
              <p class="ker-card__meta">{{ HOME.picks.body }}</p>
              <div class="ker-card__chips">
                <Chip v-for="o in picks" :key="o.label" v-model:selected="o.on" kind="filter">{{ o.label }}</Chip>
              </div>
            </section>
          </div>
        </div>
      </template>

      <template #detail>
        <div class="ker-room-view">
          <header class="ker-room-view__head">
            <span class="ker-room-view__mark"><MaterialSymbol class="m3-icon" :icon="campaign" /></span>
            <div class="ker-room-view__titles">
              <h2 class="ker-room-view__title">{{ ANNOUNCEMENTS.title }}</h2>
              <p class="ker-room-view__sub">{{ ANNOUNCEMENTS.subtitle }}</p>
            </div>
          </header>
          <div class="ker-room-view__posts">
            <article v-for="post in ANNOUNCEMENTS.posts" :key="post.time" class="ker-post">
              <header class="ker-post__head">
                <Avatar :name="post.author.name" :accent="post.author.accent" size="md" />
                <span class="ker-role ker-post__name" :style="roleStyle(post.author.role)">{{ post.author.name }}</span>
                <span class="ker-post__time">{{ post.time }}</span>
                <span v-if="post.pinned" class="ker-post__pin"><MaterialSymbol class="m3-icon" :icon="keep" />{{ ANNOUNCEMENTS.pinnedLabel }}</span>
              </header>
              <p class="ker-post__text">{{ post.text }}</p>
              <p class="ker-post__read">{{ post.readBy }}<span class="ker-post__foot">{{ ANNOUNCEMENTS.footnote }}</span></p>
            </article>
          </div>
          <p class="ker-room-view__closed">{{ ANNOUNCEMENTS.closed }}</p>
        </div>
      </template>
    </AppFrame>
  </div>
</template>

<style>
@layer components {
  .ker-split {
    display: flex;
    flex: 1 1 auto;
    min-block-size: 0;
  }

  .ker-strip {
    display: none;
  }

  .ker-home {
    flex: 1 1 auto;
    min-inline-size: 0;
    overflow-y: auto;
    padding-block-end: var(--s-24);
  }

  .ker-home__head {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: var(--s-8);
    padding: 0 var(--s-8) var(--s-12) var(--s-16);
  }

  .ker-home__icon {
    flex: none;
    inline-size: 64px;
    block-size: 64px;
    margin-block-start: calc(-1 * var(--s-48));
    overflow: hidden;
    border: var(--s-4) solid var(--c-surface);
    border-radius: var(--r-large);
  }

  .ker-home__who {
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  .ker-home__title {
    margin: 0;
    font: var(--t-title-large);
  }

  .ker-home__bucket {
    margin: 0;
    white-space: nowrap;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .ker-card {
    margin: var(--s-4) var(--s-16) var(--s-12);
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container-high);
    color: var(--c-on-surface);
  }

  .ker-card--pinned {
    background-color: var(--c-tertiary-container);
    color: var(--c-on-tertiary-container);
  }

  .ker-card__over {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    margin: 0;
    font: var(--t-label-medium);
    font-weight: var(--t-label-medium-weight-emphasized);
    --_icon: var(--s-16);
  }

  .ker-card__text {
    margin: var(--s-4) 0;
    font: var(--t-body-medium);
  }

  .ker-card__meta {
    margin: 0;
    font: var(--t-label-medium);
  }

  .ker-card--picks .ker-card__meta {
    color: var(--c-on-surface-variant);
  }

  .ker-card__title {
    margin: 0;
    font: var(--t-title-small);
    font-weight: var(--t-title-small-weight-emphasized);
  }

  .ker-card__chips {
    display: flex;
    margin-block-start: var(--s-4);
    flex-wrap: wrap;
    column-gap: var(--s-8);
  }

  .ker-cats {
    padding-inline: var(--s-8);
  }

  .ker-cat__head {
    margin: 0;
  }

  .ker-cat__toggle {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    inline-size: 100%;
    min-block-size: var(--target-min);
    padding: 0 var(--s-8);
    border: 0;
    border-radius: var(--r-full);
    background: none;
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
    font-weight: var(--t-label-large-weight-emphasized);
    text-align: start;
    --_icon: var(--s-20);
  }

  .ker-cat__chevron.is-closed {
    rotate: -90deg;
  }

  .ker-cat__rooms,
  .ker-room__people,
  .ker-strip__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ker-room {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    inline-size: 100%;
    min-block-size: var(--target-min);
    padding: 0 var(--s-12) 0 var(--s-16);
    border: 0;
    border-radius: var(--r-full);
    background: none;
    color: var(--c-on-surface-variant);
    font: var(--t-body-large);
    text-align: start;
    --_icon: var(--s-20);
  }

  .ker-room.is-unread {
    color: var(--c-on-surface);
    font-weight: var(--t-body-medium-weight-emphasized);
  }

  .ker-room.is-selected {
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
  }

  .ker-room__name {
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  .ker-room__detail {
    flex: 0 1 auto;
    min-inline-size: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-label-medium);
  }

  .ker-room__people {
    display: flex;
    align-items: center;
    gap: var(--s-8);
    padding: var(--s-4) var(--s-8) var(--s-8) var(--s-48);
  }

  .ker-room__more {
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .ker-room__face {
    display: flex;
    border-radius: var(--r-full);
    outline: var(--s-2) solid transparent;
    outline-offset: var(--s-2);
  }

  .ker-room__face.is-speaking {
    outline-color: var(--c-success);
  }

  .ker-room-view {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
  }

  .ker-room-view__head {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    padding: var(--s-16) var(--s-24);
  }

  .ker-room-view__mark {
    display: grid;
    place-items: center;
    inline-size: var(--avatar-size-m);
    block-size: var(--avatar-size-m);
    border-radius: var(--r-medium);
    background-color: var(--c-primary-container);
    color: var(--c-on-primary-container);
  }

  .ker-room-view__title {
    margin: 0;
    font: var(--t-title-large);
  }

  .ker-room-view__sub,
  .ker-room-view__closed {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .ker-room-view__posts {
    display: grid;
    flex: 1 1 auto;
    align-content: start;
    gap: var(--s-16);
    overflow-y: auto;
    padding: 0 var(--s-24) var(--s-16);
  }

  .ker-room-view__closed {
    padding: var(--s-16) var(--s-24);
    border-block-start: 1px solid var(--c-outline-variant);
  }

  .ker-post {
    max-inline-size: 720px;
    padding: var(--s-16) var(--s-20);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container);
  }

  .ker-post__head {
    display: flex;
    align-items: center;
    gap: var(--s-12);
  }

  .ker-post__name {
    font: var(--t-title-small);
    font-weight: var(--t-title-small-weight-emphasized);
  }

  .ker-post__time {
    color: var(--c-on-surface-variant);
    font: var(--t-label-medium);
  }

  .ker-post__pin {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    margin-inline-start: auto;
    padding: var(--s-2) var(--s-8);
    border-radius: var(--r-small);
    background-color: var(--c-tertiary-container);
    color: var(--c-on-tertiary-container);
    font: var(--t-label-medium);
    --_icon: var(--s-16);
  }

  .ker-post__text {
    margin: var(--s-12) 0;
    font: var(--t-body-large);
  }

  .ker-post__read {
    display: flex;
    flex-wrap: wrap;
    column-gap: var(--s-12);
    margin: 0;
    font: var(--t-label-large);
  }

  .ker-post__foot {
    color: var(--c-on-surface-variant);
    font: var(--t-label-medium);
  }

  @media (width >= 600px) {
    .ker-strip {
      display: flex;
      flex: none;
      flex-direction: column;
      align-items: center;
      gap: var(--s-8);
      inline-size: 72px;
      overflow-y: auto;
    }

    .ker-strip__list {
      display: grid;
      gap: var(--s-8);
    }

    .ker-strip__entry {
      position: relative;
      display: grid;
      place-items: center;
      inline-size: 72px;
    }

    .ker-strip__item {
      inline-size: var(--avatar-size-row);
      block-size: var(--avatar-size-row);
      padding: 0;
      overflow: hidden;
      border: 0;
      border-radius: var(--r-full);
    }

    .ker-strip__item.is-selected {
      border-radius: var(--r-large);
    }

    .ker-strip__pill {
      position: absolute;
      inset-block: var(--s-8);
      inset-inline-start: 0;
      inline-size: var(--s-4);
      border-start-end-radius: var(--r-full);
      border-end-end-radius: var(--r-full);
      background-color: var(--c-primary);
    }

    .ker-strip__badge {
      position: absolute;
      inset-block-start: 0;
      inset-inline-end: var(--s-8);
    }

    .ker-strip__badge--dot {
      inset-block-start: var(--s-2);
      inset-inline-end: var(--s-12);
    }

    .ker-home {
      border-radius: var(--r-extra-large) var(--r-extra-large) 0 0;
      background-color: var(--c-surface);
    }
  }

  /* Pointer windows: denser rows and a lower banner, so the whole home fits one screen. */
  @media (width >= 840px) {
    .ker-card--pinned {
      display: none;
    }

    .ker-room,
    .ker-cat__toggle {
      min-block-size: var(--s-40);
    }

    .ker-mock__frame {
      --chat-list: 440px;
    }
  }
}
</style>
