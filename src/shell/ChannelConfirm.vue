<script setup lang="ts">
/**
 * The question before a step that cannot be taken back, in the sheet it came
 * from (never a dialog of its own): the text, Cancel and the destructive
 * answer, with the failure of the last try under them.
 */
import Button from "@/ui/m3/Button.vue";
import { useI18n } from "@/composables/useI18n";

const props = withDefaults(defineProps<{ text: string; yes: string; busy?: boolean; error?: string }>(), { busy: false, error: "" });
const emit = defineEmits<{ cancel: []; confirm: [] }>();
const { t } = useI18n();
</script>

<template>
  <div class="settings-block" data-channel-confirm>
    <p role="alert">{{ props.text }}</p>
    <p v-if="props.error" class="settings-block__error" role="alert">{{ props.error }}</p>
    <div class="settings-block__pair">
      <Button variant="text" @click="emit('cancel')">{{ t("shell.cancel") }}</Button>
      <Button variant="filled" :disabled="props.busy" data-channel-confirm-yes @click="emit('confirm')">{{ props.yes }}</Button>
    </div>
  </div>
</template>
