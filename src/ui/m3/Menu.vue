<script setup lang="ts">
/**
 * Menu of MenuItem, opened below its positioned parent. Opening focuses the
 * chosen item of a one-of-N menu, else the first item; arrows, Home and End move between items; Escape closes and
 * puts the focus back where it was; Tab, a click outside or choosing an item
 * (a plain one or one of a one-of-N set) closes it.
 */
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import { nextMenuIndex } from "./menuKeys";

const props = defineProps<{ label: string }>();
const open = defineModel<boolean>("open", { default: false });
const panel = ref<HTMLElement | null>(null);
let returnTo: HTMLElement | null = null;

const items = (): HTMLElement[] => [...(panel.value?.querySelectorAll<HTMLElement>("[role^='menuitem']:not(:disabled)") ?? [])];

function close(restoreFocus: boolean): void {
  open.value = false;
  if (restoreFocus) returnTo?.focus();
}

function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.preventDefault();
    close(true);
    return;
  }
  if (event.key === "Tab") {
    close(false);
    return;
  }
  const list = items();
  const index = nextMenuIndex(event.key, list.findIndex((el) => el === document.activeElement), list.length);
  if (index === null) return;
  event.preventDefault();
  list[index]?.focus();
}

function onClick(event: MouseEvent): void {
  const item = event.target instanceof Element ? event.target.closest("[role='menuitem'], [role='menuitemradio']") : null;
  if (item) close(true);
}

function onOutside(event: PointerEvent): void {
  const parent = panel.value?.parentElement;
  if (event.target instanceof Node && parent && !parent.contains(event.target)) close(false);
}

watch(open, async (isOpen) => {
  if (isOpen) {
    returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.addEventListener("pointerdown", onOutside);
    await nextTick();
    const list = items();
    (list.find((el) => el.getAttribute("role") === "menuitemradio" && el.getAttribute("aria-checked") === "true") ?? list[0])?.focus();
  } else {
    document.removeEventListener("pointerdown", onOutside);
  }
});

onBeforeUnmount(() => document.removeEventListener("pointerdown", onOutside));
</script>

<template>
  <MotionTransition kind="pop">
    <div v-if="open" ref="panel" class="m3-menu" role="menu" :aria-label="props.label" @keydown="onKey" @click="onClick">
      <slot />
    </div>
  </MotionTransition>
</template>

<style>
@layer primitives {
  .m3-menu {
    position: absolute;
    inset-block-start: 100%;
    inset-inline-start: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: var(--menu-group-pad);
    box-sizing: border-box;
    min-inline-size: var(--menu-min);
    max-inline-size: var(--menu-max);
    padding: var(--menu-group-pad);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container);
    box-shadow: var(--e-3);
    transform-origin: top left;
  }
}
</style>
