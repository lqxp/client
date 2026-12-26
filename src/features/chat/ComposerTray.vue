<script setup lang="ts">
/**
 * Everything the composer keeps stowed, grouped by intent: media, files,
 * interactive messages, voice. A popover above the tray button from medium
 * windows, a bottom sheet on phones.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import Sheet from "@/ui/m3/Sheet.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import { COMPACT_WINDOW } from "@/ui/m3/sheetStops";
import type { TrayGroup, TrayItem } from "@/features/chat/types";

const props = defineProps<{ items: readonly TrayItem[] }>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ pick: [id: string] }>();
const { t } = useI18n();
const compact = ref(false);

const GROUPS: readonly TrayGroup[] = ["media", "files", "interactive", "voice"];
const groups = computed(() => GROUPS.map((g) => ({ id: g, items: props.items.filter((i) => i.group === g) })).filter((g) => g.items.length));

watch(open, (now) => {
  if (now) compact.value = typeof matchMedia === "function" && matchMedia(COMPACT_WINDOW).matches;
});

function pick(id: string): void {
  open.value = false;
  emit("pick", id);
}

/** A popover, not a modal: Tab out of it closes it. */
function onLeave(event: FocusEvent): void {
  const tray = event.currentTarget;
  if (tray instanceof HTMLElement && !(event.relatedTarget instanceof Node && tray.contains(event.relatedTarget))) open.value = false;
}

function onKey(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  open.value = false;
}
</script>

<template>
  <Sheet v-if="compact" :open="open" :title="t('composer.tray.title')" @close="open = false">
    <div class="tray">
      <section v-for="g in groups" :key="g.id" class="tray__group">
        <h3 class="tray__heading">{{ t(`composer.tray.${g.id}`) }}</h3>
        <button v-for="item in g.items" :key="item.id" type="button" class="tray__item m3-interactive motion-state motion-standard" :data-tray="item.id" @click="pick(item.id)">
          <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="item.icon" />{{ item.label }}
        </button>
      </section>
    </div>
  </Sheet>
  <MotionTransition v-else kind="pop">
    <div v-if="open" class="tray tray--popover" role="dialog" :aria-label="t('composer.tray.title')" @keydown="onKey" @focusout="onLeave">
      <section v-for="g in groups" :key="g.id" class="tray__group">
        <h3 class="tray__heading">{{ t(`composer.tray.${g.id}`) }}</h3>
        <button v-for="item in g.items" :key="item.id" type="button" class="tray__item m3-interactive motion-state motion-standard" :data-tray="item.id" @click="pick(item.id)">
          <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="item.icon" />{{ item.label }}
        </button>
      </section>
    </div>
  </MotionTransition>
</template>

<style>
@layer components {
  .tray {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
    color: var(--c-on-surface);
  }

  .tray--popover {
    position: absolute;
    inset-block-end: calc(100% + var(--s-8));
    inset-inline-start: var(--s-16);
    z-index: 1;
    padding: var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container);
    box-shadow: var(--e-3);
  }

  .tray__group {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-8);
  }

  .tray__heading {
    flex: 1 0 100%;
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .tray__item {
    display: inline-flex;
    align-items: center;
    gap: var(--s-8);
    min-block-size: var(--button-height-s);
    padding-inline: var(--s-16) var(--s-20);
    border-radius: var(--r-full);
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
    font: var(--t-label-large);
    --_icon: var(--button-icon-s);
  }
}
</style>
