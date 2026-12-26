<script setup lang="ts">
/**
 * The phone's bar. The open place is a tab of the page itself: its colour
 * runs down into the bar and widens into it with hollow corners. The tab is
 * two halves, each moved by its own spring, so it slides and stretches with
 * transforms alone. A tap on the open place asks for `again` (back to the
 * top). With large text the labels stop at the width of their place, and a
 * long press shows the whole name large.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { NavItem } from "@/ui/m3/types";
import { numberFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import { jumpTo, springTo } from "@/ui/motion/spring";
import { halfPath, tabEdges } from "./placeBar";
import "@/styles/sheets.css";

const props = withDefaults(defineProps<{ items: readonly NavItem[]; label: string; /** The sheet the page ends on, when it is not the plain ground. */ ground?: string }>(), { ground: "" });
const open = defineModel<string>({ required: true });
const emit = defineEmits<{ again: [] }>();
const { locale } = useI18n();

const root = useTemplateRef<HTMLElement>("root");
const left = useTemplateRef<HTMLElement>("left");
const right = useTemplateRef<HTMLElement>("right");
const box = ref({ width: 0, height: 58 });
const at = computed(() => props.items.findIndex((item) => item.id === open.value));
const place = computed(() => box.value.width / Math.max(1, props.items.length));
/** Wide enough to cover each other at the furthest stretch. */
const half = computed(() => Math.max(48, place.value * 0.75));
const path = computed(() => halfPath(half.value, box.value.height - 4));
const count = (n: number): string => (n > 99 ? `${numberFormat(locale.value).format(99)}+` : numberFormat(locale.value).format(n));

let shown = [0, 0];
function put(slide: boolean): void {
  if (!left.value || !right.value || at.value < 0 || !box.value.width) return;
  const rtl = root.value !== null && getComputedStyle(root.value).direction === "rtl";
  const last = props.items.length - 1;
  const [a, b] = tabEdges(rtl ? last - at.value : at.value, props.items.length, box.value.width);
  if (slide) {
    springTo(left.value, { property: "translateX", to: a, spring: "default-spatial" }, shown[0] ?? a);
    springTo(right.value, { property: "translateX", to: b, spring: "default-spatial" }, shown[1] ?? b);
  } else {
    jumpTo(left.value, "translateX", a);
    jumpTo(right.value, "translateX", b);
  }
  shown = [a, b];
}

let sizes: ResizeObserver | null = null;
onMounted(() => {
  if (!root.value) return;
  sizes = new ResizeObserver(([entry]) => {
    if (!entry) return;
    // The content box: the safe area below is not part of the tab.
    box.value = { width: entry.contentRect.width, height: entry.contentRect.height };
    put(false);
  });
  sizes.observe(root.value);
});
onBeforeUnmount(() => {
  sizes?.disconnect();
  release();
});
watch(at, () => put(true), { flush: "post" });

function choose(id: string): void {
  if (named.value) return;
  if (id === open.value) emit("again");
  else open.value = id;
}

const HOLD_MS = 450;
const named = ref<NavItem | null>(null);
let holding: ReturnType<typeof setTimeout> | undefined;
function hold(item: NavItem): void {
  release();
  if (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) <= 20) return;
  holding = setTimeout(() => (named.value = item), HOLD_MS);
}
/** After the click that ends a long press: it must not change the place. */
function release(): void {
  clearTimeout(holding);
  if (named.value) setTimeout(() => (named.value = null));
}
</script>

<template>
  <nav ref="root" class="place-bar" :aria-label="props.label">
    <span class="place-bar__tab" aria-hidden="true" :data-sheet="props.ground || undefined">
      <span ref="left" class="place-bar__half"><svg :width="half" :height="box.height"><path class="place-bar__fill motion-state" :d="`${path}V0Z`" /><path class="place-bar__edge" :d="path" /></svg></span>
      <span ref="right" class="place-bar__half place-bar__half--end"><svg :width="half" :height="box.height"><path class="place-bar__fill motion-state" :d="`${path}V0Z`" /><path class="place-bar__edge" :d="path" /></svg></span>
    </span>
    <button
      v-for="item in props.items"
      :key="item.id"
      type="button"
      :data-place="item.id"
      :class="['place-bar__item', 'm3-interactive', 'motion-state', { 'is-open': item.id === open, 'on-sheet': item.id === open && props.ground }]"
      :style="{ '--_letters': item.label.length }"
      :aria-current="item.id === open ? 'page' : undefined"
      @click="choose(item.id)"
      @pointerdown="hold(item)"
      @pointerup="release"
      @pointercancel="release"
      @pointerleave="release"
      @contextmenu.prevent
    >
      <span class="place-bar__press motion-state" aria-hidden="true"></span>
      <MaterialSymbol class="m3-icon place-bar__icon motion-state" :icon="item.icon" :filled="item.id === open" />
      <span class="place-bar__label">{{ item.label }}</span>
      <span v-if="typeof item.badge === 'number'" class="place-bar__count">{{ count(item.badge) }}</span>
    </button>
    <span v-if="named" class="place-bar__name" aria-hidden="true"><MaterialSymbol class="m3-icon" :icon="named.icon" filled />{{ named.label }}</span>
  </nav>
</template>

<style>
@layer components {
  .place-bar {
    position: relative;
    display: flex;
    min-block-size: 58px;
    padding-block-end: var(--app-safe-bottom);
    background-color: var(--c-surface-container-high);
    color: var(--c-on-surface-variant);
  }

  .place-bar__tab {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    --_f: var(--c-surface);
  }

  .place-bar__tab[data-sheet] {
    background: none;
  }

  .place-bar__half {
    position: absolute;
    inset-block-start: 0;
    left: 0;
  }

  .place-bar__half svg {
    display: block;
    overflow: visible;
  }

  .place-bar__half--end svg {
    scale: -1 1;
    transform-origin: 0 0;
  }

  .place-bar__fill {
    fill: var(--_f);
  }

  .place-bar__edge {
    fill: none;
    stroke: transparent;
    stroke-width: 1.5px;
  }

  /* The two grounds are told apart by a line where their contrast is not enough. */
  :root[data-contrast="high"] .place-bar__edge {
    stroke: var(--c-on-surface);
  }

  .place-bar__item {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    align-items: center;
    min-inline-size: 0;
    padding: calc(6 * var(--u)) 0;
    border: 0;
    background: none;
    color: inherit;
    font-family: var(--font);
    container-type: inline-size;
    touch-action: manipulation;
    user-select: none;
    --_icon: min(32px, 1.5rem);
  }

  .place-bar__label {
    margin-block-start: calc(5 * var(--u));
    font-size: min(0.75rem, calc((100cqi - 12px) / (var(--_letters) * 0.52)));
    font-weight: var(--place-label);
    line-height: var(--sheet-line);
    white-space: nowrap;
  }

  .place-bar__item.is-open {
    color: var(--c-on-surface);
  }

  .place-bar__item.is-open .place-bar__label {
    font-weight: var(--place-label-open);
  }

  .place-bar__item.is-open .place-bar__icon {
    color: var(--c-primary);
  }

  .place-bar__item.on-sheet,
  .place-bar__item.on-sheet .place-bar__icon {
    color: var(--sheet-ink);
  }

  .place-bar__press {
    position: absolute;
    inset: 4px;
    border-radius: var(--r-large);
    background-color: currentcolor;
    opacity: 0;
  }

  .place-bar__item:hover .place-bar__press {
    opacity: var(--state-hover);
  }

  .place-bar__item:active .place-bar__press {
    opacity: var(--state-pressed);
  }

  .place-bar__item:active .place-bar__icon {
    scale: 0.92;
  }

  .place-bar__item:focus-visible {
    outline: 3px solid var(--c-secondary);
    outline-offset: -5px;
    border-radius: calc(18 * var(--u));
  }

  .place-bar__count {
    position: absolute;
    inset-block-start: 2px;
    inset-inline-start: calc(50% + var(--_icon) / 2 + 1px);
    font-size: min(16px, calc(12 * var(--t)));
    font-weight: var(--sheet-bold);
    font-variant-numeric: tabular-nums;
    line-height: var(--sheet-line);
  }

  .place-bar__name {
    position: fixed;
    inset: auto var(--s-24) calc(100px + var(--app-safe-bottom));
    z-index: var(--layer-modal);
    display: grid;
    justify-items: center;
    gap: var(--s-8);
    padding: var(--s-24);
    border-radius: var(--r-extra-large);
    background-color: var(--c-surface-container-highest);
    color: var(--c-on-surface);
    font: var(--t-headline-small);
    --_icon: 64px;
  }
}
</style>
