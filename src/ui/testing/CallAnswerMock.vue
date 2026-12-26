<script setup lang="ts">
/** A call that rings, then is answered on `dispatchEvent(new Event("screens:answer"))`, as CallPanel swaps the two (screenshot harness only). */
import { onBeforeUnmount, ref } from "vue";
import CallPhaseMock from "./CallPhaseMock.vue";
import CallMock from "./CallMock.vue";
import type { CallUiState } from "@/features/calls/callStore";
import type { ChatsFixture } from "./screenFixtures";

defineProps<{ chats: ChatsFixture; name: string; status: string; state: CallUiState; room: InstanceType<typeof CallMock>["$props"]["room"] }>();
const answered = ref(false);
const answer = (): void => {
  answered.value = true;
};
window.addEventListener("screens:answer", answer);
onBeforeUnmount(() => window.removeEventListener("screens:answer", answer));
</script>

<template>
  <CallMock v-if="answered" :chats="chats" :room="room" />
  <CallPhaseMock v-else :chats="chats" :name="name" :status="status" :state="state" />
</template>
