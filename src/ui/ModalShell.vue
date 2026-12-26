<script setup lang="ts">
/**
 * The frame every modal sits in.
 *
 * It owns what each modal used to reinvent: the backdrop, the way in and, the
 * part most of them lacked, the way out. It also takes focus when it opens so
 * Escape reaches it, and gives focus back to whatever opened it on close.
 * The modal itself only draws its panel, and keeps its own look.
 *
 * Escape is handled on the backdrop rather than on the window. A modal opened
 * on top of another is teleported into its own subtree, so the key only ever
 * reaches the one that holds focus, and closing the top one never closes the
 * one beneath it.
 *
 * Tab and Shift+Tab cycle through the modal's own controls, and the page
 * behind it is inert while it is open (what showModal() does to a native
 * dialog): neither a pointer, the keyboard nor a screen reader reaches it.
 *
 * The caller teleports it, never the shell itself. A component whose root is
 * a Teleport does not pass its parent's scope attribute to what it renders,
 * so every modal's scoped backdrop rules (fixed position, full screen, its
 * layer) stopped matching and the modals rendered at the foot of the page.
 * Through a Transition root the attribute does pass.
 *
 * A viewer's panel takes the class `motion-panel` to grow in with the scrim's fade.
 * The backdrop stays mounted until its exit has played and is hidden with
 * v-show meanwhile: a modal reopened while it leaves turns back from where
 * it is instead of being replaced by a fresh one that starts from nothing.
 * While it leaves it is inert and hidden from assistive technology.
 */
import { tabWithin } from "@/ui/focusTrap";
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    /** The modal's own backdrop class, which carries its placement and tint. */
    backdropClass?: string;
  }>(),
  { backdropClass: "" }
);

const emit = defineEmits<{ close: [] }>();

const backdropRef = ref<HTMLElement | null>(null);
const mounted = ref(props.open);
let returnFocusTo: HTMLElement | null = null;

/** A control disabled or removed while focused drops the focus to <body>, out of reach of Escape and Tab. */
function catchLostFocus(event: FocusEvent): void {
  if (event.relatedTarget !== null) return;
  setTimeout(() => {
    const backdrop = backdropRef.value;
    if (props.open && backdrop && document.activeElement === document.body) focusTarget(backdrop).focus({ preventScroll: true });
  });
}

/** The panel with role=dialog: focusing it makes screen readers announce the dialog's name. */
function focusTarget(backdrop: HTMLElement): HTMLElement {
  return backdrop.querySelector<HTMLElement>('[role$=dialog][tabindex="-1"]') ?? backdrop;
}

/** The page behind this modal, made inert while it is open. */
let madeInert: HTMLElement[] = [];

function hideBehind(backdrop: HTMLElement): void {
  // Teleported to body, the page behind is the backdrop's siblings; a modal
  // stacked later makes this one inert in turn and gives it back on close.
  if (backdrop.parentElement !== document.body) return;
  for (const el of document.body.children) {
    if (el === backdrop || !(el instanceof HTMLElement) || el.inert) continue;
    el.inert = true;
    madeInert.push(el);
  }
}

function showBehind(): void {
  for (const el of madeInert) el.inert = false;
  madeInert = [];
}

function keepFocusInside(event: KeyboardEvent): void {
  const backdrop = backdropRef.value;
  // A modal stacked inside this one has already moved the focus.
  if (backdrop) tabWithin(backdrop, event, focusTarget(backdrop));
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      mounted.value = true;
      returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      const backdrop = backdropRef.value;
      backdrop?.addEventListener("keydown", keepFocusInside);
      backdrop?.addEventListener("focusout", catchLostFocus);
      if (backdrop && props.open) hideBehind(backdrop);
      // A modal that focuses its own first field keeps it.
      if (backdrop && !backdrop.contains(document.activeElement)) focusTarget(backdrop).focus({ preventScroll: true });
      return;
    }
    showBehind();
    returnFocusTo?.focus?.({ preventScroll: true });
    returnFocusTo = null;
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  showBehind();
  returnFocusTo = null;
});
</script>

<template>
  <MotionTransition kind="overlay" appear @after-leave="mounted = props.open">
    <div v-if="mounted" v-show="open" ref="backdropRef" class="qx-modal-backdrop motion-overlay" :class="backdropClass" tabindex="-1"
      :inert="!open" :aria-hidden="open ? undefined : 'true'"
      @click.self="emit('close')" @keydown.esc.stop="emit('close')">
      <slot />
    </div>
  </MotionTransition>
</template>

<style scoped>
@layer components {
  .qx-modal-backdrop:focus {
    outline: none;
  }
}
</style>
