<script setup lang="ts">
/**
 * Snackbar: a short message at the bottom of the window, announced politely.
 * Without an action it hides itself after `durationMs` (clamped to 4-10 s,
 * paused while hovered or focused); with an action it stays until the action
 * or the close button is used, so nobody has to race a timer to act.
 */
import { onBeforeUnmount, ref, watch } from "vue";
import IconButton from "./IconButton.vue";
import Button from "./Button.vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import { close } from "@/ui/icons/symbols";
import { useI18n } from "@/composables/useI18n";

const SHORTEST_MS = 4000;
const LONGEST_MS = 10000;

const props = withDefaults(defineProps<{ message: string; action?: string; closable?: boolean; durationMs?: number }>(), {
  action: "",
  closable: false,
  durationMs: SHORTEST_MS,
});
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ action: [] }>();
const { t } = useI18n();

let timer: ReturnType<typeof setTimeout> | undefined;
const held = ref(false);

function arm(): void {
  clearTimeout(timer);
  if (!open.value || props.action || held.value) return;
  timer = setTimeout(() => (open.value = false), Math.min(LONGEST_MS, Math.max(SHORTEST_MS, props.durationMs)));
}

function act(): void {
  emit("action");
  open.value = false;
}

watch([open, held], arm, { immediate: true });
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div class="m3-snackbar-region" role="status" aria-live="polite">
    <MotionTransition kind="rise">
      <div
        v-if="open"
        :class="['m3-snackbar', { 'm3-snackbar--long': props.message.length > 48 }]"
        @pointerenter="held = true"
        @pointerleave="held = false"
        @focusin="held = true"
        @focusout="held = false"
      >
        <span class="m3-snackbar__message">{{ props.message }}</span>
        <Button v-if="props.action" class="m3-snackbar__action" variant="text" @click="act">{{ props.action }}</Button>
        <IconButton v-if="props.closable" class="m3-snackbar__close" :icon="close" :label="t('m3.close')" @click="open = false" />
      </div>
    </MotionTransition>
  </div>
</template>

<style>
@layer primitives {
  .m3-snackbar-region {
    position: fixed;
    inset-inline: var(--s-12);
    inset-block-end: var(--s-12);
    z-index: 1;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }

  @media (width < 840px) {
    /* Fixed actions stay clear of the bottom navigation and composer controls. */
    :where(body:has(.m3-nav-bar, .place-bar)) .m3-snackbar-region {
      inset-block-end: calc(var(--nav-bar-height) + var(--s-12));
    }

    :where(body:has(.m3-nav-bar, .place-bar):has(.composer)) .m3-snackbar-region {
      inset-block-end: calc(var(--nav-bar-height) + var(--chat-control) + (4 * var(--s-12)));
    }
  }

  .m3-snackbar-region > * {
    pointer-events: auto;
  }

  .m3-snackbar {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    box-sizing: border-box;
    min-block-size: var(--snackbar-height);
    padding-inline: var(--snackbar-pad) var(--s-4);
    border-radius: var(--r-extra-small);
    background-color: var(--c-inverse-surface);
    box-shadow: var(--e-3);
    color: var(--c-inverse-on-surface);
    font-family: var(--font);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
  }

  .m3-snackbar--long {
    min-block-size: var(--snackbar-two-lines);
  }

  .m3-snackbar__message {
    flex: 1 1 auto;
    padding-block: var(--s-12);
  }

  .m3-snackbar__action {
    --_fg: var(--c-inverse-primary);
  }

  .m3-snackbar__close {
    --_fg: var(--c-inverse-on-surface);
  }
}
</style>
