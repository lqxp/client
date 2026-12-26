<script setup lang="ts">
/** The verification sheet over the conversation, with fixture data (screenshot harness only). */
import ChatsMock from "./ChatsMock.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import VerifyPane from "@/features/verify/VerifyPane.vue";
import KeyChangedAgain from "@/features/verify/KeyChangedAgain.vue";
import { useI18n } from "@/composables/useI18n";
import type { ChatsFixture, VerifyFixture } from "./screenFixtures";

defineProps<{ chats: ChatsFixture; fixture: VerifyFixture; changedAgain?: boolean }>();
const { t } = useI18n();
</script>

<template>
  <ChatsMock :fixture="chats" detail-open />
  <Sheet :open="true" :title="t(changedAgain ? 'shell.safety.changedAgainTitle' : 'shell.safety.title', { name: fixture.name })" detent="half">
    <KeyChangedAgain v-if="changedAgain" :name="fixture.name" />
    <VerifyPane v-else v-bind="fixture" :result="null" :scanning="false" error="" />
  </Sheet>
</template>
