<script setup lang="ts">
/**
 * The file of a message: an image (preview, then the full image), a video
 * (its preview as the poster until the file is here), a voice note or
 * audio (play, a waveform that fills as it plays, the duration), or a file
 * card that only ever saves the file. Every transfer shows its progress and
 * can be cancelled; a file the core refused is neither shown nor saved.
 * PDF, HTML and other documents are saved, never opened in the app.
 */
import { computed, ref } from "vue";
import { numberFormat } from "@/utils/intl";
import { sizeText } from "@/features/media/sizeText";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { close, description, download, headphones, image, pause, playArrow, refresh, videocam } from "@/ui/icons/symbols";
import ImageViewer from "@/features/media/ImageViewer.vue";
import type { AttachmentView, MediaView } from "@/features/chat/types";
import { SPEEDS, positions, remember, speeds } from "@/features/voice/voice";

const props = defineProps<{ attachment: AttachmentView; own: boolean; tile?: boolean; messageId?: string }>();
const emit = defineEmits<{ download: [part: "full" | "thumbnail"]; cancel: []; save: [] }>();

const { t, locale } = useI18n();
const viewerOpen = ref(false);
const audio = ref<HTMLAudioElement | null>(null);
const playing = ref(false);
const played = ref(0);
const seconds = ref<number | null>(null);

/** Bar heights (%): a voice note's own waveform; for other audio, drawn from the file size (the same file always draws the same wave). */
const bars = computed(() => {
  const wave = props.attachment.waveform;
  if (wave?.length) return wave.map((v) => 10 + Math.round((v / 255) * 90));
  let seed = props.attachment.size || 1;
  return Array.from({ length: 32 }, () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return 25 + (seed % 75);
  });
});
const duration = computed(() => {
  const total = seconds.value ?? (props.attachment.durationMs ?? 0) / 1000;
  const s = Math.round(playing.value || played.value ? total * (1 - played.value) : total);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
});

function toggle(): void {
  const el = audio.value;
  if (!el) return;
  if (el.paused) void el.play().then(() => (playing.value = true), () => (playing.value = false));
  else el.pause();
}

function onTime(): void {
  const el = audio.value;
  if (!el || !el.duration) return;
  played.value = el.currentTime / el.duration;
  if (voice.value && props.messageId) remember(props.messageId, el.currentTime);
}

const voice = computed(() => full.value.phase === "ready" && full.value.show === "voice");
const speed = ref(speeds.current);
const speedLabel = computed(() => `${numberFormat(locale.value, { maximumFractionDigits: 1 }).format(speed.value)}×`);

function onLoaded(): void {
  const el = audio.value;
  if (!el) return;
  seconds.value = el.duration;
  if (!voice.value) return;
  el.playbackRate = speed.value;
  const at = props.messageId ? positions.get(props.messageId) : undefined;
  if (at !== undefined && at < el.duration) {
    el.currentTime = at;
    played.value = at / el.duration;
  }
}

function nextSpeed(): void {
  speed.value = SPEEDS[(SPEEDS.indexOf(speed.value) + 1) % SPEEDS.length] ?? 1;
  speeds.current = speed.value;
  if (audio.value) audio.value.playbackRate = speed.value;
}

function seekTo(fraction: number): void {
  const el = audio.value;
  if (!el || !el.duration) return;
  el.currentTime = Math.min(1, Math.max(0, fraction)) * el.duration;
  played.value = el.currentTime / el.duration;
}

function onWaveClick(event: MouseEvent): void {
  if (!(event.currentTarget instanceof HTMLElement)) return;
  const box = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  seekTo(getComputedStyle(event.currentTarget).direction === "rtl" ? 1 - x : x);
}

function onWaveKey(event: KeyboardEvent): void {
  const el = audio.value;
  if (!el || !el.duration) return;
  const step = 5 / el.duration;
  const moves: Record<string, number> = { ArrowRight: played.value + step, ArrowUp: played.value + step, ArrowLeft: played.value - step, ArrowDown: played.value - step, Home: 0, End: 1 };
  const to = moves[event.key];
  if (to === undefined) return;
  event.preventDefault();
  seekTo(to);
}

/** At the end of a voice note, the next one below it in the conversation plays. */
function onEnded(): void {
  played.value = 0;
  playing.value = false;
  if (!voice.value) return;
  if (props.messageId) positions.delete(props.messageId);
  const notes = [...document.querySelectorAll<HTMLAudioElement>("[data-voice-audio]")];
  const next = audio.value ? notes[notes.indexOf(audio.value) + 1] : undefined;
  next?.closest(".att-voice")?.querySelector<HTMLButtonElement>(".att-voice__play")?.click();
}

const full = computed(() => props.attachment.full);
const preview = computed(() => props.attachment.preview);
const previewUrl = computed(() => urlOf(preview.value));
const title = computed(() => props.attachment.name ?? t(`shell.attachment.kind.${props.attachment.kind}`));

function urlOf(view: MediaView | null): string | null {
  if (view?.phase === "ready" || view?.phase === "uploading") return view.url;
  return null;
}

const size = computed(() => sizeText(locale.value, props.attachment.size));

/** What the part offers the user now. */
const action = computed<"download" | "retry" | "cancel" | null>(() => {
  switch (full.value.phase) {
    // Scheduled: the core waits a random delay before an automatic
    // download (privacy); a tap fetches it now instead.
    case "remote":
    case "scheduled":
      return "download";
    case "uploading":
    case "downloading":
      return "cancel";
    case "failed":
      return full.value.failure === "refused" ? null : "retry";
    default:
      return null;
  }
});

const status = computed(() => {
  const view = full.value;
  switch (view.phase) {
    case "loading":
      return t("shell.attachment.loading");
    case "uploading":
      return t("shell.attachment.uploading", { percent: String(view.percent) });
    case "downloading":
      return t("shell.attachment.downloading", { percent: String(view.percent) });
    case "scheduled":
      return t("shell.attachment.scheduled");
    case "expired":
      return t("shell.attachment.expired");
    case "failed":
      return t(`shell.attachment.failed.${view.failure}`);
    case "remote":
    case "ready":
      return "";
  }
});

const picture = computed(() => props.attachment.kind === "image" || props.attachment.kind === "video");

const progress = computed(() => (full.value.phase === "uploading" || full.value.phase === "downloading" ? full.value.percent : null));

function act(): void {
  if (action.value === "cancel") emit("cancel");
  else if (action.value) emit("download", "full");
}
</script>

<template>
  <div :class="['att', { 'is-picture': picture && !tile }]" :data-attachment="attachment.kind" :data-phase="full.phase">
    <template v-if="full.phase === 'ready' && full.show === 'image' && full.url">
      <button type="button" class="att-image-link m3-interactive m3-ring" :aria-label="t('shell.attachment.openImage')" @click="viewerOpen = true">
        <img :src="full.url" :alt="title" class="att-image" data-attachment-image />
      </button>
      <ImageViewer v-if="viewerOpen" :src="full.url" :filename="title" :size-label="size" @close="viewerOpen = false" />
    </template>
    <div v-else-if="full.phase === 'ready' && full.show === 'video' && full.url" class="video-player">
      <video class="video-player__media" :src="full.url" :poster="previewUrl ?? undefined" controls preload="metadata" playsinline data-attachment-video></video>
    </div>
    <div v-else-if="full.phase === 'ready' && (full.show === 'audio' || full.show === 'voice')" class="att-voice" role="group" :aria-label="title">
      <button type="button" class="att-voice__play" :disabled="!full.url" :aria-label="playing ? t('message.pause') : t('message.play')" @click="toggle">
        <MaterialSymbol class="m3-icon" :icon="playing ? pause : playArrow" filled />
      </button>
      <span
        :style="{ '--_bars': bars.length }" class="att-voice__wave"
        :role="full.url ? 'slider' : undefined"
        :tabindex="full.url ? 0 : undefined"
        :aria-label="full.url ? t('voice.position') : undefined"
        :aria-valuemin="full.url ? 0 : undefined"
        :aria-valuemax="full.url ? 100 : undefined"
        :aria-valuenow="full.url ? Math.round(played * 100) : undefined"
        :aria-valuetext="full.url ? duration : undefined"
        :aria-hidden="full.url ? undefined : true"
        data-voice-wave
        @click="onWaveClick"
        @keydown="onWaveKey"
        ><i v-for="(h, i) in bars" :key="i" :class="{ 'is-played': i / bars.length < played }" :style="{ blockSize: `${h}%` }"></i
      ></span>
      <span class="att-voice__time">{{ duration }}</span>
      <button v-if="voice && (playing || played > 0)" type="button" class="att-voice__speed m3-interactive m3-ring" :aria-label="t('voice.speed', { speed: speedLabel })" data-voice-speed @click="nextSpeed">{{ speedLabel }}</button>
      <audio
        v-if="full.url"
        ref="audio"
        :src="full.url"
        preload="metadata"
        :data-voice-audio="voice ? '' : undefined"
        @loadedmetadata="onLoaded"
        @timeupdate="onTime"
        @pause="playing = false"
        @ended="onEnded"
      ></audio>
    </div>
    <img v-else-if="previewUrl" :src="previewUrl" :alt="t(`shell.attachment.preview.${attachment.kind === 'video' ? 'video' : 'image'}`)" class="att-image" data-attachment-preview />
    <div v-else-if="picture" class="att-placeholder" aria-hidden="true">
      <MaterialSymbol class="attachment__sign" :icon="attachment.kind === 'image' ? image : videocam" />
    </div>

    <div v-if="attachment.kind === 'file' || full.phase !== 'ready'" class="att-file" :class="{ 'att-file--media': picture, 'att-file--sound': !picture && attachment.kind !== 'file' }">
      <span v-if="!picture" class="att-file__sign"><MaterialSymbol class="m3-icon" :icon="attachment.kind === 'file' ? description : headphones" /></span>
      <span class="att-file-meta">
        <span v-if="!tile || attachment.kind === 'file'" :class="picture || attachment.kind === 'file' ? 'att-file-name' : 'm3-visually-hidden'" data-attachment-name>{{ title }}</span>
        <span class="att-file-sub">{{ size }}<template v-if="status"> · <span role="status" data-attachment-status>{{ status }}</span></template></span>
      </span>
      <IconButton
        v-if="action"
        :icon="action === 'download' ? download : action === 'retry' ? refresh : close"
        :label="action === 'download' ? t('shell.attachment.download') : action === 'retry' ? t('shell.attachment.retry') : t('shell.cancel')"
        :data-attachment-action="action"
        @click="act"
      />
      <IconButton v-else-if="full.phase === 'ready' && full.show === 'save'" :icon="download" :label="t('shell.attachment.save')" data-attachment-action="save" @click="emit('save')" />
      <progress v-if="progress !== null" class="att-file__progress" max="100" :value="progress" :aria-label="status"></progress>
    </div>
  </div>
</template>

<style>
@layer components {
  .att {
    display: flex;
    flex-direction: column;
    gap: calc(8 * var(--u));
    min-inline-size: 0;
  }

  .att-image-link {
    display: block;
    max-inline-size: 100%;
    padding: 0;
    border: 0;
    border-radius: calc(12 * var(--u));
    background: none;
    line-height: 0;
    cursor: zoom-in;
  }

  .att-image,
  .video-player__media,
  .att-placeholder {
    display: block;
    inline-size: var(--chat-media);
    max-inline-size: 100%;
    aspect-ratio: 1 / 0.68;
    border-radius: calc(12 * var(--u));
    background-color: var(--_strong, var(--c-surface-container-highest));
    object-fit: cover;
  }

  .att-placeholder {
    display: grid;
    place-items: center;
    color: var(--_quiet, var(--c-on-surface-variant));
  }

  .attachment__sign {
    flex: none;
    inline-size: 28px;
    block-size: 28px;
  }

  .att-voice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: calc(12 * var(--u));
    inline-size: 14.75rem;
    max-inline-size: 100%;
  }

  .att-voice__play {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 44px;
    block-size: 44px;
    padding: 0;
    border: 0;
    border-radius: calc(22 * var(--u));
    background-color: var(--_fg);
    color: var(--_bg);
    --_icon: 26px;
  }

  .att-voice__wave {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    /* A long note has twice the bars: the room between them gives way before they do. */
    gap: min(calc(2.5 * var(--u)), calc(50% / var(--_bars, 32)));
    min-inline-size: 96px;
    block-size: 24px;
  }

  .att-voice__wave > i {
    flex: 1 1 0;
    max-inline-size: 2.5px;
    border-radius: calc(1.2 * var(--u));
    background-color: var(--_quiet, currentColor);
  }

  /* While it plays, what is still to come stands back. */
  .att-voice__wave:has(.is-played) > :not(.is-played) {
    opacity: 0.45;
  }

  .att-voice__wave > i.is-played {
    background-color: currentColor;
  }

  .att-voice__wave[role="slider"] {
    cursor: pointer;
    border-radius: var(--r-small);
  }

  .att-voice__speed {
    flex: none;
    min-inline-size: 40px;
    min-block-size: 28px;
    padding-inline: calc(4 * var(--u));
    border: 0;
    border-radius: calc(14 * var(--u));
    background-color: var(--_strong, transparent);
    color: inherit;
    font: inherit;
    font-size: calc(13 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--sheet-firm);
  }

  .att-voice__time {
    font-size: calc(14 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--sheet-plain);
  }

  .att-file {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: calc(10 * var(--u));
    inline-size: 16.5rem;
    min-inline-size: 100%;
    max-inline-size: 100%;
  }

  .att-file--media {
    grid-template-columns: minmax(0, 1fr) auto;
    inline-size: var(--chat-media);
  }

  /* On the picture, and as high as the sound's own bar: nothing moves when the file is here. */
  .att.is-picture {
    display: grid;
    grid-template-columns: minmax(0, var(--chat-media));
  }

  .att.is-picture > * {
    grid-area: 1 / 1;
  }

  /* The sign stands above the line, never half behind it. */
  .att.is-picture > .att-placeholder {
    padding-block-end: calc(76 * var(--u));
  }

  .att.is-picture > .att-file {
    align-self: end;
    box-sizing: border-box;
    inline-size: auto;
    min-inline-size: 0;
    margin: calc(6 * var(--u));
    padding: calc(4 * var(--u)) calc(10 * var(--u));
    border-radius: calc(8 * var(--u));
    background-color: var(--_bg, var(--c-surface));
  }

  .att-file--sound {
    position: relative;
    min-block-size: 44px;
  }

  .att-file--sound > .att-file__progress {
    position: absolute;
    inset: auto 0 0;
  }

  .att-file .m3-icon-button {
    margin-block: calc(-2 * var(--u));
    margin-inline-end: calc(-4 * var(--u));
    --_fg: var(--_ink, var(--c-on-surface));
  }

  .att-file__sign {
    display: grid;
    place-items: center;
    inline-size: 44px;
    block-size: 44px;
    border-radius: calc(12 * var(--u));
    background-color: var(--_strong, var(--c-surface-container-highest));
    --_icon: 24px;
  }

  .att-file-meta {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }

  .att-file-name {
    font-size: calc(15 * var(--t));
    font-weight: var(--w-620);
    line-height: var(--lh-125);
    overflow-wrap: anywhere;
  }

  .att-file-sub {
    color: var(--_quiet, var(--c-on-surface-variant));
    font-size: calc(13 * var(--t));
    font-weight: var(--w-500);
    line-height: var(--lh-135);
  }

  .att-file__progress {
    grid-column: 1 / -1;
    inline-size: 100%;
    block-size: 4px;
    margin-block-start: calc(8 * var(--u));
    border: 0;
    border-radius: calc(2 * var(--u));
    appearance: none;
    background-color: var(--_strong, var(--c-surface-container-highest));
    color: var(--_ink, var(--c-on-surface));
    overflow: hidden;
  }

  .att-file__progress::-webkit-progress-bar {
    background: none;
  }

  .att-file__progress::-webkit-progress-value {
    border-radius: calc(2 * var(--u));
    background-color: currentColor;
  }

  .att-file__progress::-moz-progress-bar {
    border-radius: calc(2 * var(--u));
    background-color: currentColor;
  }
}
</style>
