<script setup lang="ts">
/**
 * A bot invite link opened in the browser: the quiet backdrop, the
 * add flow at the bot, and the way to open the same link in the installed
 * app. The invite secret lives in the fragment of both links, so no web
 * server sees it.
 */
import { useI18n } from "@/composables/useI18n";
import OAuthBackdrop from "@/features/oauth/OAuthBackdrop.vue";
import AddBotFlow from "./AddBotFlow.vue";
import type { BotCard, BotGrant, BotPlace } from "./types";

defineProps<{ bot: BotCard; places: readonly BotPlace[]; appLink: string | null }>();
const emit = defineEmits<{ add: [grant: BotGrant]; close: []; copyLink: [] }>();
const { t } = useI18n();
</script>

<template>
  <OAuthBackdrop :label="t('bots.directory.invite')" :app-link="appLink">
    <AddBotFlow :open="true" :bot="bot" :places="places" @add="emit('add', $event)" @close="emit('close')" @copy-link="emit('copyLink')" />
  </OAuthBackdrop>
</template>
