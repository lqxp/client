<script setup lang="ts">
/** A bottom sheet holding one ChannelConfirm: unfollowing a channel, removing a post. */
import Sheet from "@/ui/m3/Sheet.vue";
import ChannelConfirm from "./ChannelConfirm.vue";

const props = withDefaults(defineProps<{ open: boolean; title: string; text: string; yes: string; busy?: boolean; error?: string }>(), { busy: false, error: "" });
const emit = defineEmits<{ close: []; confirm: [] }>();
</script>

<template>
  <Sheet :open="props.open" :title="props.title" role="alertdialog" @close="emit('close')">
    <ChannelConfirm :text="props.text" :yes="props.yes" :busy="props.busy" :error="props.error" @cancel="emit('close')" @confirm="emit('confirm')" />
  </Sheet>
</template>
