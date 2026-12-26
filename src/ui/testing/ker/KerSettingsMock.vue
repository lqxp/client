<script setup lang="ts">
/**
 * A Kêr's settings with fixture data: the section list, and
 * the overview page with roles and their colours, rooms and invites. On a
 * phone the overview is a pushed page. Development only.
 */
import { ref } from "vue";
import AppFrame from "@/shell/AppFrame.vue";
import SettingsPane from "@/features/settings/SettingsPane.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Switch from "@/ui/m3/Switch.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, arrowBack, chevronRight, contentCopy, groupAdd, link } from "@/ui/icons/symbols";
import KerIcon from "./KerIcon.vue";
import "./ker.css";
import bannerUrl from "./banner-korriganed.svg?url";
import { HOME, KER_BAR, KER_NAV, KER_TEXT, ROLES, SETTINGS, roleTone } from "./kerFixtures";

const destination = ref("ker");
const approval = ref(true);

function roleStyle(name: string): Record<string, string> {
  const t = roleTone(name);
  return t ? { "--ker-role-light": t.light, "--ker-role-dark": t.dark } : {};
}
</script>

<template>
  <div class="ker-mock ker-mock--tall">
    <AppFrame v-model="destination" :items="KER_NAV" :bar-items="KER_BAR" :text="KER_TEXT" :list-label="SETTINGS.title" :detail-label="SETTINGS.sections[0] ?? ''" :detail-open="true">
      <template #list>
        <div class="ker-sections">
          <div class="ker-banner ker-banner--list"><img :src="bannerUrl" alt="" /></div>
          <header class="ker-sections__head">
            <span class="ker-sections__icon"><KerIcon :art="HOME.ker.art" /></span>
            <h1 class="ker-sections__title m3-ellipsis">{{ SETTINGS.title }}</h1>
          </header>
          <List segmented :label="SETTINGS.title">
            <ListItem v-for="(s, i) in SETTINGS.sections" :key="s" :headline="s" :selected="i === 0" interactive />
          </List>
        </div>
      </template>

      <template #detail>
        <SettingsPane>
          <div class="settings-pane__body is-wide">
            <div class="settings-pane__head">
              <IconButton class="ker-settings__back" :icon="arrowBack" :label="SETTINGS.back" />
              <h2 class="settings-pane__title ker-settings__title">{{ SETTINGS.sections[0] }}</h2>
            </div>

            <div class="ker-settings__cols">
            <section class="settings-block" aria-labelledby="ker-roles">
              <div class="ker-settings__row">
                <h3 id="ker-roles" class="ker-settings__h">{{ SETTINGS.roles.title }}</h3>
                <Button variant="tonal" size="s" :icon="add">{{ SETTINGS.roles.add }}</Button>
              </div>
              <ul class="ker-roles">
                <li v-for="r in ROLES" :key="r.name" class="ker-roles__item">
                  <button type="button" class="ker-roles__row m3-interactive m3-ring-in">
                    <span :class="['ker-roles__swatch', { 'is-none': !r.colour }]" :style="r.colour ? { backgroundColor: r.colour } : {}" aria-hidden="true"></span>
                    <span class="ker-roles__text">
                      <span class="ker-role ker-roles__name" :style="roleStyle(r.name)">{{ r.name }}</span>
                      <span class="ker-roles__note m3-ellipsis">{{ r.note }}</span>
                    </span>
                    <span class="ker-roles__count">{{ SETTINGS.roles.people(r.members) }}</span>
                    <MaterialSymbol class="m3-icon ker-roles__chevron" :icon="chevronRight" />
                  </button>
                </li>
              </ul>
              <p class="settings-block__hint">{{ SETTINGS.roles.hoisted }}: Penn-bras, Gward, Penn-strollad.</p>
            </section>

            <div class="ker-settings__col">
            <section class="settings-block" aria-labelledby="ker-rooms">
              <div class="ker-settings__row">
                <h3 id="ker-rooms" class="ker-settings__h">{{ SETTINGS.rooms.title }}</h3>
                <Button variant="tonal" size="s" :icon="add">{{ SETTINGS.rooms.add }}</Button>
              </div>
              <p class="settings-block__hint">{{ SETTINGS.rooms.summary }}. {{ SETTINGS.rooms.admins }}</p>
              <List segmented in-pane :label="SETTINGS.rooms.title">
                <ListItem v-for="c in SETTINGS.rooms.rows" :key="c.name" :headline="c.name" :supporting="c.rooms" :icon="c.icon" interactive chevron />
              </List>
            </section>

            <section class="settings-block" aria-labelledby="ker-invites">
              <h3 id="ker-invites" class="ker-settings__h">{{ SETTINGS.invites.title }}</h3>
              <List segmented in-pane :label="SETTINGS.invites.title">
                <ListItem :headline="SETTINGS.invites.approval" :supporting="SETTINGS.invites.approvalDetail">
                  <template #trailing><Switch v-model="approval" name="approval"><span class="m3-visually-hidden">{{ SETTINGS.invites.approval }}</span></Switch></template>
                </ListItem>
                <ListItem :headline="SETTINGS.invites.waiting" :supporting="SETTINGS.invites.waitingDetail" :icon="groupAdd" tone="warning">
                  <template #trailing><Button variant="filled" size="s">{{ SETTINGS.invites.approveAll }}</Button></template>
                </ListItem>
                <ListItem v-for="l in SETTINGS.invites.links" :key="l.name" :headline="l.name" :supporting="l.detail" :icon="link" tone="primary">
                  <template #trailing><IconButton :icon="contentCopy" :label="`${SETTINGS.invites.copy}: ${l.name}`" /></template>
                </ListItem>
              </List>
            </section>
            </div>
            </div>
          </div>
        </SettingsPane>
      </template>
    </AppFrame>
  </div>
</template>

<style>
@layer components {
  .ker-sections {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 0 var(--s-8) var(--s-16);
  }

  .ker-sections__head {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: var(--s-12);
    padding: var(--s-4) var(--s-8) var(--s-16);
  }

  .ker-sections__icon {
    flex: none;
    inline-size: var(--avatar-size-l);
    block-size: var(--avatar-size-l);
    margin-block-start: calc(-1 * var(--s-40));
    overflow: hidden;
    border-radius: var(--r-medium);
  }

  .ker-sections__title {
    margin: 0;
    font: var(--t-title-large);
  }

  .ker-settings__title {
    flex: 1 1 auto;
  }

  .ker-settings__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-12);
  }

  .ker-settings__h {
    margin: 0;
    font: var(--t-title-medium);
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .ker-settings__cols,
  .ker-settings__col {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    gap: var(--s-24);
  }

  .ker-roles {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ker-roles__row {
    display: flex;
    align-items: center;
    gap: var(--s-16);
    inline-size: 100%;
    min-block-size: var(--list-two-line);
    padding: var(--s-8) var(--s-16);
    border: 0;
    border-radius: var(--r-extra-small);
    background-color: var(--c-surface-container);
    color: var(--c-on-surface);
    text-align: start;
  }

  .ker-roles__item:first-child > .ker-roles__row {
    border-start-start-radius: var(--r-large);
    border-start-end-radius: var(--r-large);
  }

  .ker-roles__item:last-child > .ker-roles__row {
    border-end-start-radius: var(--r-large);
    border-end-end-radius: var(--r-large);
  }

  .ker-roles__swatch {
    flex: none;
    inline-size: var(--s-20);
    block-size: var(--s-20);
    border-radius: var(--r-full);
  }

  .ker-roles__swatch.is-none {
    border: var(--s-2) solid var(--c-outline);
  }

  .ker-roles__text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-inline-size: 0;
  }

  .ker-roles__name {
    font: var(--t-body-large);
    font-weight: var(--t-body-medium-weight-emphasized);
  }

  .ker-roles__note {
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .ker-roles__count {
    flex: none;
    color: var(--c-on-surface-variant);
    font: var(--t-label-medium);
  }

  .ker-roles__chevron {
    flex: none;
    color: var(--c-on-surface-variant);
  }

  @media (width >= 840px) {
    .ker-settings__back {
      display: none;
    }
  }

  @media (width >= 1200px) {
    .ker-settings__cols {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--s-32);
    }
  }
}
</style>
