<script setup lang="ts">
/** A page over the app: the native modal dialog keeps the focus in it and gives it back; Escape asks to close. */
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";

const props = defineProps<{ label: string }>();
const emit = defineEmits<{ close: [] }>();
const dialog = useTemplateRef<HTMLDialogElement>("dialog");
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="page-dialog" aria-modal="true" :aria-label="props.label" @cancel.prevent="emit('close')"><slot /></dialog>
</template>

<style>
@layer components {
  .page-dialog[open] {
    display: flex;
    flex-direction: column;
    inline-size: 100%;
    max-inline-size: none;
    block-size: 100%;
    max-block-size: none;
    margin: 0;
    padding: 0;
    border: 0;
    background-color: var(--c-surface);
    color: var(--c-on-surface);
    container-type: inline-size;
  }
}
</style>
