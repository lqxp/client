<script setup lang="ts">
/**
 * The end of a sign-in: on the way back to the app, or stopped. A stopped
 * sign-in never shows or links the address it was stopped for: that address
 * is the attacker's.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import "./oauth.css";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Progress from "@/ui/m3/Progress.vue";
import { block, check, error } from "@/ui/icons/symbols";
import type { AuthorizeError } from "./api";
import type { OAuthApp } from "./types";

const props = withDefaults(defineProps<{ kind: "returning" | "unlisted" | AuthorizeError; app?: OAuthApp | null }>(), { app: null });
const emit = defineEmits<{ home: [] }>();
const { t } = useI18n();
const returning = computed(() => props.kind === "returning");
const icon = computed(() => (returning.value ? check : props.kind === "bad_redirect" || props.kind === "unlisted" ? block : error));
const params = computed(() => ({ app: props.app?.name ?? "", host: props.app?.host ?? "" }));
</script>

<template>
  <Sheet :open="true" :title="t(`oauth.status.${props.kind}.title`, params)" :role="returning ? 'dialog' : 'alertdialog'" :data-oauth="props.kind" @close="emit('home')">
    <div :class="['oauth-sheet', 'oauth-status', { 'is-error': !returning }]">
      <p class="oauth-status__lead" :role="returning ? 'status' : 'alert'">
        <span class="oauth-status__icon" aria-hidden="true"><MaterialSymbol class="m3-icon" :icon="icon" /></span>
        <span>{{ t(`oauth.status.${props.kind}.lead`, params) }}</span>
      </p>
      <template v-if="returning">
        <div class="oauth-returning">
          <span class="oauth-returning__host">{{ params.host }}</span>
          <Progress :label="t('oauth.status.returning.title', params)" />
        </div>
        <p class="oauth-sheet__hint">{{ t("oauth.status.returning.hint") }}</p>
      </template>
      <p v-else>{{ t("oauth.status.nothingShared") }}</p>
    </div>
    <template v-if="!returning" #actions>
      <Button variant="tonal" @click="emit('home')">{{ t("oauth.status.home") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .oauth-status__lead {
    display: flex;
    align-items: flex-start;
    gap: var(--s-16);
    font: var(--t-body-large);
  }

  .oauth-status__icon {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: var(--s-48);
    block-size: var(--s-48);
    border-radius: var(--r-large);
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
  }

  .oauth-status.is-error .oauth-status__icon {
    background-color: var(--c-error-container);
    color: var(--c-on-error-container);
  }

  .oauth-returning {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .oauth-returning__host {
    font: var(--t-title-medium);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
}
</style>
