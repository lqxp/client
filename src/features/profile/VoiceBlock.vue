<script setup lang="ts">
/** The spoken hello: record it, hear it, record it again. The sound itself is the caller's. */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { mic, playArrow, refresh, stop } from "@/ui/icons/symbols";
import type { Voice } from "./blocks";

const props = withDefaults(defineProps<{ voice: Voice; own?: boolean }>(), { own: false });
const emit = defineEmits<{ act: [action: "record" | "stop" | "play" | "pause"] }>();
const { t } = useI18n();

const main = computed(() => {
  switch (props.voice.state) {
    case "empty":
      return { action: "record", icon: mic, label: t("profileBlocks.record") } as const;
    case "recording":
      return { action: "stop", icon: stop, label: t("profileBlocks.stop") } as const;
    case "playing":
      return { action: "pause", icon: stop, label: t("profileBlocks.stop") } as const;
    default:
      return { action: "play", icon: playArrow, label: t("profileBlocks.play") } as const;
  }
});
const length = computed(() => `0:${String(Math.floor(props.voice.seconds)).padStart(2, "0")}`);
</script>

<template>
  <div class="voice-block">
    <button type="button" class="voice-block__main motion-state" :aria-label="main.label" :data-voice="main.action" @click="emit('act', main.action)"><MaterialSymbol class="m3-icon" :icon="main.icon" /></button>
    <span v-if="voice.state !== 'empty'" class="voice-block__waves" aria-hidden="true"><i v-for="(peak, i) in voice.peaks" :key="i" :style="{ blockSize: `${peak}%` }"></i></span>
    <span v-if="voice.state !== 'empty'" class="voice-block__time">{{ length }}</span>
    <IconButton v-if="own && voice.state === 'ready'" :icon="refresh" :label="t('profileBlocks.redo')" variant="standard" size="s" @click="emit('act', 'record')" />
  </div>
  <p v-if="voice.refused" class="voice-block__refused" role="alert">{{ t("profileBlocks.micRefused") }}</p>
</template>

<style>
@layer components {
  .voice-block {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    min-inline-size: 0;
  }

  .voice-block__main {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: var(--s-48);
    block-size: var(--s-48);
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--r-full);
    background-color: var(--_sheet-ink, var(--c-on-surface));
    color: var(--_sheet, var(--c-surface));
    cursor: pointer;
  }

  .voice-block__main[data-voice="stop"] {
    border-radius: var(--r-large);
  }

  .voice-block__waves {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--s-2);
    overflow: hidden;
    min-inline-size: 0;
    block-size: var(--s-48);
  }

  .voice-block__waves i {
    flex: 1;
    border-radius: var(--r-full);
    background-color: currentColor;
  }

  .voice-block__time {
    font-variant-numeric: tabular-nums;
  }

  .voice-block__refused {
    margin: var(--s-8) 0 0;
  }
}
</style>
