<script setup lang="ts">
/**
 * Somebody's shared screen on the stage, whole or filling it. Two buttons on
 * the picture; two fingers, Ctrl and the wheel, or + - 0 zoom, and a mouse
 * finds the zoom beside them.
 */
import { ref, watchEffect } from "vue";
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { desktopWindows, fullscreen as fullscreenIcon, fullscreenExit, pictureInPictureAlt, zoomIn, zoomOut } from "@/ui/icons/symbols";
import { useScreenView } from "./useScreenView";
import type { CallPerson } from "./types";

const props = defineProps<{ person: CallPerson; /** A phone starts filled, and drags to see the rest. */ filled?: boolean }>();
const { t } = useI18n();
const root = ref<HTMLElement | null>(null);
const video = ref<HTMLVideoElement | null>(null);
const shown = useScreenView(root, video, { fill: props.filled === true, ...props.person.screenView });
watchEffect(() => {
  if (video.value && video.value.srcObject !== props.person.stream) video.value.srcObject = props.person.stream;
});
function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "+" || event.key === "=") shown.zoomIn();
  else if (event.key === "-") shown.zoomOut();
  else if (event.key === "0") shown.reset();
  else return;
  event.preventDefault();
}
</script>

<template>
  <div ref="root" class="call-screen" data-call-screen-tile @keydown="onKey">
    <!-- Its arrows scroll it. -->
    <div class="call-screen__view m3-ring-in" role="group" tabindex="0" :aria-label="person.name" :class="{ 'is-fill': shown.fill.value && shown.view.zoom === 1 }">
      <video
        ref="video"
        :class="['call-screen__media', { 'is-fill': shown.fill.value, 'is-zoomed': shown.view.zoom > 1 }]"
        :style="shown.style.value"
        autoplay
        playsinline
        :aria-label="t('call.remoteVideo', { name: person.name })"
        data-call-screen
        @wheel="shown.onWheel"
        @pointerdown="shown.onPointerDown"
        @pointermove="shown.onPointerMove"
        @pointerup="shown.onPointerEnd"
        @pointercancel="shown.onPointerEnd"
      />
    </div>
    <div class="call-screen__tools" role="toolbar" :aria-label="t('call.screen.view.tools')">
      <span class="call-screen__more">
        <button v-if="shown.view.zoom > 1" type="button" class="call-screen__tool m3-interactive m3-ring" :aria-label="`${t('call.screen.view.reset')} ${Math.round(shown.view.zoom * 100)}%`" data-screen-zoom-reset @click="shown.reset">{{ Math.round(shown.view.zoom * 100) }}%</button>
        <button type="button" class="call-screen__tool m3-interactive m3-ring" :aria-label="t('call.screen.view.zoomOut')" :disabled="shown.view.zoom <= 1" data-screen-zoom-out @click="shown.zoomOut"><MaterialSymbol class="m3-icon" :icon="zoomOut" /></button>
        <button type="button" class="call-screen__tool m3-interactive m3-ring" :aria-label="t('call.screen.view.zoomIn')" :disabled="shown.view.zoom >= 4" data-screen-zoom-in @click="shown.zoomIn"><MaterialSymbol class="m3-icon" :icon="zoomIn" /></button>
        <button v-if="shown.popOutSupported" type="button" class="call-screen__tool m3-interactive m3-ring" :aria-label="t(shown.popped.value ? 'call.screen.view.popIn' : 'call.screen.view.popOut')" data-screen-popout @click="shown.popOut"><MaterialSymbol class="m3-icon" :icon="pictureInPictureAlt" /></button>
      </span>
      <button type="button" class="call-screen__tool m3-interactive m3-ring" :aria-label="t(shown.fullscreen.value ? 'call.screen.view.exitFullscreen' : 'call.screen.view.fullscreen')" data-screen-fullscreen @click="shown.toggleFullscreen"><MaterialSymbol class="m3-icon" :icon="shown.fullscreen.value ? fullscreenExit : fullscreenIcon" /></button>
      <button type="button" class="call-screen__tool m3-interactive m3-ring" :aria-label="t(shown.fill.value ? 'call.screen.view.fill' : 'call.screen.view.fit')" :aria-pressed="shown.fill.value" data-screen-fit @click="shown.toggleFit"><MaterialSymbol class="m3-icon" :icon="desktopWindows" /></button>
    </div>
  </div>
</template>

<style>
@layer components {
  .call-screen {
    position: relative;
    inline-size: 100%;
    block-size: 100%;
    overflow: hidden;
    border-radius: calc(18 * var(--u));
  }

  .call-screen__view {
    inline-size: 100%;
    block-size: 100%;
    overflow: hidden;
  }

  /* Filled, one finger goes along the screen. */
  .call-screen__view.is-fill {
    overflow: auto hidden;
    scrollbar-width: none;
  }

  /* Shown whole: its edges may hold what matters. */
  .call-screen__media {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: contain;
    touch-action: none;
  }

  .call-screen__media.is-fill {
    inline-size: auto;
    max-inline-size: none;
    min-inline-size: 100%;
    object-fit: cover;
    touch-action: pan-x;
  }

  .call-screen__media.is-zoomed {
    cursor: grab;
  }

  .call-screen__tools,
  .call-screen__more {
    display: flex;
    gap: calc(4 * var(--u));
  }

  .call-screen__tools {
    position: absolute;
    inset-block-end: calc(10 * var(--u));
    inset-inline-end: calc(10 * var(--u));
  }

  /* On a shared picture of any colour: always black and white. */
  .call-screen__tool {
    position: relative;
    display: grid;
    place-items: center;
    min-inline-size: 48px;
    min-block-size: 48px;
    padding: 0 calc(4 * var(--u));
    border: 0;
    border-radius: calc(16 * var(--u));
    background-color: var(--c-shadow);
    color: var(--c-on-avatar-blue);
    font-family: inherit;
    font-size: calc(14 * var(--t));
    font-weight: var(--sheet-firm);
    --_icon: 24px;
  }

  .call-screen__tool:disabled > * {
    opacity: 0.5;
  }

  @media (hover: hover) {
    .call-screen:not(:hover, :focus-within) .call-screen__more {
      opacity: 0;
    }
  }

  @media (hover: none) {
    .call-screen__more {
      display: none;
    }
  }
}
</style>
