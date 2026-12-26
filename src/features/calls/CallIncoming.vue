<script setup lang="ts">
/**
 * A call ringing on this device: who, voice or video, answer or decline. A
 * phone gives it the whole screen; on a computer it comes down from the top
 * edge and pushes the page. No sound of ours: the face beats.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { call as callIcon, callEnd, videocam } from "@/ui/icons/symbols";
import Avatar from "@/ui/Avatar.vue";
import { chatTint } from "@/ui/chatTint";
import { calls, type CallUiState } from "./callStore";
import { comeDown, leaveRing, usePush } from "@/ui/motion/callMotion";
import "./call.css";

/** `state` replaces the call store's (screenshot fixtures). */
const props = defineProps<{ name: string; src?: string; accent?: string; status: string; state?: Readonly<CallUiState> }>();
const { t } = useI18n();
const s = props.state ?? calls.state;
const root = ref<HTMLElement | null>(null);
const first = ref<HTMLElement | null>(null);
const tint = computed(() => chatTint(props.src ?? "", props.accent ?? ""));

const onTop = typeof window.matchMedia === "function" ? window.matchMedia("(width >= 600px) and (height >= 420px)") : null;
const pushes = ref(onTop?.matches ?? false);
const onSize = (event: MediaQueryListEvent): void => void (pushes.value = event.matches);
usePush(root, () => pushes.value);

// In the top layer (above everything without a z-index). The focus stays where
// the person is: somebody typing would answer, microphone open, with their next
// Space or Enter. F6 goes to the answer button, and back.
let before: Element | null = null;
const inside = (): boolean => root.value?.contains(document.activeElement) ?? false;
const goBack = (): void => {
  if (before instanceof HTMLElement && before.isConnected) before.focus();
};
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== "F6" || event.ctrlKey || event.metaKey || event.altKey) return;
  // Before the frame, whose F6 walks its own landmarks.
  event.preventDefault();
  event.stopImmediatePropagation();
  if (inside()) return goBack();
  before = document.activeElement;
  first.value?.focus();
}

// Another tab is in front: this one's title says who calls, one second out of two.
let title = "";
let blink: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  root.value?.showPopover();
  if (root.value && pushes.value) comeDown(root.value);
  onTop?.addEventListener("change", onSize);
  window.addEventListener("keydown", onKeydown, { capture: true });
  title = document.title;
  blink = setInterval(() => (document.title = document.hidden && document.title === title ? props.status : title), 1_000);
});
onBeforeUnmount(() => {
  clearInterval(blink);
  document.title = title;
  onTop?.removeEventListener("change", onSize);
  window.removeEventListener("keydown", onKeydown, { capture: true });
  // Answered: a key still held must not write in the chat behind the call.
  if (inside() && !calls.running.value) goBack();
  // The call that replaces this one opens from where it was.
  if (root.value) leaveRing(root.value);
});
</script>

<template>
  <section ref="root" class="call-incoming" popover="manual" role="alertdialog" data-sheet="chat" :style="tint" aria-labelledby="call-incoming-status" data-call-phase="incoming">
    <div class="call-incoming__face">
      <span class="call-incoming__ring motion-beat"></span><span class="call-incoming__ring motion-beat-far"></span>
      <Avatar class="motion-beat" :name="props.name" :src="props.src ?? ''" :accent="props.accent ?? 'blue'" />
    </div>
    <h2 id="call-incoming-status" class="call-incoming__status" role="alert" data-call-status>{{ props.status }}</h2>
    <!-- Until its "Do not show again" was chosen on this device. -->
    <p v-if="!calls.noticeHidden()" class="call-incoming__first" data-call-dtx>{{ t("call.ipNotice.body") }} {{ t("call.dtxNotice") }}</p>
    <div class="call-incoming__actions">
      <button v-if="s.video" ref="first" type="button" class="call-act is-main is-video m3-interactive m3-ring" aria-keyshortcuts="F6" data-call-accept="video" @click="calls.accept(true)"><MaterialSymbol class="m3-icon" :icon="videocam" />{{ t("call.incoming.acceptVideo") }}</button>
      <button type="button" class="call-act is-no m3-interactive m3-ring" data-call-decline @click="calls.decline()"><MaterialSymbol class="m3-icon" :icon="callEnd" />{{ t("call.decline") }}</button>
      <button v-if="s.video" type="button" class="call-act m3-interactive m3-ring" :aria-label="t('call.incoming.acceptVoice')" data-call-accept="voice" @click="calls.accept(false)"><MaterialSymbol class="m3-icon" :icon="callIcon" />{{ t("call.incoming.withoutVideo") }}</button>
      <button v-else ref="first" type="button" class="call-act is-main m3-interactive m3-ring" aria-keyshortcuts="F6" data-call-accept="voice" @click="calls.accept(true)"><MaterialSymbol class="m3-icon" :icon="callIcon" />{{ t("call.accept") }}</button>
    </div>
  </section>
</template>
