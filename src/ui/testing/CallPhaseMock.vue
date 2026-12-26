<script setup lang="ts">
/** The pre-join screen or a ringing call over the conversation, from a fixture call state (screenshot harness only). */
import ChatsMock from "./ChatsMock.vue";
import CallIncoming from "@/features/calls/CallIncoming.vue";
import CallPrejoin from "@/features/calls/CallPrejoin.vue";
import type { CallUiState } from "@/features/calls/callStore";
import type { ChatsFixture } from "./screenFixtures";
// Their .call-room* and .settings-block* classes are styled there; the app loads both with the shell.
import "@/features/calls/CallRoom.vue";
import "@/features/settings/SettingsPane.vue";

defineProps<{ chats: ChatsFixture; name: string; src?: string; status: string; state: CallUiState }>();
</script>

<template>
  <ChatsMock :fixture="chats" detail-open />
  <CallPrejoin v-if="state.phase === 'prejoin'" :name="name" :state="state" :self="{ accent: 'amber', face: { name: 'Mia', src: '' } }" />
  <CallIncoming v-else :name="name" :src="src ?? ''" :status="status" :state="state" />
</template>
