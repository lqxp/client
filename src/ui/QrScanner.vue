<script setup lang="ts">
/**
 * Reads a QR code from the camera (when the browser grants it) or from a
 * picture chosen by the user. Frames never leave the page.
 */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import { useQrCamera } from "@/ui/useQrCamera";

const emit = defineEmits<{ scanned: [text: string] }>();
const { t } = useI18n();

const picture = ref<HTMLInputElement | null>(null);
const { video, scanning, problem, startCamera, stop, onPicture } = useQrCamera((text) => emit("scanned", text));
</script>

<template>
  <div class="ui-qr-scanner">
    <video v-show="scanning" ref="video" class="ui-qr-scanner__video" muted playsinline :aria-label="t('qr.cameraView')" />
    <div class="ui-qr-scanner__actions">
      <Button v-if="!scanning" variant="tonal" @click="startCamera">{{ t("qr.useCamera") }}</Button>
      <Button v-else variant="tonal" @click="stop">{{ t("qr.stopCamera") }}</Button>
      <Button variant="outlined" @click="picture?.click()">{{ t("qr.choosePicture") }}</Button>
      <input ref="picture" type="file" accept="image/*" class="m3-visually-hidden" tabindex="-1" aria-hidden="true" data-qr-picture @change="onPicture" />
    </div>
    <p v-if="problem" class="settings-block__error" role="alert">{{ t(`qr.problem.${problem}`) }}</p>
  </div>
</template>

<style>
@layer components {
  .ui-qr-scanner__video {
    display: block;
    inline-size: 100%;
    aspect-ratio: 1;
    max-block-size: calc(var(--s-64) * 5);
    border-radius: var(--r-extra-large);
    background-color: var(--c-scrim);
    object-fit: cover;
  }

  .ui-qr-scanner__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8);
    margin-block: var(--s-8);
  }
}
</style>
