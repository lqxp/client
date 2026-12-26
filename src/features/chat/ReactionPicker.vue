<script setup lang="ts">
/**
 * Any emoji as a reaction to one message: from the bottom edge on a phone,
 * beside the message on a wide window, where it stays inside the window.
 */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import Sheet from "@/ui/m3/Sheet.vue";
import EmojiPicker from "./EmojiPicker.vue";
import { QUICK_REACTIONS } from "./messageActions";

const props = defineProps<{ /** The message's bubble. */ beside: HTMLElement | null; /** Our own message: the picker goes to its other side. */ own: boolean }>();
const emit = defineEmits<{ pick: [emoji: string]; close: [] }>();
const { t } = useI18n();
const wide = typeof matchMedia !== "function" || matchMedia("(width >= 840px)").matches;
const box = useTemplateRef<HTMLElement>("box");
const at = ref<Record<string, string>>({});

const outside = (event: PointerEvent): void => {
  if (event.target instanceof Node && !box.value?.contains(event.target)) emit("close");
};
const back = document.activeElement;
onMounted(() => {
  if (!wide) return;
  const el = box.value;
  const line = props.beside?.getBoundingClientRect();
  if (el && line) {
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    const x = props.own ? line.left - w - 12 : line.right + 12;
    at.value = { insetInlineStart: `${Math.max(12, Math.min(x, innerWidth - w - 12))}px`, insetBlockStart: `${Math.max(12, Math.min(line.bottom - h, innerHeight - h - 12))}px` };
  }
  el?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  document.addEventListener("pointerdown", outside);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", outside);
  if (wide && back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport v-if="wide" to="body">
    <div ref="box" class="reaction-picker" :style="at" data-reaction-picker @keydown.esc.stop.prevent="emit('close')">
      <EmojiPicker :label="t('shell.reactions.picker')" :quick="QUICK_REACTIONS" @pick="emit('pick', $event)" @close="emit('close')" />
    </div>
  </Teleport>
  <Sheet v-else open :title="t('shell.reactions.picker')" bare-head class="reaction-sheet" data-reaction-picker @close="emit('close')">
    <EmojiPicker :label="t('shell.reactions.picker')" :quick="QUICK_REACTIONS" @pick="emit('pick', $event)" @close="emit('close')" />
  </Sheet>
</template>

<style>
@layer components {
  .reaction-picker {
    position: fixed;
    z-index: 1;
    inline-size: 496px;
    overflow: hidden;
    border-radius: calc(24 * var(--u));
  }

  .reaction-picker > .emoji-picker {
    block-size: 540px;
    max-block-size: calc(100dvh - 24px);
  }

  .reaction-sheet.m3-sheet {
    background-color: var(--c-surface-container);
  }

  .reaction-sheet .m3-sheet__body {
    padding: 0;
  }

  .reaction-sheet .emoji-picker {
    block-size: 452px;
    max-block-size: 60dvh;
  }
}
</style>
