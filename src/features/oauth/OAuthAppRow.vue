<script setup lang="ts">
/**
 * The app on the other end: initials on a square (we never fetch an app's
 * logo from its server) and the host the server checked its redirect against.
 */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { lock } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import type { OAuthApp } from "./types";

defineProps<{ app: OAuthApp }>();
const { t } = useI18n();
</script>

<template>
  <div class="oauth-app" data-oauth-app>
    <Avatar :name="app.name" :accent="accentFor(app.name)" size="lg" square />
    <div class="oauth-app__text">
      <strong class="oauth-app__name">{{ app.name }}</strong>
      <span class="oauth-app__host"><MaterialSymbol class="m3-icon" :icon="lock" /><span class="m3-ellipsis">{{ app.host }}</span></span>
      <span class="oauth-app__hint">{{ t("oauth.hostHint") }}</span>
    </div>
  </div>
</template>

<style>
@layer components {
  .oauth-app {
    display: flex;
    align-items: flex-start;
    gap: var(--s-16);
    padding: var(--s-16);
    border-radius: var(--r-large-increased);
    background-color: var(--c-surface-container);
  }

  .oauth-app__text {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    min-inline-size: 0;
  }

  .oauth-app__name {
    font: var(--t-title-medium);
    font-weight: var(--t-title-medium-weight-emphasized);
  }

  .oauth-app__host {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    min-inline-size: 0;
    font: var(--t-label-large);
    font-variant-numeric: tabular-nums;
    --_icon: var(--s-16);
  }

  .oauth-app__hint {
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }
}
</style>
