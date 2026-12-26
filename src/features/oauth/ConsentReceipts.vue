<script setup lang="ts">
/**
 * Settings → Connected apps → Consent receipts:
 * a receipt of each consent, signed by the server and kept on this device,
 * so what an app was given can be shown later. Each one can be exported.
 */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { download, verifiedUser } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import type { Claim } from "./api";

export interface ConsentReceipt {
  readonly id: string;
  readonly app: string;
  readonly claims: readonly Claim[];
  readonly day: string;
  readonly signed: boolean;
}

defineProps<{ receipts: readonly ConsentReceipt[] }>();
const emit = defineEmits<{ export: [id: string] }>();
const { t } = useI18n();
</script>

<template>
  <div class="settings-pane__body" data-receipts>
    <div class="settings-pane__head">
      <h2 class="settings-pane__title">{{ t("oauth.receipts.title") }}</h2>
    </div>
    <p class="settings-block__hint">{{ t("oauth.receipts.intro") }}</p>
    <ul class="receipts">
      <li v-for="r in receipts" :key="r.id" class="receipts__item">
        <Avatar :name="r.app" :accent="accentFor(r.app)" size="md" square />
        <div class="receipts__text">
          <strong class="receipts__app">{{ r.app }}</strong>
          <span>{{ r.claims.map((c) => t(`oauth.has.${c}`)).join(", ") }} · {{ r.day }}</span>
          <span :class="['receipts__signed', { 'is-bad': !r.signed }]"><MaterialSymbol class="m3-icon" :icon="verifiedUser" :filled="r.signed" />{{ r.signed ? t("oauth.receipts.signed") : t("oauth.receipts.unsigned") }}</span>
        </div>
        <Button variant="tonal" :icon="download" :aria-label="t('oauth.receipts.exportNamed', { app: r.app, day: r.day })" @click="emit('export', r.id)">{{ t("oauth.receipts.export") }}</Button>
      </li>
    </ul>
  </div>
</template>

<style>
@layer components {
  .receipts {
    display: flex;
    flex-direction: column;
    gap: var(--list-segmented-gap);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .receipts__item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-12) var(--s-16);
    padding: var(--s-16);
    border-radius: var(--r-extra-small);
    background-color: var(--card-in);
  }

  .receipts__item:first-child {
    border-start-start-radius: var(--r-large-increased);
    border-start-end-radius: var(--r-large-increased);
  }

  .receipts__item:last-child {
    border-end-start-radius: var(--r-large-increased);
    border-end-end-radius: var(--r-large-increased);
  }

  .receipts__text {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: var(--s-2);
    min-inline-size: calc(var(--s-64) * 3);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .receipts__app {
    color: var(--c-on-surface);
    font: var(--t-title-medium);
  }

  .receipts__signed {
    display: inline-flex;
    align-items: center;
    gap: var(--s-4);
    color: var(--c-success);
    font: var(--t-label-large);
    --_icon: var(--s-16);
  }

  .receipts__signed.is-bad {
    color: var(--c-error);
  }
}
</style>
