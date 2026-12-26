<script setup lang="ts">
/**
 * The chats destination with fixture data, for the screenshot harness: the
 * frame, the chats list and the open conversation (or the placeholder).
 * Development only.
 */
import type { NavItem } from "@/ui/m3/types";
import { computed, onBeforeUnmount, ref, shallowRef, toRaw } from "vue";
import { keepUnchanged } from "@/qxp2/store/views";
import AppFrame from "@/shell/AppFrame.vue";
import EmptyPane from "@/shell/EmptyPane.vue";
import EmptyChats from "@/features/chatlist/EmptyChats.vue";
import { chatTint } from "@/ui/chatTint";
import { pileFixture, type PileFixture } from "./pileFixtures";
import ConversationList from "@/features/chat/ConversationList.vue";
import ConversationHeader from "@/features/chat/ConversationHeader.vue";
import MessageList from "@/features/chat/MessageList.vue";
import ComposerBar from "@/features/chat/ComposerBar.vue";
import MessageInfo from "@/features/chat/MessageInfo.vue";
import ProfileLayer from "@/features/profile/ProfileLayer.vue";
import VoiceRecorder from "@/features/voice/VoiceRecorder.vue";
import { useVoiceNote, type VoiceNoteState } from "@/features/voice/useVoiceNote";
import { forum } from "@/ui/icons/symbols";
import type { ChatFilter, MenuAction, MessageCapabilities, MessageView } from "@/features/chat/types";
import { MY_PICTURE, type ChatsFixture } from "./screenFixtures";

const props = withDefaults(defineProps<{ fixture: ChatsFixture; detailOpen?: boolean; extraActions?: (message: MessageView) => MenuAction[]; voice?: Partial<VoiceNoteState> | null; pile?: PileFixture | null }>(), { pile: null, detailOpen: false, extraActions: () => [], voice: null });
const f = props.fixture;
const profile = shallowRef(f.profile);
const c = f.conversation;
const active = f.conversations.find((row) => row.id === f.activeId);
const tint = computed(() => (c && active ? chatTint(active.avatarSrc, active.accent) : null));
/** No chat: the pile, in the state asked for. */
const pile = f.conversations.length || f.loading ? null : (props.pile ?? pileFixture());
const places = (items: readonly NavItem[]) => (pile ? items.map(({ badge: _, ...item }) => item) : items);
const destination = ref("chats");
const filter = ref<ChatFilter>("all");
const draft = ref(c?.draft ?? "");
const trayOpen = ref(c?.trayOpen ?? false);
const voiceNote = props.voice
  ? useVoiceNote({
      chat: () => null,
      bitrate: () => "kbps16",
      now: () => 0,
      cue: () => undefined,
      start: () => Promise.reject(new Error("screenshot recorder is not callable")),
      send: () => Promise.resolve(),
    })
  : null;
if (voiceNote && props.voice) Object.assign(voiceNote.state, props.voice);
const recordState = computed<"off" | "held" | "locked" | "message">(() => {
  const phase = voiceNote?.state.phase ?? "idle";
  return phase === "idle" ? "off" : phase === "held" || phase === "locked" ? phase : "message";
});
let older = c?.older;
const loadOlder = (): Promise<boolean> => {
  if (!older) return Promise.resolve(false);
  messages.value = [...older, ...messages.value];
  older = undefined;
  return Promise.resolve(true);
};
const ALL: MessageCapabilities = { react: true, reply: true, edit: true, delete: true };
// perf.browser.test.ts appends one message with `dispatchEvent(new Event("screens:append"))`.
const messages = shallowRef(c?.messages ?? []);
// Like a reload of the store: new objects for every message (as the worker
// sends them), kept where unchanged, plus one message from the other side,
// so no earlier bubble changes shape.
const append = (): void => {
  const last = messages.value[messages.value.length - 1];
  const other = messages.value.find((m) => m.own !== last?.own);
  if (!last || !other) return;
  const reloaded = [...messages.value.map((m) => structuredClone(toRaw(m))), { ...structuredClone(toRaw(other)), id: `${last.id}+`, sentAtMs: last.sentAtMs + 60_000 }];
  messages.value = keepUnchanged(new Map(messages.value.map((m) => [m.id, m])), reloaded);
};
window.addEventListener("screens:append", append);
onBeforeUnmount(() => window.removeEventListener("screens:append", append));
</script>

<template>
  <div class="mock-chats">
    <AppFrame
      v-model="destination"
      :items="places(f.frame.items)"
      :bar-items="places(f.frame.barItems)"
      :text="f.frame.text"
      :list-label="f.frame.title"
      :detail-label="c ? c.name : f.frame.detailLabel"
      :detail-open="props.detailOpen && c !== null"
      :me="MY_PICTURE"
      :tint="tint"
      :state="c?.trust === 'blocked' ? 'blocked' : c?.trust === 'keyChanged' || c?.trust === 'checkFailed' ? 'alarm' : 'chat'"
      :ground="pile ? 'blue' : ''"
    >
      <template #list>
        <EmptyChats v-if="pile" :title="f.frame.title" :me="MY_PICTURE" :channel="'Announcements'" v-bind="pile" />
        <ConversationList
          v-else
          v-model:filter="filter"
          :conversations="f.conversations"
          :active-id="f.activeId"
          :title="f.frame.title"
          :label="f.frame.title"
          :network="f.network"
          :loading="f.loading"
          :row-actions="() => f.rowActions"
          :me="MY_PICTURE"
        />
      </template>
      <template #detail>
        <div v-if="c" class="mock-chats__conversation">
          <ConversationHeader :name="c.name" :avatar-src="active?.avatarSrc ?? ''" :accent="c.accent" :trust="c.trust" :mode="c.mode" :status="c.status ?? ''" :badges="c.badges" :square="c.group" :bare="!messages.length" :calls="c.trust !== 'blocked'" searchable />
          <slot name="above" />
          <MessageList :messages="messages" :label="c.name" :actions="ALL" :extra-actions="props.extraActions" :authors="c.group" :intro="c.intro" loaded :unread="c.unread ?? 0" :face="{ name: c.name, src: active?.avatarSrc ?? '', accent: c.accent, square: c.group }" :check-label="c.checkLabel ?? ''" :typing="c.typing" :events="c.events" :load-older="c.older ? loadOlder : null" />
          <slot name="below" />
          <ComposerBar v-if="c.trust !== 'blocked'" v-model="draft" :context="c.context ?? null" v-model:tray-open="trayOpen" :max-bytes="4096" :label="c.placeholder" :placeholder="c.placeholder" :tray="c.tray" :record-state="recordState" attachments voice>
            <template #recorder><VoiceRecorder v-if="voiceNote" :note="voiceNote" /></template>
          </ComposerBar>
          <MessageInfo :message="c.info" />
          <ProfileLayer :profile="profile" :calls="!profile?.bot" @close="profile = null" />
          <slot />
        </div>
        <EmptyPane v-else :icon="forum" :title="f.frame.placeholder" />
      </template>
    </AppFrame>
  </div>
</template>

<style>
@layer components {
  .mock-chats__conversation {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
  }
}
</style>
