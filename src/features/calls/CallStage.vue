<script setup lang="ts">
/**
 * Container of CallRoom for the call this tab runs, 1:1 or group: maps the
 * call store to people and tiles, keeps every member's audio playing
 * whatever the layout, and docks the call into the mini-player beside the
 * chat.
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { useNow } from "@/composables/useNow";
import { accentFor } from "@/features/chat/types";
import { errorCode } from "@/qxp2/client";
import { groups } from "@/qxp2/store/groups";
import { calls } from "./callStore";
import { callTrust, formatCallDuration, worstTrust } from "./callView";
import { hostViewOf } from "./hostControls";
import { useSpeaking } from "./useSpeaking";
import { ownFace } from "./ownFace";
import SafetyNumberDialog from "@/shell/SafetyNumberDialog.vue";
import type { ContactView } from "@/qxp2/protocol";
import CallRoom from "./CallRoom.vue";
import CallVoice from "./CallVoice.vue";
import type { CallPerson } from "./types";

const emit = defineEmits<{ /** Shows the conversation of the call. */ chat: [id: string] }>();
const props = defineProps<{
  name: string;
  accent: string;
  status: string;
  endedText: string;
  /** What the user knows of the other person of a 1:1 call; `null` in a group, whose members are no contacts. */
  contact: ContactView | null;
  /** That contact's picture, or "". */
  picture: string;
}>();
const { t } = useI18n();
const s = calls.state;

const active = computed(() => s.phase === "active");
const selfSpeaking = useSpeaking(calls.localStream, computed(() => active.value && s.microphone));
const hasCamera = computed(() => (calls.localStream.value?.getVideoTracks().length ?? 0) > 0);
/** Who speaks, by Studio peer number (told by each member's CallVoice). */
const speaking = reactive(new Map<number, boolean>());
const voices = computed(() => [...calls.peerStreams.value].flatMap(([peer, streams]) => streams.audio.map((a) => ({ peer, id: a.id, stream: a.stream }))));

const nameOf = (announced: string | null): string => (s.group ? announced || t("qxp2.unnamed") : props.name);

const people = computed<CallPerson[]>(() => {
  const tile = (p: (typeof s.participants)[number] | null): CallPerson => {
    const streams = p ? calls.peerStreams.value.get(p.peer) : undefined;
    return {
      id: s.group && p ? String(p.peer) : "peer",
      name: nameOf(p?.name ?? null),
      accent: s.group && p ? accentFor(String(p.peer)) : props.accent,
      stream: p?.media?.camera !== false ? (streams?.video?.stream ?? null) : null,
      muted: p?.media?.microphone === false,
      speaking: p ? speaking.get(p.peer) === true : false,
      // 1:1 only, and not for an announcement that failed to verify.
      ...(!s.group && !p?.refused && props.picture ? { face: { name: props.name, src: props.picture } } : {}),
      trust: callTrust(props.contact, p?.verified ?? false, p?.refused ?? false),
      poor: false
    };
  };
  // A 1:1 call shows the other person from the first ring; a group shows who joined.
  return s.group ? s.participants.map(tile) : [tile(s.participants[0] ?? null)];
});
const self = computed<CallPerson>(() => ({
  id: "self",
  name: t("call.you"),
  ...ownFace(),
  stream: hasCamera.value && s.camera ? calls.localStream.value : null,
  muted: !s.microphone,
  speaking: selfSpeaking.value,
  trust: "verified",
  // Only our own link is measured: the estimate says nothing about the others'.
  poor: s.network === "poor"
}));
/** Someone else's shared screen; ours is not shown back to us (the bar says we are sharing). */
const shared = computed<CallPerson | null>(() => {
  for (const p of s.participants) {
    const screen = calls.peerStreams.value.get(p.peer)?.screen;
    if (!screen || p.media?.screen === false) continue;
    return { id: `screen-${p.peer}`, name: t("call.screen.of", { name: nameOf(p.name) }), accent: accentFor(String(p.peer)), stream: screen.stream, muted: false, speaking: false, trust: callTrust(props.contact, p.verified, p.refused), poor: false, screen: true };
  }
  return null;
});
const trust = computed(() => worstTrust(s.participants.map((p) => callTrust(props.contact, p.verified, p.refused))));
const refused = computed(() => {
  const who = s.participants.find((p) => p.refused);
  return who ? t("call.forged", { name: nameOf(who.name) }) : "";
});
const host = computed(() => {
  const detail = s.conversation ? groups.state.detail[s.conversation] : undefined;
  const members = (detail?.members ?? []).map((member) => ({
    member: member.member,
    name: member.displayName ?? (s.conversation ? groups.nameOf(s.conversation, member.member) : null) ?? t("qxp2.unnamed")
  }));
  return hostViewOf(s.host, members, t("qxp2.unnamed"), accentFor);
});
const notice = computed(() => {
  if (s.host?.waitingRoom && !s.host.canJoin && !s.host.host) return t("call.host.waitingToJoin");
  if (s.presenting && s.screenNoAudio) return t("call.screen.noAudio");
  return "";
});
const screenEnded = computed(() => (s.screenEnded ? (s.screenEnded.name ? t("call.screen.ended.named", { name: nameOf(s.screenEnded.name) }) : t("call.screen.ended.anon")) : ""));
// The notice leaves by itself: it only tells what already happened.
let endedTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => s.screenEnded,
  (ended) => {
    clearTimeout(endedTimer);
    if (ended) endedTimer = setTimeout(() => calls.dismissScreenEnded(), 8_000);
  }
);
onBeforeUnmount(() => clearTimeout(endedTimer));
const canShare = computed(() => active.value && typeof navigator.mediaDevices?.getDisplayMedia === "function");
const pinned = computed(() => (s.pinned === null ? null : String(s.pinned)));

const now = useNow(() => s.activeSinceMs !== null);
const timer = ref("");
// Over, it keeps how long the call lasted.
watch(
  () => (s.phase === "ended" ? null : s.activeSinceMs === null ? "" : formatCallDuration(now.value - s.activeSinceMs)),
  (text) => text !== null && (timer.value = text),
  { immediate: true }
);
/** Nobody was there, or the line broke: calling again makes sense. Not after a refusal. */
const again = computed(() => s.conversation !== null && !s.problem && ["noAnswer", "connectionLost", "unreachable"].includes(s.ended?.reason ?? ""));
function toChat(): void {
  const id = s.conversation;
  if (s.phase === "ended") calls.dismiss();
  else docked.value = true;
  if (id !== null) emit("chat", id);
}
function callAgain(): void {
  if (s.conversation !== null) calls.request(s.conversation, s.video);
}

const compactQuery = typeof window.matchMedia === "function" ? window.matchMedia("(width < 600px)") : null;
const compact = ref(compactQuery?.matches ?? false);
const onCompact = (event: MediaQueryListEvent): void => {
  compact.value = event.matches;
};
compactQuery?.addEventListener("change", onCompact);
onBeforeUnmount(() => compactQuery?.removeEventListener("change", onCompact));

const docked = ref(false);
/** The comparison opens over the call; a group's members are compared from the group. */
const verifying = ref(false);
const safetyOf = computed(() => (s.group ? null : props.contact));
// Docked, an ended call has no stage to tell why: its bar leaves at once.
watch(
  () => s.phase,
  (phase) => {
    if (phase === "ended" && docked.value) calls.dismiss();
  }
);
</script>

<template>
  <CallRoom
    :data-call-phase="s.phase"
    :data-call-group="s.group ? '' : undefined"
    :title="name"
    :picture="picture"
    :accent="accent"
    :video="s.video"
    :failed="s.problem !== null"
    :again="again"
    :status="status"
    :ended-text="s.phase === 'ended' ? endedText : ''"
    :timer="timer"
    :verified="s.peerVerified"
    :trust="s.participants.length ? trust : undefined"
    :refused="refused"
    :key-changed="safetyOf?.keyChanged ?? false"
    :check-failed="safetyOf?.checkFailed ?? false"
    :network="s.network"
    :people="people"
    :self="self"
    :presenter="pinned"
    :shared="shared"
    :sharing="s.presenting"
    :notice="notice"
    :self-view="s.selfView"
    :screen="s.screen"
    :screen-picked="s.screenPicked"
    :screen-preview="calls.screenPreview.value"
    :screen-tier="s.screenTier"
    :screen-problem="s.screenProblem"
    :screen-ended="screenEnded"
    :microphone="s.microphone"
    :camera="s.camera"
    :has-camera="hasCamera"
    :can-share="canShare"
    :docked="docked"
    :compact="compact"
    :host="host"
    @verify="verifying = true"
    @microphone="calls.toggleMicrophone()"
    @camera="calls.toggleCamera()"
    @screen-options="(options) => void calls.setScreenOptions(options)"
    @screen-pick="void calls.pickScreen()"
    @screen-cancel="calls.cancelScreen()"
    @screen-start="void calls.confirmScreen()"
    @dismiss-ended="calls.dismissScreenEnded()"
    @dismiss-problem="calls.dismissScreenProblem()"
    @stop-share="calls.stopScreen()"
    @pin="(id) => calls.pin(id === null ? null : Number(id))"
    @self-view="calls.setSelfView"
    @dock="docked = !docked"
    @hang-up="calls.hangUp()"
    @close="toChat"
    @chat="toChat"
    @again="callAgain"
    @host="(action) => void calls.hostAction(action).catch((error: unknown) => console.warn('call host action refused', errorCode(error)))"
  >
    <SafetyNumberDialog v-if="safetyOf" :open="verifying" :contact="safetyOf" @close="verifying = false" />
  </CallRoom>
  <CallVoice v-for="v in voices" :key="v.id" :stream="v.stream" :active="active" @speaking="(on) => speaking.set(v.peer, on)" />
</template>
