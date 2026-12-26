<script setup lang="ts">
/** A new bot's ID and token, shown once right after it is created. */
import { useI18n } from "@/composables/useI18n";
import ShownOnce from "@/ui/ShownOnce.vue";
import type { BotCredentials } from "./types";

defineProps<{ open: boolean; bot: string; credentials: BotCredentials }>();
const emit = defineEmits<{ done: [] }>();
const { t } = useI18n();
</script>

<template>
  <ShownOnce
    :open="open"
    :title="t('bots.credentials.title', { bot })"
    :fields="[{ label: t('bots.credentials.botId'), value: credentials.botId }, { label: t('bots.credentials.token'), value: credentials.token }]"
    :hint="t('bots.credentials.tokenHint')"
    @done="emit('done')"
  />
</template>
