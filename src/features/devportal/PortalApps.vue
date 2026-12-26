<script setup lang="ts">
/**
 * Apps: a grid of tiles, each the whole way into its app. An app without
 * an icon gets its initials on a tone picked from its ID, so it keeps its
 * colour. With no app yet, the empty state is the way to make the first.
 */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, apps as appsIcon, menuBook } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { USER_BUCKET_KEYS, type DevApp } from "./types";

defineProps<{ apps: readonly DevApp[] }>();
const emit = defineEmits<{ create: []; open: [id: string]; docs: [] }>();
const { t } = useI18n();
</script>

<template>
  <div class="portal-page" data-portal="apps">
    <header class="portal-page__bar">
      <h1 class="portal-page__title">{{ t("dev.apps.title") }}</h1>
      <Button v-if="apps.length" :icon="add" @click="emit('create')">{{ t("dev.apps.new") }}</Button>
    </header>
    <ul v-if="apps.length" class="portal-grid">
      <li v-for="app in apps" :key="app.id">
        <button type="button" class="portal-tile m3-interactive m3-ring" :data-app="app.id" @click="emit('open', app.id)">
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <Avatar :name="app.name" :src="app.iconSrc" :accent="accentFor(app.id)" size="lg" square />
          <span class="portal-tile__name m3-ellipsis">{{ app.name }}</span>
          <span class="portal-tile__id">…{{ app.clientId.slice(-6) }}</span>
          <span class="portal-tile__chips">
            <span v-if="app.signIn" class="portal-chip">{{ t("dev.tabs.signin") }}</span>
            <span v-if="app.bot" class="portal-chip">{{ t("dev.tabs.bot") }}</span>
          </span>
          <span class="portal-tile__users">{{ t(`dev.users.${USER_BUCKET_KEYS[app.users]}`) }}</span>
        </button>
      </li>
    </ul>
    <div v-else class="portal-empty" data-empty="apps">
      <MaterialSymbol class="m3-icon portal-empty__mark" :icon="appsIcon" />
      <h2 class="portal-empty__title">{{ t("dev.apps.emptyTitle") }}</h2>
      <p class="portal-empty__body">{{ t("dev.apps.emptyBody") }}</p>
      <div class="portal-empty__actions">
        <Button :icon="add" @click="emit('create')">{{ t("dev.apps.emptyCreate") }}</Button>
        <Button variant="text" :icon="menuBook" @click="emit('docs')">{{ t("dev.home.guide") }}</Button>
      </div>
    </div>
    <p v-if="apps.length" class="portal-page__note">{{ t("dev.apps.usersNote") }}</p>
  </div>
</template>

<style>
@layer components {
  .portal-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--s-64) * 3.5)), 1fr));
    gap: var(--s-16);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .portal-tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-4);
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    padding: var(--s-16);
    border: 0;
    border-radius: var(--r-large);
    background-color: var(--c-surface-container);
    color: var(--c-on-surface);
    font: var(--t-body-medium);
    text-align: start;
  }

  .portal-tile > .avatar {
    margin-block-end: var(--s-12);
  }

  .portal-tile__name {
    max-inline-size: 100%;
    font: var(--t-title-medium);
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .portal-tile__id,
  .portal-tile__users {
    color: var(--c-on-surface-variant);
    font-variant-numeric: tabular-nums;
  }

  .portal-tile__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-4);
    min-block-size: var(--s-24);
    margin-block: var(--s-8) var(--s-4);
  }

  .portal-chip {
    padding: var(--s-2) var(--s-8);
    border-radius: var(--r-small);
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
    font: var(--t-label-medium);
  }

  @media (width < 600px) {
    .portal-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--s-12);
    }
  }
}
</style>
