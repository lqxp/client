<script setup lang="ts">
/** In place of the comparison when the contact's key changed while the user compared: what they compared is void. */
import { useI18n } from "@/composables/useI18n";
import KeyNote from "./KeyNote.vue";
import Button from "@/ui/m3/Button.vue";

defineProps<{ name: string }>();
const emit = defineEmits<{ show: [] }>();
const { t } = useI18n();
</script>

<template>
  <div class="settings-block" data-key-changed-again>
    <KeyNote><p role="alert">{{ t("shell.safety.changedAgain", { name }) }}</p></KeyNote>
    <Button data-safety-show-new @click="emit('show')">{{ t("shell.safety.showNew") }}</Button>
  </div>
</template>
