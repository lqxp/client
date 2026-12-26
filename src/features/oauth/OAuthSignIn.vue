<script setup lang="ts">
/**
 * First step of "Sign in with QxChat", in the sheet over the backdrop: which
 * app asks, which account will answer, continue or cancel. Where the desktop app is installed, its
 * `qxchat:` link opens the same request there; this page is the fallback.
 */
import { useI18n } from "@/composables/useI18n";
import "./oauth.css";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { openInNew } from "@/ui/icons/symbols";
import OAuthAppRow from "./OAuthAppRow.vue";
import type { OAuthAccount, OAuthApp } from "./types";

const props = withDefaults(defineProps<{ app: OAuthApp; account: OAuthAccount; switchable?: boolean; appLink?: string | null }>(), { switchable: false, appLink: null });
const emit = defineEmits<{ continue: []; cancel: []; switchAccount: [] }>();
const { t } = useI18n();
</script>

<template>
  <Sheet :open="true" :title="t('oauth.signIn.title', { app: props.app.name })" data-oauth="signin" @close="emit('cancel')">
    <div class="oauth-sheet">
    <p class="oauth-sheet__lead">{{ t("oauth.signIn.lead", { app: props.app.name }) }}</p>
    <OAuthAppRow :app="props.app" />
    <section class="oauth-account" aria-labelledby="oauth-account-label">
      <h2 id="oauth-account-label" class="oauth-account__label">{{ t("oauth.signIn.account") }}</h2>
      <div class="oauth-account__row">
        <Avatar :name="props.account.name" :src="props.account.avatarSrc" :accent="props.account.accent" size="row" />
        <span class="oauth-account__text">
          <span class="oauth-account__name m3-ellipsis">{{ props.account.name }}</span>
          <span class="oauth-account__handle m3-ellipsis">{{ props.account.handle }}</span>
        </span>
        <Button v-if="props.switchable" variant="text" @click="emit('switchAccount')">{{ t("oauth.signIn.switch") }}</Button>
      </div>
    </section>
    <p v-if="props.appLink" class="oauth-handoff">
      <span>{{ t("oauth.signIn.haveApp") }}</span>
      <a class="oauth-handoff__link m3-ring" :href="props.appLink"><MaterialSymbol class="m3-icon" :icon="openInNew" />{{ t("oauth.signIn.openApp") }}</a>
    </p>
    </div>
    <template #actions>
      <Button variant="text" @click="emit('cancel')">{{ t("oauth.cancel") }}</Button>
      <Button size="m" @click="emit('continue')">{{ t("oauth.signIn.continue") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .oauth-account {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
  }

  .oauth-account__label {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .oauth-account__row {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    padding: var(--s-8) var(--s-8) var(--s-8) var(--s-12);
    border: var(--card-outline) solid var(--c-outline-variant);
    border-radius: var(--r-large);
  }

  .oauth-account__text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-inline-size: 0;
  }

  .oauth-account__name {
    font: var(--t-body-large);
    font-weight: var(--t-body-medium-weight-emphasized);
  }

  .oauth-account__handle {
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .oauth-handoff {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-4) var(--s-12);
    padding-block-start: var(--s-16);
    border-block-start: var(--card-outline) solid var(--c-outline-variant);
    color: var(--c-on-surface-variant);
  }
}
</style>
