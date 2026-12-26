<script setup lang="ts">
/**
 * Before a call leaves (proto prejoin.html): your preview, whose ring
 * changes shape while the microphone picks up your voice (the device
 * check), microphone and camera on or off, which devices, then Call now.
 */
import { computed, onMounted, ref } from "vue";
import { useModalFocus } from "@/ui/focusTrap";
import { useI18n } from "@/composables/useI18n";
import { groups } from "@/qxp2/store/groups";
import { powersOf } from "@/qxp2/store/groupRules";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import MenuSelect from "@/ui/m3/MenuSelect.vue";
import Switch from "@/ui/m3/Switch.vue";
import { arrowBack, call as callIcon, lock, mic, micOff, videocam, videocamOff } from "@/ui/icons/symbols";
import { calls, type CallUiState } from "./callStore";
import CallTile from "./CallTile.vue";
import { useSpeaking } from "./useSpeaking";
import { accentFor } from "@/features/chat/types";
import { chatTint } from "@/ui/chatTint";
import { ownFace } from "./ownFace";
import "./call.css";
import type { CallPerson } from "./types";

/** `state` and `self` replace the call store's and the account's (screenshot fixtures). */
const props = defineProps<{ name: string; src?: string; state?: Readonly<CallUiState>; self?: Pick<CallPerson, "accent" | "face"> }>();
const { t } = useI18n();
const s = props.state ?? calls.state;

const speaking = useSpeaking(calls.localStream, computed(() => s.microphone));
const me = computed<CallPerson>(() => ({
  id: "self",
  name: t("call.you"),
  ...(props.self ?? ownFace()),
  stream: s.video && s.camera ? calls.localStream.value : null,
  muted: !s.microphone,
  speaking: speaking.value,
  trust: "verified",
  poor: false,
}));
const microphones = computed(() => s.microphones.map((d) => ({ value: d.id, label: d.label })));
const cameras = computed(() => s.cameras.map((d) => ({ value: d.id, label: d.label })));
const canChooseWaiting = computed(() => {
  const group = s.group && s.conversation !== null ? groups.groupOf(s.conversation) : null;
  return group !== null && powersOf(group).moderate;
});

const tint = computed(() => chatTint(props.src ?? "", accentFor(s.conversation ?? props.name)));
/** Our picture stands as large as the room beside it lets it. */
const d = typeof window === "undefined" ? 240 : Math.min(340, Math.round(innerWidth * 0.5), Math.round(innerHeight * 0.36));

const root = ref<HTMLElement | null>(null);
// The top layer puts the screen above everything without a z-index.
onMounted(() => root.value?.showPopover());
// Full screen and modal: Tab stays in it, Call now has the focus first.
useModalFocus(root, () => root.value?.querySelector<HTMLElement>("[data-call-join]"));
</script>

<template>
  <section ref="root" class="call-room call-prejoin" :data-sheet="s.problem === 'devices' ? 'red' : 'chat'" :style="tint" popover="manual" role="dialog" aria-modal="true" aria-labelledby="call-prejoin-title" data-call-phase="prejoin" @keydown.esc="calls.dismiss()">
    <header class="call-room__top">
      <IconButton :icon="arrowBack" :label="t('shell.cancel')" @click="calls.dismiss()" />
      <h2 id="call-prejoin-title" class="call-room__title">{{ t("call.prejoin.title", { name: props.name }) }}</h2>
    </header>
    <div class="call-prejoin__body">
      <div class="call-prejoin__preview">
        <CallTile :person="me" :d="d" self :aria-label="t('call.prejoin.preview')" />
        <div class="call-prejoin__keys">
          <button v-if="s.video" type="button" class="call-key m3-interactive m3-ring motion-state" :class="{ 'is-on': s.camera }" :aria-label="t(s.camera ? 'call.cameraOff' : 'call.cameraOn')" :aria-pressed="!s.camera" data-call-camera @click="calls.toggleCamera()"><MaterialSymbol class="m3-icon" :icon="s.camera ? videocam : videocamOff" /></button>
          <button type="button" class="call-key is-mic m3-interactive m3-ring motion-state" :class="{ 'is-off': !s.microphone }" :aria-label="t(s.microphone ? 'call.mute' : 'call.unmute')" :aria-pressed="!s.microphone" data-call-mute @click="calls.toggleMicrophone()"><MaterialSymbol class="m3-icon" :icon="s.microphone ? mic : micOff" /></button>
        </div>
      </div>
      <div class="call-prejoin__side">
        <List segmented :label="t('call.controls')">
          <ListItem :headline="t('call.encrypted')" :supporting="t('call.ipBadge')" :icon="lock" tone="secondary" />
          <ListItem :headline="t('call.prejoin.microphone')" :supporting="t('call.dtxNotice')" :icon="mic" tone="secondary" data-call-dtx />
          <ListItem v-if="canChooseWaiting" :headline="t('call.host.waitingRoom')" :icon="lock" data-call-waiting-room>
            <template #trailing><Switch name="callWaitingRoom" :model-value="s.waitingRoom" @update:model-value="calls.setWaitingRoom($event)"><span class="m3-visually-hidden">{{ t("call.host.waitingRoom") }}</span></Switch></template>
          </ListItem>
          <ListItem v-if="s.microphones.length > 1" :headline="t('call.prejoin.microphone')" :icon="mic" data-call-device="microphone">
            <template #trailing><MenuSelect :model-value="s.microphoneId" :options="microphones" :label="t('call.prejoin.microphone')" @update:model-value="calls.chooseDevice('microphone', String($event))" /></template>
          </ListItem>
          <ListItem v-if="s.video && s.cameras.length > 1" :headline="t('call.prejoin.camera')" :icon="videocam" data-call-device="camera">
            <template #trailing><MenuSelect :model-value="s.cameraId" :options="cameras" :label="t('call.prejoin.camera')" @update:model-value="calls.chooseDevice('camera', String($event))" /></template>
          </ListItem>
        </List>
        <p v-if="s.problem === 'devices'" class="call-prejoin__wrong" role="alert">{{ t("call.devices") }}</p>
        <button type="button" class="call-act is-main m3-interactive m3-ring" :disabled="s.problem === 'devices'" data-call-join @click="calls.join()"><MaterialSymbol class="m3-icon" :icon="callIcon" />{{ t("call.prejoin.join") }}</button>
      </div>
    </div>
  </section>
</template>

<style>
@layer components {
  /* The m3 pieces take its inks. */
  .call-prejoin {
    --c-on-surface: var(--_ink);
    --c-on-surface-variant: var(--_quiet);
    --c-surface-container: var(--_strong);
    --c-surface-container-low: var(--_strong);
    --c-surface-container-high: var(--_strong);
    --c-surface-container-highest: var(--_strong);
    --c-secondary-container: var(--_f);
    --c-on-secondary-container: var(--_ink);
    --c-outline: var(--_quiet);
    --c-outline-variant: var(--_quiet);
  }

  /* What the network sees is read whole. */
  .call-prejoin [data-call-dtx] .m3-list-item__supporting {
    -webkit-line-clamp: none;
  }

  .call-prejoin__body {
    display: flex;
    grid-area: line / 1 / bar / 1;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: calc(24 * var(--u)) calc(48 * var(--u));
    padding: calc(16 * var(--u)) calc(16 * var(--u)) calc(32 * var(--u));
    overflow: auto;
  }

  .call-prejoin__preview {
    display: grid;
    justify-items: center;
    gap: calc(18 * var(--u));
  }

  .call-prejoin__keys {
    display: flex;
    align-items: center;
    gap: calc(12 * var(--u));
  }

  /* Narrower than its basis on a phone. */
  .call-prejoin__side {
    display: grid;
    flex: 0 1 26rem;
    gap: calc(14 * var(--u));
    min-inline-size: 0;
  }

  .call-prejoin__wrong {
    margin: 0;
    font-size: calc(16 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--sheet-line);
  }

  .call-prejoin .call-act:disabled {
    opacity: 0.5;
  }
}
</style>
