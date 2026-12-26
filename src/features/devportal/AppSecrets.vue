<script setup lang="ts">
/** A newly registered app's credentials: the client ID, and the secrets shown once. */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import ShownOnce from "@/ui/ShownOnce.vue";

const props = defineProps<{ open: boolean; app: string; clientId: string; clientSecret: string | null; registrationToken: string }>();
const emit = defineEmits<{ done: [] }>();
const { t } = useI18n();
const fields = computed(() => [
  { label: t("dev.secrets.clientId"), value: props.clientId },
  ...(props.clientSecret ? [{ label: t("dev.secrets.clientSecret"), value: props.clientSecret }] : []),
  { label: t("dev.secrets.registrationToken"), value: props.registrationToken },
]);
</script>

<template>
  <ShownOnce :open="props.open" :title="t('dev.secrets.title', { app: props.app })" :fields="fields" :hint="t('dev.secrets.hint')" @done="emit('done')" />
</template>
