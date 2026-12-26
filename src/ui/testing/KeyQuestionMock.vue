<script setup lang="ts">
/** The real question about a changed key over the conversation or a call (screenshot harness only). */
import ChatsMock from "./ChatsMock.vue";
import CallMock from "./CallMock.vue";
import KeyQuestionSheet from "@/shell/KeyQuestionSheet.vue";
import { keyQuestion } from "@/qxp2/keyQuestion";
import { session } from "@/qxp2/store/session";
import { contactKeyId, conversationId } from "@/qxp2/decode";
import type { Snapshot } from "@/qxp2/protocol";
import type CallRoom from "@/features/calls/CallRoom.vue";
import type { ChatsFixture } from "./screenFixtures";

const props = defineProps<{ chats: ChatsFixture; name: string; room?: InstanceType<typeof CallRoom>["$props"] }>();
const conversation = conversationId("a".repeat(32));
session.setSnapshot({
  ...(session.state.snapshot as Snapshot),
  contacts: [{ conversation, displayName: props.name, state: "active", verified: false, blocked: false, keyChanged: true, keyChangedMs: undefined, checkFailed: false, createdMs: 1 }]
});
keyQuestion.value = { contact: conversation, key: contactKeyId("k".repeat(43)), answer: () => (keyQuestion.value = null) };
</script>

<template>
  <CallMock v-if="room" :chats="chats" :room="room" />
  <ChatsMock v-else :fixture="chats" detail-open />
  <KeyQuestionSheet />
</template>
