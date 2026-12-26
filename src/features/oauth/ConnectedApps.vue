<script setup lang="ts">
/**
 * Settings → Connected apps: every app this account signed in to, what it
 * received, and a way to cut it off. The server keeps only the day an app
 * was connected and the week it was last used, so that is all we show.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { apps as appsIcon } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { dateFormat, relativeTimeFormat } from "@/utils/intl";
import type { ConnectedApp } from "./types";

const props = withDefaults(defineProps<{ apps: readonly ConnectedApp[]; nowMs: number; confirming?: string | null; busy?: boolean }>(), { confirming: null, busy: false });
const emit = defineEmits<{ revoke: [id: string] }>();
const { t, locale } = useI18n();

const DAY_MS = 86_400_000;
const asking = ref<string | null>(props.confirming);
const target = computed(() => props.apps.find((a) => a.id === asking.value) ?? null);

function has(app: ConnectedApp): string {
  return app.claims.map((c) => t(`oauth.has.${c}`)).join(", ");
}

function when(app: ConnectedApp): string {
  const day = dateFormat(locale.value, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(app.createdDay * DAY_MS);
  const weeks = Math.floor(props.nowMs / (7 * DAY_MS)) - app.lastUsedWeek;
  const used = relativeTimeFormat(locale.value, { numeric: "auto" }).format(-Math.max(0, weeks), "week");
  return t("oauth.apps.when", { day, used });
}

function confirm(): void {
  if (asking.value) emit("revoke", asking.value);
  asking.value = null;
}
</script>

<template>
  <div class="settings-pane__body" data-connected-apps>
    <div class="settings-pane__head">
      <h2 class="settings-pane__title">{{ t("oauth.apps.title") }}</h2>
    </div>
    <p class="settings-block__hint">{{ t("oauth.apps.intro") }}</p>
    <List v-if="props.apps.length" segmented in-pane :label="t('oauth.apps.title')">
      <ListItem v-for="app in props.apps" :key="app.id" :headline="app.name" :supporting="`${has(app)}\n${when(app)}`" class="connected-app" :data-app="app.id">
        <template #leading><Avatar :name="app.name" :accent="accentFor(app.name)" size="row" square /></template>
        <template #trailing>
          <Button variant="text" :disabled="props.busy" :aria-label="t('oauth.apps.revokeNamed', { app: app.name })" @click="asking = app.id">{{ t("oauth.apps.revoke") }}</Button>
        </template>
      </ListItem>
    </List>
    <p v-else class="connected-apps__empty"><MaterialSymbol class="m3-icon" :icon="appsIcon" />{{ t("oauth.apps.empty") }}</p>

    <Sheet :open="target !== null" :title="t('oauth.apps.confirmTitle', { app: target?.name ?? '' })" role="alertdialog" @close="asking = null">
      <p class="connected-apps__confirm">{{ t("oauth.apps.confirmBody", { app: target?.name ?? "" }) }}</p>
      <template #actions>
        <Button variant="text" @click="asking = null">{{ t("oauth.cancel") }}</Button>
        <Button variant="danger" @click="confirm">{{ t("oauth.apps.revoke") }}</Button>
      </template>
    </Sheet>
  </div>
</template>

<style>
@layer components {
  /* Two facts on two lines, never cut: each may wrap on a phone. */
  .connected-app .m3-list-item__supporting {
    display: block;
    white-space: pre-line;
  }

  .connected-apps__empty {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .connected-apps__confirm {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }
}
</style>
