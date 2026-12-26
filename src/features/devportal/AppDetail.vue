<script setup lang="ts">
/**
 * One app: a header that stays on every tab (icon, name, client ID with a
 * copy button, a way back to the apps), then the tabs General, Sign-in,
 * Bot, Keys and Danger zone. Each tab is one column of sections.
 */
import { computed, ref } from "vue";
import { useCopy } from "@/composables/useCopy";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { arrowBack, check, contentCopy } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import AppBotTab from "./AppBotTab.vue";
import AppDanger from "./AppDanger.vue";
import AppGeneral from "./AppGeneral.vue";
import AppKeys from "./AppKeys.vue";
import AppSignIn from "./AppSignIn.vue";
import PortalTabs from "./PortalTabs.vue";
import { APP_TABS, type AppKey, type AppTab, type DevApp, type Grace } from "./types";

const props = withDefaults(
  defineProps<{ app: DevApp; issuer: string; tab?: AppTab; confirming?: "delete" | "rotate" | null; rotating?: AppKey | null; nowDay: number }>(),
  { tab: "general", confirming: null, rotating: null },
);
const emit = defineEmits<{ back: []; invite: []; addBot: []; delete: []; rotate: [id: string, grace: Grace] }>();
const { t } = useI18n();
const { copied, copy } = useCopy();
const tab = ref<AppTab>(props.tab);
const tabs = computed(() => APP_TABS.map((id) => ({ id, label: t(`dev.tabs.${id}`) })));
</script>

<template>
  <div class="portal-page app-detail" data-portal="app">
    <Button class="app-detail__back" variant="text" :icon="arrowBack" @click="emit('back')">{{ t("dev.apps.title") }}</Button>
    <header class="app-detail__head">
      <Avatar :name="app.name" :src="app.iconSrc" :accent="accentFor(app.id)" size="lg" square />
      <div class="app-detail__who">
        <h1 class="portal-page__title">{{ app.name }}</h1>
        <span class="app-detail__id">
          <span class="m3-visually-hidden">{{ t("dev.general.clientId") }}</span>
          <code>{{ app.clientId }}</code>
          <IconButton :icon="copied ? check : contentCopy" :label="t('secrets.copy', { field: t('dev.general.clientId') })" @click="copy(app.clientId)" />
        </span>
      </div>
    </header>
    <PortalTabs v-model="tab" :tabs="tabs" :label="app.name" danger="danger">
      <AppGeneral v-if="tab === 'general'" :app="app" />
      <AppSignIn v-else-if="tab === 'signin'" :app="app" :issuer="issuer" />
      <AppBotTab v-else-if="tab === 'bot'" :app="app" @add-bot="emit('addBot')" @invite="emit('invite')" />
      <AppKeys v-else-if="tab === 'keys'" :app="app" :issuer="issuer" :now-day="nowDay" :rotating="rotating ?? null" @rotate="(id, grace) => emit('rotate', id, grace)" />
      <AppDanger v-else :app="app" :confirming="confirming === 'delete'" @delete="emit('delete')" />
    </PortalTabs>
  </div>
</template>

<style>
@layer components {
  .app-detail__back {
    align-self: flex-start;
    margin-block-end: calc(-1 * var(--s-16));
    margin-inline-start: calc(-1 * var(--s-12));
  }

  .app-detail__head {
    display: flex;
    align-items: center;
    gap: var(--s-16);
  }

  .app-detail__who {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    min-inline-size: 0;
  }

  .app-detail__id {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .app-detail__id code {
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--code-tracking);
  }
}
</style>
