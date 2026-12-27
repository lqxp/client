<script setup lang="ts">
/**
 * What takes the composer field's place while a voice note records: the
 * clock and live level, the gesture hint, then (locked) a delete button.
 * A refused microphone, an old browser or a failed send say so here, with
 * the way out.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { close, deleteSymbol } from "@/ui/icons/symbols";
import { clock } from "./voice";
import type { VoiceNote } from "./useVoiceNote";

const props = defineProps<{ note: VoiceNote }>();
const { t } = useI18n();
const s = computed(() => props.note.state);
const bars = computed(() => s.value.levels.map((l) => 12 + Math.round(l * 88)));
const message = computed(() => {
  switch (s.value.phase) {
    case "denied":
      return t("voice.denied");
    case "unsupported":
      return t("voice.unsupported");
    case "error":
      return t("voice.failed");
    default:
      return "";
  }
});
</script>

<template>
  <div class="voice-rec" :data-voice-phase="s.phase" :class="{ 'is-cancelling': s.willCancel }">
    <span v-if="!message && !s.confirming" class="voice-rec__hint" :class="{ 'm3-visually-hidden': s.phase === 'locked' && !s.atLimit }" role="status">
      {{ s.atLimit ? t("voice.limit") : s.phase === "locked" ? t("voice.recording") : s.willCancel ? t("voice.releaseToCancel") : t("voice.slideHint") }}
    </span>
    <div class="voice-rec__field">
    <template v-if="message">
      <p class="voice-rec__message" role="alert">{{ message }}</p>
      <Button v-if="s.phase === 'error'" variant="text" data-voice-retry @click="note.send()">{{ t("voice.retry") }}</Button>
      <IconButton :icon="close" :label="t('voice.dismiss')" data-voice-dismiss @click="note.dismiss()" />
    </template>
    <template v-else-if="s.confirming">
      <p class="voice-rec__message" role="alert">{{ t("voice.confirm") }}</p>
      <Button variant="text" data-voice-keep @click="note.keep()">{{ t("voice.keep") }}</Button>
      <Button variant="text" data-voice-discard @click="note.discard()">{{ t("voice.discard") }}</Button>
    </template>
    <template v-else>
      <IconButton v-if="s.phase === 'locked'" :icon="deleteSymbol" :label="t('voice.cancel')" data-voice-cancel @click="note.cancel()" />
      <span class="voice-rec__dot" aria-hidden="true"></span>
      <span class="voice-rec__clock" role="timer" :aria-label="t('voice.recording')">{{ clock(s.ms) }}</span>
      <span class="voice-rec__level" aria-hidden="true"><i v-for="(h, i) in bars" :key="i" :style="{ blockSize: `${h}%` }"></i></span>
    </template>
    </div>
  </div>
</template>

<style>
@layer components {
  .voice-rec {
    position: relative;
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  .voice-rec__field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: calc(12 * var(--u));
    min-block-size: 52px;
    padding: calc(2 * var(--u)) calc(18 * var(--u));
    box-sizing: border-box;
    border-radius: calc(26 * var(--u));
    background-color: var(--_strong, var(--c-surface-container-high));
  }

  .voice-rec[data-voice-phase="locked"] .voice-rec__field {
    padding-inline-start: calc(4 * var(--u));
  }

  .voice-rec__dot {
    flex: none;
    inline-size: 10px;
    block-size: 10px;
    border-radius: calc(5 * var(--u));
    background-color: var(--sheet-recording);
  }

  .voice-rec__clock {
    flex: none;
    font-size: calc(16 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--sheet-firm);
  }

  .voice-rec__level {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    justify-content: flex-end;
    gap: calc(2.5 * var(--u));
    min-inline-size: 0;
    block-size: 24px;
    overflow: hidden;
  }

  .voice-rec__level > i {
    flex: none;
    inline-size: 2.5px;
    border-radius: calc(1.2 * var(--u));
    background-color: currentColor;
  }

  .voice-rec.is-cancelling .voice-rec__level {
    opacity: 0.4;
  }

  /* Over the field, on the page: what the finger can do. */
  .voice-rec__hint {
    display: block;
    margin: 0 calc(-60 * var(--u)) calc(10 * var(--u)) calc(16 * var(--u));
    color: var(--_quiet, var(--c-on-surface-variant));
    font-size: calc(13 * var(--t));
    font-weight: var(--w-550);
    line-height: var(--lh-135);
  }

  .voice-rec__message {
    flex: 1 1 0;
    min-inline-size: 0;
    margin: 0;
    font-size: calc(14 * var(--t));
    font-weight: var(--w-550);
    line-height: var(--sheet-line);
  }

  .voice-rec .m3-button--text {
    --_fg: var(--_ink, var(--c-on-surface));
  }
}
</style>
