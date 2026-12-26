<script setup lang="ts">
/** The channel's health in its header: always shown, so "verified" is visible too. */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import type { ChannelHealth } from "@/qxp2/protocol";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { healthChip } from "./channelHealth";

const props = defineProps<{ health: ChannelHealth }>();
const { t } = useI18n();
const chip = computed(() => healthChip(props.health));
</script>

<template>
  <span :class="['channel-health-chip', `channel-health-chip--${chip.tone}`]" :data-channel-health-chip="props.health">
    <MaterialSymbol :icon="chip.icon" filled />{{ t(chip.label) }}
  </span>
</template>

<style>
@layer components {
  .channel-health-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
    min-block-size: var(--chip-height);
    padding-inline: var(--chip-pad-icon) var(--chip-pad);
    border-radius: var(--r-small);
    font-family: var(--font);
    font-size: var(--t-label-large-size);
    font-weight: var(--t-label-large-weight);
    white-space: nowrap;
    background-color: var(--c-surface-container-high);
    color: var(--c-on-surface);
  }

  .channel-health-chip svg {
    inline-size: var(--chip-icon);
    block-size: var(--chip-icon);
  }

  .channel-health-chip--ok svg { color: var(--c-primary); }

  .channel-health-chip--info {
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
  }

  .channel-health-chip--warning {
    background-color: var(--c-tertiary-container);
    color: var(--c-on-tertiary-container);
  }

  .channel-health-chip--error {
    background-color: var(--c-error-container);
    color: var(--c-on-error-container);
  }
}
</style>
