<script setup lang="ts">
/**
 * The bottom sheet of screen sharing, three steps of one flow:
 * set up (kind of source, quality, what to optimise, sound), preview (what
 * the browser's picker gave, shown to us only) and live (change quality
 * while sharing, switch source, stop). The picker itself is the browser's.
 */
import { computed, ref, watchEffect } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import SelectableCards from "@/ui/m3/SelectableCards.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Switch from "@/ui/m3/Switch.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { desktopWindows, info, openInNew, presentToAll, stopScreenShare, swapHoriz, warning } from "@/ui/icons/symbols";
import { SCREEN_PRESET_NAMES, SCREEN_SOURCES, type ScreenHint, type ScreenOptions, type ScreenPreset, type ScreenSource } from "./screen";
import type { ScreenProblem } from "./callStore";

const props = defineProps<{
  open: boolean;
  options: ScreenOptions;
  /** We are sharing now. */
  sharing: boolean;
  /** The browser's picker gave a source; `preview` shows it to us. */
  picked: boolean;
  preview: MediaStream | null;
  problem: ScreenProblem | null;
}>();
const emit = defineEmits<{ "update:options": [options: ScreenOptions]; pick: []; cancel: []; start: []; stop: []; close: [] }>();
const { t } = useI18n();

const step = computed<"setup" | "preview" | "live">(() => (props.picked ? "preview" : props.sharing ? "live" : "setup"));
const title = computed(() => t(`call.screen.title.${step.value}`));
const set = <K extends keyof ScreenOptions>(key: K, value: ScreenOptions[K]): void => emit("update:options", { ...props.options, [key]: value });

const sourceIcon: Record<ScreenSource, typeof desktopWindows> = { monitor: desktopWindows, window: openInNew, browser: presentToAll };
const sources = computed(() => SCREEN_SOURCES.map((value) => ({ value, label: t(`call.screen.source.${value}`), icon: sourceIcon[value] })));
const presets = computed(() => SCREEN_PRESET_NAMES.map((value) => ({ value, label: t(`call.screen.preset.name.${value}`), description: t(`call.screen.preset.note.${value}`) })));
const hints = computed(() => (["text", "motion"] as const).map((value) => ({ value, label: t(`call.screen.hint.${value}`) })));

const video = ref<HTMLVideoElement | null>(null);
watchEffect(() => {
  if (video.value && video.value.srcObject !== props.preview) video.value.srcObject = props.preview;
});
</script>

<template>
  <Sheet :open="open" :title="title" @close="emit('close')">
    <div class="share-sheet" data-call-share-sheet :data-share-step="step">
      <p v-if="problem" class="share-sheet__problem" role="alert" :data-share-problem="problem">
        <MaterialSymbol class="m3-icon" :icon="warning" /><span>{{ t(`call.screen.problem.${problem}`) }}</span>
      </p>

      <template v-if="step === 'preview'">
        <div class="share-sheet__preview">
          <video v-if="preview" ref="video" autoplay muted playsinline :aria-label="t('call.screen.preview.label')" data-call-share-preview></video>
        </div>
        <p class="share-sheet__hint"><MaterialSymbol class="m3-icon" :icon="info" />{{ t("call.screen.preview.private") }}</p>
      </template>
      <template v-else-if="step === 'setup'">
        <p class="share-sheet__lead">{{ t("call.screen.picker") }}</p>
        <section class="share-sheet__group">
          <h3 class="share-sheet__label">{{ t("call.screen.source.label") }}</h3>
          <ChoiceGroup :model-value="options.source" :options="sources" :label="t('call.screen.source.label')" option-attr="data-share-source" @update:model-value="(v: ScreenSource) => set('source', v)" />
        </section>
      </template>

      <section class="share-sheet__group">
        <h3 class="share-sheet__label">{{ t("call.screen.preset.label") }}</h3>
        <SelectableCards class="share-sheet__presets" :model-value="options.preset" :options="presets" :label="t('call.screen.preset.label')" option-attr="data-share-preset" @update:model-value="(v: ScreenPreset) => set('preset', v)" />
      </section>
      <section class="share-sheet__group">
        <h3 class="share-sheet__label">{{ t("call.screen.hint.label") }}</h3>
        <ChoiceGroup :model-value="options.hint" :options="hints" :label="t('call.screen.hint.label')" option-attr="data-share-hint" @update:model-value="(v: ScreenHint) => set('hint', v)" />
        <p class="share-sheet__hint">{{ t(`call.screen.hint.${options.hint}Note`) }}</p>
      </section>
      <section v-if="step === 'setup'" class="share-sheet__group">
        <Switch :model-value="options.audio" name="callScreenAudio" data-share-audio @update:model-value="(v: boolean) => set('audio', v)">{{ t("call.screen.audio") }}</Switch>
        <p class="share-sheet__hint">{{ t("call.screen.audioHint") }}</p>
      </section>
    </div>

    <template #actions>
      <template v-if="step === 'setup'">
        <Button variant="text" data-call-share-cancel @click="emit('close')">{{ t("shell.cancel") }}</Button>
        <Button variant="filled" :icon="presentToAll" data-call-share-pick @click="emit('pick')">{{ t("call.screen.choose") }}</Button>
      </template>
      <template v-else-if="step === 'preview'">
        <Button variant="text" data-call-share-cancel @click="emit('cancel')">{{ t("shell.cancel") }}</Button>
        <Button variant="tonal" :icon="swapHoriz" data-call-share-pick @click="emit('pick')">{{ t("call.screen.another") }}</Button>
        <Button variant="filled" :icon="presentToAll" data-call-share-start @click="emit('start')">{{ t(sharing ? "call.screen.apply" : "call.screen.startSharing") }}</Button>
      </template>
      <template v-else>
        <Button variant="text" data-call-share-cancel @click="emit('close')">{{ t("call.screen.done") }}</Button>
        <Button variant="tonal" :icon="swapHoriz" data-call-share-pick @click="emit('pick')">{{ t("call.screen.switch") }}</Button>
        <Button variant="filled" :icon="stopScreenShare" data-call-share-stop @click="emit('stop')">{{ t("call.screen.stop") }}</Button>
      </template>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .share-sheet {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
  }

  .share-sheet__group {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
  }

  .share-sheet__lead {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .share-sheet__label {
    margin: 0;
    font: var(--t-title-small);
  }

  .share-sheet__hint {
    display: flex;
    align-items: flex-start;
    gap: var(--s-8);
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .share-sheet__problem {
    display: flex;
    align-items: flex-start;
    gap: var(--s-8);
    margin: 0;
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-error-container);
    color: var(--c-on-error-container);
    font: var(--t-body-medium);
  }

  /* The presets are small cards in a tight grid, so five fit without a long scroll. */
  .share-sheet .share-sheet__presets {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
    gap: var(--s-8);
  }

  .share-sheet__presets .m3-cards__caption {
    color: var(--c-on-surface);
    font: var(--t-title-small);
  }

  .share-sheet__presets .m3-cards__description {
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .share-sheet__preview {
    display: grid;
    place-items: center;
    overflow: hidden;
    aspect-ratio: 16 / 9;
    max-block-size: 40vh;
    margin-inline: auto;
    inline-size: 100%;
    border-radius: var(--r-large);
    background-color: var(--c-surface-container-highest);
  }

  .share-sheet__preview > video {
    inline-size: 100%;
    block-size: 100%;
    object-fit: contain;
  }
}
</style>
