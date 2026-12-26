<script setup lang="ts">
/**
 * One emoji, animated while on screen (see emoji/animate.ts). With
 * `animate="hover"` (long grids such as the picker) it only plays while
 * pointed at, so a full grid never runs dozens of players.
 */
import { onBeforeUnmount, onMounted, ref } from "vue";
import { attachEmoji, releaseEmoji } from "@/emoji/animate";

const props = withDefaults(defineProps<{ emoji: string; animate?: "always" | "hover" }>(), { animate: "always" });

const host = ref<HTMLElement | null>(null);

function play(): void {
  if (host.value) attachEmoji(host.value);
}

function still(): void {
  if (host.value) releaseEmoji(host.value);
}

function pointed(on: boolean): void {
  if (props.animate !== "hover") return;
  if (on) play();
  else still();
}

onMounted(() => {
  if (props.animate === "always") play();
});
onBeforeUnmount(still);

defineExpose({ play, still });
</script>

<template>
  <span ref="host" class="emoji" @pointerenter="pointed(true)" @pointerleave="pointed(false)">{{ props.emoji }}</span>
</template>
