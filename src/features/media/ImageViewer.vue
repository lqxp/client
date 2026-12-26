<script setup lang="ts">
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { close as closeSign, download as downloadSign, zoomIn as zoomInSign, zoomOut as zoomOutSign } from "@/ui/icons/symbols";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { springTo } from "@/ui/motion/spring";
import { useModalFocus } from "@/ui/focusTrap";

const props = defineProps({
  src: { type: String, required: true },
  filename: { type: String, default: "Image" },
  sizeLabel: { type: String, default: "" }
});

const { t } = inject<ReturnType<typeof useI18n>>("i18n") ?? useI18n();

const emit = defineEmits(["close"]);

const scale = ref(1);
const dialog = ref<HTMLElement | null>(null);
// Modal: focus moves in, Tab stays in, and goes back to the photo on close.
useModalFocus(dialog);
const image = ref<HTMLImageElement | null>(null);

// Quick clicks on zoom retarget the running spring instead of queueing.
watch(scale, (to, from) => {
  if (image.value) springTo(image.value, { property: "scale", to, spring: "fast-spatial" }, from);
});

const scaleLabel = computed(() => `${Math.round(scale.value * 100)}%`);

const downloadFilename = computed(() => {
  const raw = String(props.filename || "Image").trim() || "Image";
  if (/\.[a-z0-9]{2,8}$/i.test(raw)) return raw;
  const src = String(props.src || "");
  const cleanPath = src.split("?")[0]?.split("#")[0] || "";
  const extFromPath = cleanPath.match(/\.([a-z0-9]{2,8})$/i)?.[1];
  if (extFromPath) return `${raw}.${extFromPath}`;
  if (src.startsWith("data:image/")) {
    const extFromData = src.match(/^data:image\/([a-z0-9+.-]+);/i)?.[1]?.replace("jpeg", "jpg");
    if (extFromData) return `${raw}.${extFromData}`;
  }
  return `${raw}.png`;
});

/**
 * Leaving starts the exit and the parent hears about it only once the exit
 * has played, so it can unmount us without cutting the motion off.
 */
const visible = ref(true);

function close() {
  visible.value = false;
}

function zoomIn() {
  scale.value = Math.min(3, Number((scale.value + 0.25).toFixed(2)));
}

function zoomOut() {
  scale.value = Math.max(0.5, Number((scale.value - 0.25).toFixed(2)));
}

function resetZoom() {
  scale.value = 1;
}

function download() {
  const a = document.createElement("a");
  a.href = props.src;
  a.download = downloadFilename.value;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") close();
  if ((event.ctrlKey || event.metaKey) && event.key === "+") {
    event.preventDefault();
    zoomIn();
  }
  if ((event.ctrlKey || event.metaKey) && event.key === "-") {
    event.preventDefault();
    zoomOut();
  }
  if ((event.ctrlKey || event.metaKey) && event.key === "0") {
    event.preventDefault();
    resetZoom();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <Teleport to="body">
    <MotionTransition kind="overlay" appear
      @after-leave="emit('close')">
    <div v-if="visible" ref="dialog" class="image-viewer motion-overlay" role="dialog" aria-modal="true" :aria-label="t('imageViewer.dialogLabel', { name: filename })">
      <button class="image-viewer__scrim" type="button" :aria-label="t('imageViewer.close')" @click="close"></button>

      <div class="image-viewer__toolbar" role="toolbar" :aria-label="t('imageViewer.controls')">
        <button class="motion-state" type="button" :aria-label="t('imageViewer.zoomOut')" @click="zoomOut">
          <MaterialSymbol :icon="zoomOutSign" />
        </button>
        <button class="motion-state" type="button" :aria-label="t('imageViewer.resetZoom')" @click="resetZoom">{{ scaleLabel }}</button>
        <button class="motion-state" type="button" :aria-label="t('imageViewer.zoomIn')" @click="zoomIn">
          <MaterialSymbol :icon="zoomInSign" />
        </button>
        <button class="motion-state" type="button" :aria-label="t('imageViewer.download')" @click="download">
          <MaterialSymbol :icon="downloadSign" />
        </button>
        <button class="motion-state" type="button" :aria-label="t('imageViewer.close')" @click="close">
          <MaterialSymbol :icon="closeSign" />
        </button>
      </div>

      <figure class="image-viewer__stage motion-panel" @click.self="close">
        <img
          :src="src"
          :alt="filename"
          ref="image"
          class="image-viewer__image"
        />
        <figcaption class="image-viewer__caption">
          <span>{{ filename }}</span>
          <span v-if="sizeLabel">{{ sizeLabel }}</span>
        </figcaption>
      </figure>
    </div>
    </MotionTransition>
  </Teleport>
</template>

<style>
@layer components {
  /* Over everything, on a plain scrim: no blur behind it. */
  .image-viewer {
    position: fixed;
    inset: 0;
    z-index: 1;
    display: grid;
    place-items: center;
    padding: var(--s-64) var(--s-16) var(--s-24);
  }

  .image-viewer__scrim {
    position: absolute;
    inset: 0;
    background-color: var(--c-scrim);
    cursor: zoom-out;
  }

  .image-viewer__toolbar,
  .image-viewer__caption {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    max-inline-size: 100%;
    padding: var(--s-4);
    border-radius: var(--r-large);
    background-color: var(--c-inverse-surface);
    color: var(--c-inverse-on-surface);
    font: var(--t-label-medium);
  }

  .image-viewer__toolbar {
    position: absolute;
    inset-block-start: calc(var(--s-16) + var(--app-safe-top));
    inset-inline-end: var(--s-16);
  }

  .image-viewer__toolbar button {
    display: inline-grid;
    place-items: center;
    min-inline-size: var(--button-height-s);
    block-size: var(--button-height-s);
    border-radius: var(--r-medium);
    font-variant-numeric: tabular-nums;
  }

  .image-viewer__toolbar svg {
    inline-size: var(--s-20);
    block-size: var(--s-20);
  }

  .image-viewer__stage {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-12);
    max-inline-size: 100%;
    margin: 0;
  }

  .image-viewer__image {
    max-inline-size: 100%;
    max-block-size: calc(var(--app-viewport-height) - 3 * var(--s-64));
    object-fit: contain;
    border-radius: var(--r-medium);
  }

  .image-viewer__caption {
    padding-inline: var(--s-12);
    white-space: nowrap;
  }

  .image-viewer__caption > span:first-child {
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
