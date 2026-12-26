<script setup lang="ts">
/**
 * FAB menu: the FAB opens a column of up to four labelled actions above it
 * and turns into a close button. Arrows move between actions, Escape closes
 * and gives the focus back to the FAB, Tab or a click outside closes.
 */
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import { close } from "@/ui/icons/symbols";
import type { SymbolPaths } from "@/ui/icons/symbols";
import Fab from "./Fab.vue";
import { nextMenuIndex } from "./menuKeys";
import "./m3.css";

export interface FabAction {
  readonly id: string;
  readonly label: string;
  readonly icon: SymbolPaths;
}

/** `extended` shows the label beside the icon while the menu is closed (the phone's new-chat button). */
const props = withDefaults(defineProps<{ icon: SymbolPaths; label: string; closeLabel: string; actions: readonly FabAction[]; extended?: boolean }>(), { extended: false });
const emit = defineEmits<{ select: [id: string] }>();
const open = ref(false);
const root = ref<HTMLElement | null>(null);

const items = (): HTMLElement[] => [...(root.value?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
const fab = (): HTMLElement | null => root.value?.querySelector<HTMLElement>(".m3-fab") ?? null;

function shut(restoreFocus: boolean): void {
  open.value = false;
  if (restoreFocus) fab()?.focus();
}

function choose(id: string): void {
  shut(true);
  emit("select", id);
}

function onKey(event: KeyboardEvent): void {
  if (!open.value) return;
  if (event.key === "Escape") {
    event.preventDefault();
    shut(true);
    return;
  }
  if (event.key === "Tab") {
    shut(false);
    return;
  }
  const list = items();
  const index = nextMenuIndex(event.key, list.findIndex((el) => el === document.activeElement), list.length);
  if (index === null) return;
  event.preventDefault();
  list[index]?.focus();
}

function onOutside(event: PointerEvent): void {
  if (event.target instanceof Node && !root.value?.contains(event.target)) shut(false);
}

watch(open, async (isOpen) => {
  if (!isOpen) {
    document.removeEventListener("pointerdown", onOutside);
    return;
  }
  document.addEventListener("pointerdown", onOutside);
  await nextTick();
  items()[0]?.focus();
});
onBeforeUnmount(() => document.removeEventListener("pointerdown", onOutside));
</script>

<template>
  <div ref="root" class="m3-fab-menu" @keydown="onKey">
    <MotionTransition kind="pop">
      <div v-if="open" class="m3-fab-menu__list" role="menu" :aria-label="props.label">
        <button
          v-for="action in props.actions"
          :key="action.id"
          type="button"
          role="menuitem"
          tabindex="-1"
          class="m3-fab-menu__item m3-interactive m3-ring motion-state"
          @click="choose(action.id)"
        >
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <MaterialSymbol class="m3-icon" :icon="action.icon" />
          <span>{{ action.label }}</span>
        </button>
      </div>
    </MotionTransition>
    <Fab
      :icon="open ? close : props.icon"
      :label="open ? props.closeLabel : props.label"
      :color="open ? 'primary' : 'primary-container'"
      :extended="props.extended && !open"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="open = !open"
    />
  </div>
</template>

<style>
@layer primitives {
  .m3-fab-menu {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: flex-end;
  }

  .m3-fab-menu__list {
    position: absolute;
    inset-block-end: calc(100% + var(--s-8));
    inset-inline-end: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--s-4);
    transform-origin: bottom right;
  }

  .m3-fab-menu__item {
    display: inline-flex;
    align-items: center;
    gap: var(--s-8);
    block-size: var(--fab-size);
    padding-inline: var(--s-24);
    border: 0;
    border-radius: var(--r-full);
    background-color: var(--c-primary-container);
    color: var(--c-on-primary-container);
    font-family: var(--font);
    font-size: var(--t-title-medium-size);
    font-weight: var(--t-title-medium-weight);
    line-height: var(--t-title-medium-line-height);
    white-space: nowrap;
    --_icon: var(--fab-icon);
  }

  .m3-fab-menu__item.m3-interactive:focus-visible {
    outline: var(--focus-width) solid var(--c-secondary);
    outline-offset: var(--focus-offset);
  }
}
</style>
