<script setup lang="ts">
/**
 * The status, on a tab that comes out of the picture. The tab is cut to the
 * picture's own outline, so nothing of it shows through a transparent one.
 * A long sentence passes twice, then rests; with reduced motion it
 * takes two lines.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, edit } from "@/ui/icons/symbols";
import type { StatusKind } from "@/qxp2/protocol";
import StatusGlyph from "./StatusGlyph.vue";

const props = withDefaults(defineProps<{ kind?: StatusKind | "none"; text?: string; own?: boolean; editing?: boolean }>(), { kind: "none", text: "", own: false, editing: false });
const emit = defineEmits<{ edit: []; done: []; type: [value: string] }>();
const { t } = useI18n();

const seen = () => props.kind !== "none" && props.kind !== "invisible";
const words = () => (seen() ? props.text || t(`profileEditor.status.${props.kind as StatusKind}`) : "");

const root = useTemplateRef<HTMLElement>("root");
const line = useTemplateRef<HTMLElement>("line");
const still = ref(false);
/** The pass of a long sentence: how far one turn goes, and how long it takes. */
const pass = ref<Record<string, string> | null>(null);

/** Cuts the tab along the picture's outline. */
function cut(): void {
  const tab = root.value;
  const photo = tab?.closest(".pf__top")?.querySelector<HTMLElement>(".pf__photo .avatar");
  if (!tab || !photo || !photo.offsetWidth) return;
  const outline = getComputedStyle(photo).clipPath.match(/[\d.]+% [\d.]+%/g);
  if (!outline) return;
  const a = photo.getBoundingClientRect();
  const b = tab.getBoundingClientRect();
  const points = outline.map((pair) => {
    const [u = 0, v = 0] = pair.split(" ").map(Number.parseFloat);
    return `${(u * a.width) / 100 + a.left - b.left}px ${(v * a.height) / 100 + a.top - b.top}px`;
  });
  const out = "-300px -200px, 2000px -200px, 2000px 400px, -300px 400px, -300px -200px";
  tab.style.clipPath = `polygon(evenodd, ${out}, ${points.join(", ")}, ${points[0] ?? ""}, -300px -200px)`;
}

/** Two turns at 42 px a second, after 1.1 s (motion.css). */
async function scroll(): Promise<void> {
  pass.value = null;
  still.value = document.documentElement.dataset["motion"] !== undefined || matchMedia("(prefers-reduced-motion: reduce)").matches;
  await nextTick();
  const text = line.value;
  const view = text?.parentElement;
  const first = text?.firstElementChild as HTMLElement | null | undefined;
  if (!text || !view || !first || still.value || first.offsetWidth <= view.clientWidth + 1) return;
  const turn = (text.lastElementChild as HTMLElement).offsetLeft - first.offsetLeft;
  pass.value = { "--_turn": `${-turn}px`, "--_time": `${turn / 42}s` };
}

let watched: ResizeObserver | undefined;
onMounted(() => {
  watched = new ResizeObserver(() => { cut(); void scroll(); });
  if (root.value) watched.observe(root.value);
  const photo = root.value?.closest(".pf__top")?.querySelector(".pf__photo");
  if (photo) watched.observe(photo);
});
watch([() => props.kind, () => props.text, () => props.editing], () => void nextTick(() => { cut(); void scroll(); }));
onBeforeUnmount(() => watched?.disconnect());
</script>

<template>
  <span v-if="own || seen()" ref="root" class="status-tab">
    <span v-if="editing" class="status-tab__tab is-writing">
      <input class="status-tab__input" :value="seen() ? text : ''" dir="auto" autocomplete="off" :placeholder="t('profileEditor.statusText')" :aria-label="t('profileEditor.statusText')" data-profile-status-text @input="emit('type', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="emit('done')" />
      <button type="button" class="status-tab__socket" :aria-label="t('profileBlocks.done')" data-profile-status-done @click="emit('done')"><MaterialSymbol class="m3-icon" :icon="check" /></button>
    </span>
    <component :is="own ? 'button' : 'span'" v-else :type="own ? 'button' : undefined" class="status-tab__tab motion-tab" :class="{ 'is-still': still }" :aria-label="own ? `${t('profileEditor.statusLabel')}, ${words() || t('profileEditor.status.none')}` : undefined" :data-profile-status="own ? '' : undefined" @click="own && emit('edit')">
      <span class="status-tab__window">
        <span ref="line" class="status-tab__line" :class="{ 'motion-marquee': pass }" :style="pass ?? undefined" dir="auto"><span>{{ words() || t("profileEditor.statusLabel") }}</span><span v-if="!still" class="status-tab__again" aria-hidden="true" :data-words="words() || t('profileEditor.statusLabel')"></span></span>
      </span>
      <span class="status-tab__socket"><StatusGlyph v-if="seen()" :kind="kind ?? 'none'" /><MaterialSymbol v-else class="m3-icon" :icon="edit" /></span>
    </component>
  </span>
</template>

<style>
@layer components {
  .status-tab {
    display: block;
    inline-size: 100%;
    margin-block-end: var(--s-4);
  }

  /* It starts under the picture, where the cut hides it. */
  .status-tab__tab {
    --_tuck: calc(var(--s-48) + var(--s-8));

    display: flex;
    align-items: center;
    gap: var(--s-8);
    box-sizing: border-box;
    inline-size: fit-content;
    max-inline-size: calc(100% + var(--_tuck));
    min-block-size: var(--s-32);
    margin-inline-start: calc(-1 * var(--_tuck));
    padding: var(--s-2) var(--s-4) var(--s-2) calc(var(--_tuck) + var(--s-12));
    border: 1px solid transparent;
    border-radius: 0 var(--r-small) var(--r-small) 0;
    background-color: var(--_sheet, var(--c-primary-container));
    color: var(--_sheet-ink, var(--c-on-primary-container));
    font: var(--t-title-small);
    text-align: start;
  }

  button.status-tab__tab {
    min-block-size: var(--target-min);
    cursor: pointer;
  }

  .status-tab__window {
    overflow: hidden;
    min-inline-size: 0;
    white-space: nowrap;
  }

  .status-tab__line {
    display: inline-flex;
    gap: var(--s-48);
  }

  .status-tab__again::after {
    content: attr(data-words) / "";
  }

  .status-tab__tab.is-still .status-tab__window {
    white-space: normal;
  }

  /* Whole, on as many lines as it takes: two at the usual text size. */
  .status-tab__tab.is-still .status-tab__line {
    display: block;
    overflow-wrap: anywhere;
  }

  .status-tab__socket {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: var(--s-24);
    block-size: var(--s-24);
    padding: 0;
    border: 0;
    border-radius: var(--r-full);
    background-color: var(--c-surface);
    color: var(--c-on-surface);
    --_icon: var(--s-16);
  }

  button.status-tab__socket {
    inline-size: var(--target-min);
    block-size: var(--target-min);
    cursor: pointer;
  }

  .status-tab__tab .status-tab__input {
    min-inline-size: 0;
    inline-size: 15rem;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
  }

  /* Under the picture, nothing to come out of. */
  @container (width < 18.5rem) {
    .status-tab__tab {
      --_tuck: 0px;

      border-radius: var(--r-small);
    }
  }
}
</style>
