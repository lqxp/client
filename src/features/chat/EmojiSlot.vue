<script setup lang="ts">
/** The one place chat screens get emoji from: a glyph, or the composer's picker. */
import Emoji from "@/ui/Emoji.vue";
import EmojiPicker from "@/features/chat/EmojiPicker.vue";

const props = withDefaults(defineProps<{ emoji?: string; picker?: "composer" | null }>(), { emoji: "", picker: null });
const emit = defineEmits<{ pick: [emoji: string] }>();
</script>

<template>
  <EmojiPicker v-if="props.picker === 'composer'" @pick="emit('pick', $event)" />
  <Emoji v-else :emoji="props.emoji" />
</template>
