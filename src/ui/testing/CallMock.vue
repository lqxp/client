<script setup lang="ts">
/** A call over the conversation, with fixture people (screenshot harness only); the props of CallRoom pass through. */
import { onBeforeUnmount, ref, shallowRef } from "vue";
import ChatsMock from "./ChatsMock.vue";
import CallRoom from "@/features/calls/CallRoom.vue";
import type { CallPerson } from "@/features/calls/types";
import { fakeScreen } from "./fakeScreen";
import type { ChatsFixture } from "./screenFixtures";

type Room = InstanceType<typeof CallRoom>["$props"];
const props = defineProps<{ chats: ChatsFixture; room: Room; /** Fills the shared screen and the preview with a drawn desktop. */ fake?: boolean }>();
const narrow = matchMedia("(width < 600px)");
const compact = ref(narrow.matches);
narrow.addEventListener("change", (e) => (compact.value = e.matches));
const first: Room = props.fake
  ? (() => {
      const stream = fakeScreen();
      return { ...props.room, ...(props.room.screenPicked ? { screenPreview: stream } : {}), ...(props.room.shared ? { shared: { ...props.room.shared, stream } } : {}) };
    })()
  : props.room;
// screens.browser.test.ts: someone joins or leaves with `dispatchEvent(new Event("screens:join"))` / `screens:leave`.
const shown = shallowRef(first);
const people = (room: Room) => (room as { people: readonly CallPerson[] }).people;
const join = (): void => {
  const one = people(first)[0];
  if (one) shown.value = { ...shown.value, people: [...people(shown.value), { ...one, id: `${one.id}+` }] };
};
const leave = (): void => {
  shown.value = { ...shown.value, people: people(shown.value).slice(0, -1) };
};
window.addEventListener("screens:join", join);
window.addEventListener("screens:leave", leave);
onBeforeUnmount(() => {
  window.removeEventListener("screens:join", join);
  window.removeEventListener("screens:leave", leave);
});
</script>

<template>
  <ChatsMock :fixture="chats" detail-open />
  <CallRoom v-bind="shown" :compact="compact" />
</template>
