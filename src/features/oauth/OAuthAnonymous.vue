<script setup lang="ts">
/**
 * Anonymous sign-in: the app learns only that a
 * real QxChat account in good standing is there, through a token it cannot
 * link to the account, to the next sign-in or to other apps.
 */
import { useI18n } from "@/composables/useI18n";
import "./oauth.css";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { visibilityOff } from "@/ui/icons/symbols";
import OAuthAppRow from "./OAuthAppRow.vue";
import type { OAuthApp } from "./types";

const props = defineProps<{ app: OAuthApp }>();
const emit = defineEmits<{ allow: []; deny: [] }>();
const { t } = useI18n();
</script>

<template>
  <Sheet :open="true" :title="t('oauth.anonymous.title', { app: props.app.name })" data-oauth="anonymous" @close="emit('deny')">
    <div class="oauth-sheet">
      <OAuthAppRow :app="props.app" />
      <p class="oauth-anonymous">
        <MaterialSymbol class="m3-icon" :icon="visibilityOff" />
        <span>{{ t("oauth.anonymous.learns", { app: props.app.name }) }}</span>
      </p>
      <p class="oauth-sheet__hint">{{ t("oauth.anonymous.nothing") }}</p>
    </div>
    <template #actions>
      <Button variant="text" @click="emit('deny')">{{ t("oauth.consent.deny") }}</Button>
      <Button size="m" @click="emit('allow')">{{ t("oauth.consent.allow") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .oauth-anonymous {
    display: flex;
    align-items: flex-start;
    gap: var(--s-12);
    padding: var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
    font: var(--t-body-large);
  }
}
</style>
