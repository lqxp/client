<script setup lang="ts">
/**
 * QR sign-in. On the computer, the sheet shows a
 * QR code to scan with QxChat on the phone, so no password is typed here.
 * On the phone, the confirm sheet names the browser and what the app asked
 * for. Both screens show the same 6-digit code, as when pairing a device:
 * a code that differs means another computer is trying to sign in.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import "./oauth.css";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import QrCode from "@/ui/QrCode.vue";
import OAuthAppRow from "./OAuthAppRow.vue";
import type { Claim } from "./api";
import type { OAuthApp } from "./types";

const props = withDefaults(defineProps<{ side: "computer" | "phone"; app: OAuthApp; code: string; qr?: string; browser?: string; claims?: readonly Claim[] }>(), { qr: "", browser: "", claims: () => [] });
const emit = defineEmits<{ allow: []; deny: [] }>();
const { t } = useI18n();
const spaced = computed(() => `${props.code.slice(0, 3)} ${props.code.slice(3)}`);
const asked = computed(() => props.claims.map((c) => t(`oauth.has.${c}`)).join(", "));
</script>

<template>
  <Sheet v-if="props.side === 'computer'" :open="true" :title="t('oauth.signIn.title', { app: props.app.name })" data-oauth="qr" @close="emit('deny')">
    <div class="oauth-sheet oauth-qr">
      <QrCode :value="props.qr" :label="t('oauth.qr.scanLabel')" :size="192" />
      <div class="oauth-qr__text">
        <p class="oauth-qr__lead">{{ t("oauth.qr.scan") }}</p>
        <p class="oauth-sheet__hint">{{ t("oauth.qr.noPassword") }}</p>
        <p class="oauth-qr__code-label">{{ t("oauth.qr.codeLabel") }}</p>
        <p class="oauth-qr__code">{{ spaced }}</p>
      </div>
    </div>
    <template #actions>
      <Button variant="text" @click="emit('deny')">{{ t("oauth.cancel") }}</Button>
    </template>
  </Sheet>
  <Sheet v-else :open="true" :title="t('oauth.qr.confirmTitle', { browser: props.browser })" role="alertdialog" data-oauth="qr-phone" @close="emit('deny')">
    <div class="oauth-sheet">
      <OAuthAppRow :app="props.app" />
      <p>{{ t("oauth.qr.asked", { list: asked }) }}</p>
      <p class="oauth-qr__code-label">{{ t("oauth.qr.match") }}</p>
      <p class="oauth-qr__code">{{ spaced }}</p>
    </div>
    <template #actions>
      <Button variant="text" @click="emit('deny')">{{ t("oauth.qr.differs") }}</Button>
      <Button size="m" @click="emit('allow')">{{ t("oauth.qr.signIn") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .oauth-qr {
    flex-flow: row wrap;
    align-items: center;
    justify-content: center;
  }

  .oauth-qr__text {
    display: flex;
    flex: 1 1 calc(var(--s-64) * 3);
    flex-direction: column;
    gap: var(--s-8);
  }

  .oauth-qr__lead {
    font: var(--t-title-medium);
  }

  .oauth-qr__code-label {
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .oauth-qr__code {
    font: var(--t-headline-medium);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--code-tracking);
  }
}
</style>
