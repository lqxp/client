<script setup lang="ts">
/**
 * Modal sheet: a bottom sheet on the lower edge at every width, never a
 * centred dialog. On a wide window it is centred over the content
 * pane (the frame's detail), at most --sheet-max wide. ModalShell owns the scrim, focus (taken, kept
 * inside, given back) and Escape. A dialog has a close button, so a screen
 * reader user never needs the gesture; an alert dialog closes through its
 * own actions, as Material's basic dialog does.
 *
 * With `bareHead` the content names itself: the title only names the dialog,
 * and the close button floats over the top of the content.
 *
 * The panel's translate belongs to spring.ts alone: it never takes
 * .motion-panel, so motion.css does not animate it too. The panel rests on
 * one of three stops (sheetStops.ts): full, half (only for detent "half" or
 * "full", which make it as tall as the window allows; a "half" sheet does so
 * and opens there on a phone only, wider it is as tall as its content) and hidden. It follows
 * a finger or a mouse on the handle, and a finger anywhere once the content
 * is scrolled to its top or, at the half stop, any upward pull. The handle is
 * a button: Enter or Space switch between half and full, the arrows too.
 *
 * Under reduced motion the panel does not move: it fades with the scrim.
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import ModalShell from "@/ui/ModalShell.vue";
import { sheetHost } from "./sheetHost";
import IconButton from "./IconButton.vue";
import { close } from "@/ui/icons/symbols";
import { useI18n } from "@/composables/useI18n";
import { tokenSource } from "@/design/tokens";
import { jumpTo, reducedMotion, springTo } from "@/ui/motion/spring";
import { COMPACT_WINDOW, offsetOf, settleStop, sheetStops, type SheetStop, type SheetStops } from "./sheetStops";
import "./m3.css";

defineOptions({ inheritAttrs: false });

export type SheetDetent = "content" | "half" | "full";


const props = withDefaults(defineProps<{ open: boolean; title: string; detent?: SheetDetent; role?: "dialog" | "alertdialog"; bareHead?: boolean }>(), {
  detent: "content",
  role: "dialog",
});
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const titleId = useId();
const host = inject(sheetHost, null);
const teleportTo = computed<HTMLElement | string>(() => host?.value ?? "body");

const { threshold: THRESHOLD, fling: FLING } = tokenSource.components.sheet;
/** A finger that stood still this long before lifting has no fling left. */
const STILL_MS = 100;
const SLOP = 6;

const panel = ref<HTMLElement | null>(null);
const stop = ref<SheetStop>("full");
/** A phone: a "half" sheet is as tall as the window allows, to rest at half. Wider, it is as tall as its content. */
const compact = ref(typeof matchMedia === "function" && matchMedia(COMPACT_WINDOW).matches);
const tall = (): boolean => props.detent === "full" || (props.detent === "half" && compact.value);
// The panel last placed, while on screen or on its way out: a reopen then
// turns it back from where it is instead of starting from the edge.
let shown: HTMLElement | null = null;

function measure(el: HTMLElement): SheetStops {
  return sheetStops(el.offsetHeight, document.documentElement.clientHeight, tall());
}

/** Half height first on a phone only: a pointer cannot pull the rest into view as a finger does. */
function restingStop(stops: SheetStops): SheetStop {
  return props.detent === "half" && stops.half !== null && compact.value ? "half" : "full";
}

function offsetNow(el: HTMLElement): number {
  return Number.parseFloat(getComputedStyle(el).translate.split(" ")[1] ?? "0") || 0;
}

/** Springs the panel to `to`; under reduced motion it is put there at once. */
function moveTo(el: HTMLElement, to: SheetStop, velocity = 0, from = offsetNow(el)): Animation | null {
  stop.value = to;
  const offset = offsetOf(measure(el), to);
  if (reducedMotion()) {
    jumpTo(el, "translateY", offset);
    return null;
  }
  return springTo(el, { property: "translateY", to: offset, spring: "default-spatial" }, from, velocity);
}

/** Narrows the scrim's free area to the content pane, so the sheet centres over it. */
function overPane(el: HTMLElement): void {
  const scrim = el.parentElement;
  // Over a call, the call is the pane.
  const pane = host?.value ? undefined : document.querySelector(".app-frame__detail")?.getBoundingClientRect();
  if (!scrim) return;
  const wide = pane !== undefined && pane.width > 0;
  scrim.style.paddingLeft = wide ? `${pane.left}px` : "";
  scrim.style.paddingRight = wide ? `${document.documentElement.clientWidth - pane.right}px` : "";
}

async function place(open: boolean): Promise<void> {
  await nextTick();
  const el = panel.value;
  if (!el) return;
  if (open) {
    overPane(el);
    const stops = measure(el);
    // A fresh panel rises from the edge; one still on screen turns back from where it is.
    moveTo(el, restingStop(stops), 0, shown === el ? offsetNow(el) : stops.hidden);
    shown = el;
    return;
  }
  // Under reduced motion the panel stays and fades out with the scrim.
  const leaving = shown === el && !reducedMotion() ? moveTo(el, "hidden") : null;
  if (!leaving) shown = null;
  leaving?.addEventListener("finish", () => {
    if (!props.open) shown = null;
  });
}

watch(() => props.open, (open) => void place(open), { immediate: true });
watch(() => props.detent, () => {
  if (props.open) void place(true);
});

async function onResize(): Promise<void> {
  compact.value = matchMedia(COMPACT_WINDOW).matches;
  await nextTick();
  const el = panel.value;
  if (!el || !props.open || drag) return;
  overPane(el);
  // Widened past a phone: a half-open sheet opens whole, out of a finger's reach no more.
  if (stop.value === "half") stop.value = restingStop(measure(el));
  jumpTo(el, "translateY", offsetOf(measure(el), stop.value));
}

const resized = (): void => void onResize();
onMounted(() => window.addEventListener("resize", resized));
onBeforeUnmount(() => window.removeEventListener("resize", resized));

interface Drag {
  readonly from: SheetStop;
  readonly startY: number;
  readonly startOffset: number;
  lastY: number;
  lastT: number;
  velocity: number;
}
let drag: Drag | null = null;
let draggedHandle = false;

function begin(y: number, time: number): void {
  const el = panel.value;
  if (!el) return;
  drag = { from: stop.value, startY: y, startOffset: offsetNow(el), lastY: y, lastT: time, velocity: 0 };
}

function follow(y: number, time: number): void {
  const el = panel.value;
  if (!drag || !el) return;
  const elapsed = time - drag.lastT;
  // px per ms between events, px per s for the spring.
  if (elapsed > 0) drag.velocity = ((y - drag.lastY) / elapsed) * 1000;
  drag.lastY = y;
  drag.lastT = time;
  jumpTo(el, "translateY", Math.max(0, drag.startOffset + y - drag.startY));
}

function release(time: number): void {
  const el = panel.value;
  const ended = drag;
  drag = null;
  if (!ended || !el) return;
  const velocity = time - ended.lastT > STILL_MS ? 0 : ended.velocity;
  const position = Math.max(0, ended.startOffset + ended.lastY - ended.startY);
  const target = settleStop(measure(el), ended.from, position, velocity, THRESHOLD, FLING);
  moveTo(el, target, velocity);
  if (target === "hidden") emit("close");
}

function onHandleDown(event: PointerEvent): void {
  if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return;
  event.currentTarget.setPointerCapture(event.pointerId);
  draggedHandle = false;
  begin(event.clientY, event.timeStamp);
}

function onHandleMove(event: PointerEvent): void {
  if (!drag) return;
  if (Math.abs(event.clientY - drag.startY) > SLOP) draggedHandle = true;
  if (draggedHandle) follow(event.clientY, event.timeStamp);
}

function onHandleUp(event: PointerEvent): void {
  if (draggedHandle) release(event.timeStamp);
  else drag = null;
}

function toggle(event: MouseEvent): void {
  const el = panel.value;
  // The click that ends a drag; a key press (detail 0) always toggles.
  const afterDrag = draggedHandle && event.detail > 0;
  draggedHandle = false;
  if (afterDrag) return;
  if (el && measure(el).half !== null) moveTo(el, stop.value === "half" ? "full" : "half");
}

function onHandleKey(event: KeyboardEvent): void {
  const el = panel.value;
  if (!el || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
  event.preventDefault();
  if (event.key === "ArrowUp") moveTo(el, "full");
  else if (measure(el).half !== null) moveTo(el, "half");
}

/** How far the scrollable box under the finger is from its top. */
function scrolledBy(target: EventTarget | null, sheet: HTMLElement): number {
  for (let node = target instanceof Element ? target : null; node && node !== sheet; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight && node.scrollTop > 0) return node.scrollTop;
  }
  return 0;
}

let touchStart: { x: number; y: number; t: number } | null = null;

function onTouchStart(event: TouchEvent): void {
  const touch = event.touches[0];
  const onHandle = event.target instanceof Element && event.target.closest(".m3-sheet__handle");
  touchStart = event.touches.length === 1 && touch && !onHandle ? { x: touch.clientX, y: touch.clientY, t: event.timeStamp } : null;
}

function onTouchMove(event: TouchEvent): void {
  const touch = event.touches[0];
  const sheet = panel.value;
  if (!touch || !sheet) return;
  if (!drag && touchStart) {
    const dy = touch.clientY - touchStart.y;
    const dx = touch.clientX - touchStart.x;
    if (Math.abs(dy) < SLOP && Math.abs(dx) < SLOP) return;
    const vertical = Math.abs(dy) > Math.abs(dx);
    const pull = vertical && ((dy > 0 && scrolledBy(event.target, sheet) <= 0) || (dy < 0 && stop.value === "half"));
    if (pull) begin(touchStart.y, touchStart.t);
    touchStart = null;
  }
  if (!drag) return;
  event.preventDefault();
  follow(touch.clientY, event.timeStamp);
}

function onTouchEnd(event: TouchEvent): void {
  touchStart = null;
  if (drag) release(event.timeStamp);
}
</script>

<template>
  <Teleport :to="teleportTo">
    <ModalShell :open="props.open" :backdrop-class="'m3-sheet-scrim'" @close="emit('close')">
      <section
        ref="panel"
        v-bind="$attrs"
        :class="['m3-sheet', { 'm3-sheet--tall': tall(), 'm3-sheet--bare-head': props.bareHead }]"
        :role="props.role"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        @touchstart.passive="onTouchStart"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchEnd"
      >
        <button
          v-if="props.detent !== 'content'"
          type="button"
          class="m3-sheet__handle m3-interactive"
          :aria-label="stop === 'half' ? t('m3.sheetExpand') : t('m3.sheetCollapse')"
          @pointerdown="onHandleDown"
          @pointermove="onHandleMove"
          @pointerup="onHandleUp"
          @pointercancel="onHandleUp"
          @click="toggle"
          @keydown="onHandleKey"
        >
          <span class="m3-sheet__grip m3-ring"></span>
        </button>
        <div v-else class="m3-sheet__handle" aria-hidden="true"><span class="m3-sheet__grip"></span></div>
        <header class="m3-sheet__head">
          <h2 :id="titleId" :class="props.bareHead ? 'm3-visually-hidden' : 'm3-sheet__title'">{{ props.title }}</h2>
          <IconButton v-if="props.role === 'dialog'" :icon="close" :label="t('m3.close')" @click="emit('close')" />
        </header>
        <div class="m3-sheet__body m3-ring-in" tabindex="0">
          <slot />
        </div>
        <div v-if="$slots['actions']" class="m3-sheet__actions">
          <slot name="actions" />
        </div>
      </section>
    </ModalShell>
  </Teleport>
</template>

<style>
@layer primitives {
  .m3-sheet-scrim {
    position: fixed;
    inset: 0;
    z-index: var(--layer-modal);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: end center;
    padding-block-end: var(--keyboard-inset);
  }

  .m3-sheet-scrim::before {
    content: "";
    position: absolute;
    inset: 0;
    background-color: var(--c-scrim);
    opacity: var(--state-scrim);
  }

  .m3-sheet {
    position: relative;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    inline-size: min(100%, var(--sheet-max));
    max-block-size: calc(100dvh - var(--sheet-top) - var(--keyboard-inset));
    padding-block: var(--s-0) max(var(--s-16), env(safe-area-inset-bottom));
    border-radius: var(--r-extra-large) var(--r-extra-large) var(--r-none) var(--r-none);
    background-color: var(--c-surface-container-low);
    color: var(--c-on-surface);
    box-shadow: var(--e-1);
    font-family: var(--font);
  }

  .m3-sheet:focus {
    outline: none;
  }

  .m3-sheet__head {
    display: flex;
    align-items: center;
    gap: var(--s-8);
    padding-inline: var(--dialog-pad) var(--s-8);
  }

  .m3-sheet__title {
    flex: 1;
    margin: 0;
    font-size: var(--t-headline-small-size);
    font-weight: var(--t-headline-small-weight);
    line-height: var(--t-headline-small-line-height);
  }

  .m3-sheet--bare-head .m3-sheet__head {
    position: absolute;
    inset-block-start: calc(var(--sheet-handle-height) + 2 * var(--sheet-handle-pad) + var(--s-8));
    inset-inline-end: var(--s-8);
    z-index: 1;
    padding: var(--s-0);
  }

  /* Flat and round, so it reads on any picture. */
  .m3-sheet--bare-head .m3-sheet__head > .m3-icon-button {
    border-radius: var(--r-full);
    background-color: var(--c-surface-container-low);
  }

  .m3-sheet--bare-head .m3-sheet__body {
    padding-block-start: var(--s-0);
  }

  .m3-sheet__body {
    flex: 1 1 auto;
    min-block-size: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    /* Room at the top for a first field's floating label, which the scroll box would cut. */
    padding: var(--s-16) var(--dialog-pad) 0;
  }

  .m3-sheet__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--dialog-actions-gap);
    padding-inline: var(--dialog-pad);
    padding-block-start: var(--dialog-pad);
  }

  /* The answers to a question, one under the other: the first is the main one. */
  .m3-sheet__answers {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
    padding-block-start: var(--s-20);
  }

  .m3-sheet__answers .m3-button__container {
    block-size: auto;
    min-block-size: var(--_h);
    padding-block: var(--s-8);
    white-space: normal;
  }

  .m3-sheet--tall {
    block-size: calc(100dvh - var(--sheet-top) - var(--keyboard-inset));
  }

  .m3-sheet__handle {
    display: flex;
    flex: none;
    align-items: center;
    align-self: center;
    justify-content: center;
    box-sizing: border-box;
    inline-size: var(--s-64);
    block-size: calc(var(--sheet-handle-height) + 2 * var(--sheet-handle-pad));
    padding: var(--s-0);
    border: 0;
    background: none;
    touch-action: none;
  }

  .m3-sheet__grip {
    inline-size: var(--sheet-handle-width);
    block-size: var(--sheet-handle-height);
    border-radius: var(--r-full);
    background-color: var(--c-on-surface-variant);
  }
}
</style>
