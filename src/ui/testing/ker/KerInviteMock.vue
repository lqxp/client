<script setup lang="ts">
/**
 * A Kêr invite opened from a link: the preview as a
 * bottom sheet at every width, centred over the content, above the Kêr list.
 * Development only.
 */
import { ref } from "vue";
import AppFrame from "@/shell/AppFrame.vue";
import EmptyPane from "@/shell/EmptyPane.vue";
import Badge from "@/ui/m3/Badge.vue";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { openInNew } from "@/ui/icons/symbols";
import KerIcon from "./KerIcon.vue";
import "./ker.css";
import bannerUrl from "./banner-aod.svg?url";
import sealUrl from "./ker-verified.svg?url";
import { INVITE, KER_BAR, KER_NAV, KER_TEXT, MY_KERS, kerSymbol } from "./kerFixtures";

const destination = ref("ker");
const open = ref(true);
</script>

<template>
  <div class="ker-mock">
    <AppFrame v-model="destination" :items="KER_NAV" :bar-items="KER_BAR" :text="KER_TEXT" :list-label="INVITE.listTitle" :detail-label="INVITE.listTitle" :detail-open="false">
      <template #list>
        <div class="ker-list">
          <h1 class="ker-list__title">{{ INVITE.listTitle }}</h1>
          <ul class="ker-list__rows">
            <li v-for="k in MY_KERS" :key="k.id">
              <button type="button" class="ker-list__row m3-interactive m3-ring-in">
                <span class="ker-list__icon"><KerIcon :art="k.art" /></span>
                <span class="ker-list__name m3-ellipsis">{{ k.name }}</span>
                <span v-if="k.voice" class="ker-list__voice">{{ INVITE.voice(k.voice) }}</span>
                <Badge v-if="k.mentions" :count="k.mentions" />
                <Badge v-else-if="k.unread" />
              </button>
            </li>
          </ul>
        </div>
      </template>
      <template #detail>
        <EmptyPane :icon="kerSymbol" :title="INVITE.empty" />
      </template>
    </AppFrame>

    <Sheet :open="open" :title="INVITE.sheet" @close="open = false">
      <div class="ker-invite">
        <div class="ker-banner ker-banner--sheet"><img :src="bannerUrl" alt="" /></div>
        <div class="ker-invite__head">
          <span class="ker-invite__icon"><KerIcon :art="INVITE.ker.art" /></span>
          <div class="ker-invite__who">
            <p class="ker-invite__name">
              <span class="m3-ellipsis">{{ INVITE.ker.name }}</span>
              <img class="ker-invite__seal" :src="sealUrl" :alt="INVITE.seal" :title="INVITE.seal" width="24" height="24" />
            </p>
            <p class="ker-invite__bucket">{{ INVITE.bucket }}</p>
          </div>
        </div>
        <p class="ker-invite__text">{{ INVITE.description }}</p>
        <h3 class="ker-invite__label">{{ INVITE.rulesTitle }}</h3>
        <ol class="ker-invite__rules">
          <li v-for="rule in INVITE.rules" :key="rule">{{ rule }}</li>
        </ol>
        <Button variant="text" size="s">{{ INVITE.allRules }}</Button>
        <div class="ker-invite__hint">
          <p>{{ INVITE.hint }}</p>
          <Button variant="outlined" size="s" :icon="openInNew">{{ INVITE.openApp }}</Button>
        </div>
      </div>
      <template #actions>
        <Button variant="text">{{ INVITE.getApp }}</Button>
        <Button variant="filled">{{ INVITE.join }}</Button>
      </template>
    </Sheet>
  </div>
</template>

<style>
@layer components {
  .ker-list {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 0 var(--s-8) var(--s-16);
  }

  .ker-list__title {
    margin: 0;
    padding: var(--s-4) var(--s-8) var(--s-12);
    font: var(--t-headline-small);
  }

  .ker-list__rows {
    display: grid;
    gap: var(--s-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ker-list__row {
    display: flex;
    align-items: center;
    gap: var(--s-16);
    inline-size: 100%;
    padding: var(--s-8);
    border: 0;
    border-radius: var(--r-large);
    background: none;
    color: var(--c-on-surface);
    font: var(--t-body-large);
    text-align: start;
  }

  .ker-list__icon {
    flex: none;
    inline-size: var(--avatar-size-l);
    block-size: var(--avatar-size-l);
    overflow: hidden;
    border-radius: var(--r-large);
  }

  .ker-list__name {
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  .ker-list__voice {
    padding: var(--s-2) var(--s-8);
    border-radius: var(--r-small);
    background-color: var(--c-success-container);
    color: var(--c-on-success-container);
    font: var(--t-label-medium);
  }

  .ker-invite__head {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: var(--s-12);
    padding-inline-start: var(--s-12);
  }

  .ker-invite__icon {
    flex: none;
    inline-size: 72px;
    block-size: 72px;
    margin-block-start: calc(-1 * var(--s-48));
    overflow: hidden;
    border: var(--s-4) solid var(--c-surface-container-high);
    border-radius: var(--r-extra-large);
  }

  .m3-sheet .ker-invite__icon {
    border-color: var(--c-surface-container-low);
  }

  .ker-invite__who {
    min-inline-size: 0;
    padding-block-start: var(--s-8);
  }

  .ker-invite__name {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    margin: 0;
    font: var(--t-title-large);
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .ker-invite__seal {
    flex: none;
  }

  .ker-invite__bucket {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .ker-invite__text {
    margin: var(--s-16) 0;
    font: var(--t-body-large);
  }

  .ker-invite__label {
    margin: 0;
    font: var(--t-title-small);
    font-weight: var(--t-title-small-weight-emphasized);
  }

  .ker-invite__rules {
    display: grid;
    gap: var(--s-4);
    margin: var(--s-8) 0 0;
    padding-inline-start: var(--s-20);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .ker-invite__hint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-8) var(--s-12);
    margin-block-start: var(--s-16);
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-medium);
    background-color: var(--c-surface-container-highest);
    font: var(--t-body-medium);
  }

  .ker-invite__hint p {
    margin: 0;
  }
}
</style>
