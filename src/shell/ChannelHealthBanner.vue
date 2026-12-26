<script setup lang="ts">
/** Why the channel holds posts back, shown above its posts while it does. */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import type { ChannelHealth } from "@/qxp2/protocol";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { refresh } from "@/ui/icons/symbols";
import { healthBanner } from "./channelHealth";

const props = withDefaults(defineProps<{ health: ChannelHealth; busy?: boolean }>(), { busy: false });
const emit = defineEmits<{ readAgain: [] }>();
const { t } = useI18n();
const banner = computed(() => healthBanner(props.health));
</script>

<template>
  <div v-if="banner" :class="['channel-health-banner', `channel-health-banner--${banner.tone}`]" :role="banner.role" :data-channel-health="props.health">
    <MaterialSymbol class="channel-health-banner__icon" :icon="banner.icon" filled />
    <div class="channel-health-banner__body">
      <strong class="channel-health-banner__title">{{ t(banner.title) }}</strong>
      <details>
        <summary>{{ t("shell.channel.learnMore") }}</summary>
        <p>{{ t(banner.help) }}</p>
      </details>
      <Button v-if="banner.readAgain" variant="filled" :icon="refresh" :disabled="props.busy" @click="emit('readAgain')">{{ t("shell.channel.readAgain") }}</Button>
    </div>
  </div>
</template>

<style>
@layer components {
  .channel-health-banner {
    display: flex;
    align-items: flex-start;
    gap: var(--s-8);
    margin: var(--s-4) var(--s-8);
    padding: var(--s-8) var(--s-12);
    border-radius: var(--r-large);
    font-family: var(--font);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
  }

  .channel-health-banner--info {
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
  }

  .channel-health-banner--warning {
    background-color: var(--c-tertiary-container);
    color: var(--c-on-tertiary-container);
  }

  .channel-health-banner--error {
    background-color: var(--c-error-container);
    color: var(--c-on-error-container);
  }

  .channel-health-banner__icon {
    inline-size: var(--button-icon-m);
    block-size: var(--button-icon-m);
    flex: none;
  }

  .channel-health-banner__body {
    display: grid;
    gap: var(--s-4);
    justify-items: start;
    min-inline-size: 0;
  }

  .channel-health-banner__title {
    font-size: var(--t-title-small-size);
    line-height: var(--t-title-small-line-height);
    font-weight: var(--t-title-small-weight-emphasized);
  }

  .channel-health-banner details p {
    margin: var(--s-2) 0 0;
  }

  .channel-health-banner summary {
    cursor: pointer;
    text-decoration: underline;
  }
}
</style>
