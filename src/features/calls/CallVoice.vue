<script setup lang="ts">
/** One member's audio stream of a call: plays it whatever the layout shows, and tells when its owner speaks. */
import { ref, toRef, watch } from "vue";
import { useSpeaking } from "./useSpeaking";

const props = defineProps<{ stream: MediaStream; active: boolean }>();
const emit = defineEmits<{ speaking: [speaking: boolean] }>();
const audio = ref<HTMLAudioElement | null>(null);
watch([audio, () => props.stream], ([el, stream]) => {
  if (el && el.srcObject !== stream) el.srcObject = stream;
});
const speaking = useSpeaking(toRef(props, "stream"), toRef(props, "active"));
watch(speaking, (value) => emit("speaking", value), { immediate: true });
</script>

<template>
  <audio ref="audio" autoplay data-call-remote-audio />
</template>
