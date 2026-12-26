<script setup lang="ts">
/**
 * The quiet page behind a sheet that a link opened: "Sign in with QxChat"
 * (/app/#/oauth/consent, /app/#/oauth/error) or a bot invite. The QxChat
 * mark, and at most the way to hand the link to the installed app; the
 * sheet is the only thing that asks anything.
 */
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { openInNew } from "@/ui/icons/symbols";

const props = withDefaults(defineProps<{ label?: string; appLink?: string | null }>(), { label: "", appLink: null });
const { t } = useI18n();
</script>

<template>
  <main class="oauth-backdrop" :aria-label="props.label || t('oauth.backdrop')">
    <img class="oauth-backdrop__mark" src="/favicon.svg" alt="" width="48" height="48" />
    <span class="oauth-backdrop__name">QxChat</span>
    <a v-if="props.appLink" class="oauth-handoff__link m3-ring" :href="props.appLink"><MaterialSymbol class="m3-icon" :icon="openInNew" />{{ t("oauth.signIn.openApp") }}</a>
    <slot />
  </main>
</template>

<style>
@layer components {
  .oauth-backdrop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-12);
    box-sizing: border-box;
    min-block-size: 100dvh;
    padding-block-start: var(--s-64);
    background-color: var(--c-surface-container);
    color: var(--c-on-surface-variant);
    font-family: var(--font);
  }

  .oauth-backdrop__mark {
    inline-size: var(--s-48);
    block-size: var(--s-48);
  }

  .oauth-handoff__link {
    display: inline-flex;
    align-items: center;
    gap: var(--s-8);
    min-block-size: var(--target-min);
    padding-inline: var(--s-12);
    border-radius: var(--r-full);
    color: var(--c-primary);
    font: var(--t-label-large);
    font-weight: var(--t-label-large-weight-emphasized);
    text-decoration: none;
    --_icon: var(--s-20);
  }

  .oauth-handoff__link:hover {
    background-color: var(--c-surface-container-high);
  }

  .oauth-backdrop__name {
    font: var(--t-title-large);
  }
}
</style>
