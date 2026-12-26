<script setup lang="ts">
/**
 * The chats screen with the real forward, pin, receipts, delete-for-me and
 * search components on fixture data (screenshot harness, development only).
 * The stores are seeded and the worker is a table of answers (fakeWorker.ts).
 */
import { onBeforeUnmount, onMounted, toRaw } from "vue";
import { featureRegistry } from "@/features";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import { groups } from "@/qxp2/store/groups";
import ForwardSheet from "@/features/forward/ForwardSheet.vue";
import { forwardIntent } from "@/features/forward/intent";
import PinnedBar from "@/features/pin/PinnedBar.vue";
import { pins } from "@/features/pin/store";
import DeleteForMeSnackbar from "@/features/deleteforme/DeleteForMeSnackbar.vue";
import { deleteRefusal, pending } from "@/features/deleteforme/store";
import MessageInfo from "@/features/chat/MessageInfo.vue";
import { forget, openFind } from "@/features/search/find";
import type { MenuAction, MessageView } from "@/features/chat/types";
import ChatsMock from "./ChatsMock.vue";
import { useFakeWorker } from "./fakeWorker";
import type { ActsSpec } from "./actsFixtures";

const props = defineProps<{ spec: ActsSpec }>();
const { t } = useI18n();
const s = props.spec;
const CHAT = "c-ana";

// Seed before anything renders: the summaries and names are computed from these.
useFakeWorker(s.calls ?? {});
Reflect.set(toRaw(session.state), "snapshot", { ...session.state.snapshot, contacts: s.contacts ?? [], groups: s.groups ?? [] });
Reflect.set(toRaw(groups.state), "names", s.names ?? {});

forwardIntent.value = s.forward ? { conversation: CHAT, message: s.forward } : null;
pending.open.value = s.undo === true;
pins.state.full = s.pinsFull === true;
deleteRefusal.value = null;

const ctx = (message: MessageView) => ({ conversationId: CHAT, group: s.group ?? null, message });
const extraActions = (message: MessageView): MenuAction[] =>
  featureRegistry.messageActions.filter((a) => a.available(ctx(message))).map((a) => ({ id: a.id, label: t(a.labelKey), icon: a.icon }));

onMounted(() => {
  if (s.search) openFind(s.search === "all" ? null : CHAT);
  if (s.refused) deleteRefusal.value = s.refused;
});
onBeforeUnmount(() => {
  forget();
  forwardIntent.value = null;
  pending.open.value = false;
  pins.state.full = false;
  deleteRefusal.value = null;
});
</script>

<template>
  <ChatsMock :fixture="s.fixture" :detail-open="s.detailOpen ?? true" :extra-actions="extraActions" :voice="s.voice ?? null">
    <template #above><PinnedBar v-if="s.pinned" :conversation="CHAT" /></template>
    <ForwardSheet />
    <DeleteForMeSnackbar />
    <MessageInfo v-if="s.info" :message="s.info" :conversation="CHAT" />
  </ChatsMock>
</template>
