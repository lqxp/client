<script setup lang="ts">
/**
 * The call, 1:1 or group: one page in the colour of
 * the person or group. The faces take their places from the free room and
 * how many they are, so nobody moves when somebody speaks, but for the one
 * who takes the large place. A shared screen stands on a stage, and the
 * place of who shares runs into it. One line at a time says what is wrong.
 * Docked, a layer along the top edge. Presentational.
 *
 * Our own view is small, in a corner; it moves by drag or arrow keys and can
 * be hidden.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { chatTint } from "@/ui/chatTint";
import Avatar from "@/ui/Avatar.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { sheetHost } from "@/ui/m3/sheetHost";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { arrowBack, call as callIcon, callEnd, chat, close, group, mic, micOff, moreVert, networkCheck, person, presentToAll, settings, stopScreenShare, swapHoriz, verifiedUser, videocam, videocamOff, visibility, visibilityOff, warning, wifiOff } from "@/ui/icons/symbols";
import { openFromRing, useGlide, usePush } from "@/ui/motion/callMotion";
import CallPeople from "./CallPeople.vue";
import CallScreen from "./CallScreen.vue";
import CallTile from "./CallTile.vue";
import ScreenShareSheet from "./ScreenShareSheet.vue";
import { cornerAfterKey, nearestCorner, seated, seats, wantsLarge, type Corner } from "./callView";
import { DEFAULT_SCREEN, SCREEN_PRESETS, type ScreenOptions } from "./screen";
import type { ScreenProblem } from "./callStore";
import type { CallPerson, CallTrust, HostAction, HostView } from "./types";
import "./call.css";

const props = defineProps<{
  title: string;
  status: string;
  /** Set once the call ended: the reason, shown instead of the stage. */
  endedText: string;
  timer: string;
  /** Media of the others decrypt under keys bound to their MLS leaves. */
  verified: boolean;
  /** Shown as an alert: someone's announcement did not verify. */
  refused: string;
  /** The contact's key changed and is not verified again: said on the call, which goes on. */
  keyChanged?: boolean;
  /** The numbers did not match: said in place of "the key changed". */
  checkFailed?: boolean;
  network: "good" | "poor" | "reconnecting";
  people: readonly CallPerson[];
  self: CallPerson | null;
  /** Colour of the page: the picture of the person or group, else their accent. */
  picture?: string;
  accent?: string;
  video?: boolean;
  /** The call broke off on an error. */
  failed?: boolean;
  /** Ended without them: calling again makes sense. */
  again?: boolean;
  /** Id of the person the user pinned in the large place, or null. */
  presenter: string | null;
  /** The weakest verification state among the others, shown in the header. */
  trust?: CallTrust | undefined;
  /** A shared screen (someone's or ours), shown large. */
  shared?: CallPerson | null;
  /** We are sharing our screen. */
  sharing?: boolean;
  /** Something to tell about the call (waiting to join or no sound captured). */
  notice?: string;
  selfView?: { readonly hidden?: boolean; readonly corner?: Corner };
  screen?: ScreenOptions;
  /** The browser's picker gave a source (`screenPreview` shows it to us only). */
  screenPicked?: boolean;
  screenPreview?: MediaStream | null;
  /** Tier the screen is sent at now (kbit/s); below the preset's, the link is short. */
  screenTier?: number | null;
  screenProblem?: ScreenProblem | null;
  /** Someone stopped sharing: the line to show. */
  screenEnded?: string;
  microphone: boolean;
  camera: boolean;
  hasCamera: boolean;
  canShare: boolean;
  docked: boolean;
  compact: boolean;
  host: HostView;
  /** The people panel starts open (screenshots). */
  peopleShown?: boolean;
  /** The screen-share sheet starts open (screenshots). */
  shareShown?: boolean;
}>();
const emit = defineEmits<{
  /** Compare the contact's new key. */
  verify: [];
  microphone: [];
  camera: [];
  screenOptions: [options: ScreenOptions];
  screenPick: [];
  screenCancel: [];
  screenStart: [];
  stopShare: [];
  dismissEnded: [];
  dismissProblem: [];
  dock: [];
  hangUp: [];
  close: [];
  again: [];
  /** Shows the conversation of the call. */
  chat: [];
  host: [action: HostAction];
  pin: [id: string | null];
  selfView: [view: { hidden: boolean; corner: Corner }];
}>();
const { t } = useI18n();

const moreOpen = ref(false);
const peopleOpen = ref(props.peopleShown === true);
const ended = computed(() => props.endedText !== "");
const tint = computed(() => chatTint(props.picture ?? "", props.accent ?? props.people[0]?.accent ?? ""));

// The free room, read again whenever it changes.
const root = ref<HTMLElement | null>(null);
const field = ref<HTMLElement | null>(null);
/** Its height follows the size of the text. */
const head = ref<HTMLElement | null>(null);
const page = ref({ w: 0, h: 0, text: 1 });
// A phone, until it is read.
const free = ref({ w: 370, h: 560 });
const measure = (): void => {
  const [at, all] = [field.value, root.value];
  if (all) page.value = { w: all.clientWidth, h: all.clientHeight, text: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 };
  if (!at) return;
  const pad = getComputedStyle(at);
  free.value = { w: at.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight), h: at.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) };
};
const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
watch(
  [root, field, head],
  (now, before) => {
    for (const el of before) if (el) sizes?.unobserve(el);
    for (const el of now) if (el) sizes?.observe(el);
    measure();
  },
  { flush: "post" }
);
onBeforeUnmount(() => sizes?.disconnect());
/** A phone lying down: the buttons in a column at the edge. */
const lying = computed(() => page.value.h > 0 && page.value.h < 420);

// The large place goes to who is kept there, else to who speaks, and at most every 2 s.
const LARGE_MS = 2_000;
const order = ref<string[]>([]);
let changed = -Infinity;
let later: ReturnType<typeof setTimeout> | undefined;
function seatAll(): void {
  clearTimeout(later);
  const here = props.people.map((p) => p.id);
  const wanted = wantsLarge(props.people, props.presenter);
  const wait = wanted === props.presenter || order.value.length === 0 ? 0 : changed + LARGE_MS - performance.now();
  const next = seated(order.value, here, wait > 0 ? null : wanted);
  if (wait > 0 && wanted !== null && wanted !== next[0]) later = setTimeout(seatAll, wait);
  if (next[0] !== order.value[0]) changed = performance.now();
  order.value = next;
}
watch(() => [props.presenter, ...props.people.map((p) => (p.speaking ? `${p.id} speaks` : p.id))].join("|"), seatAll, { immediate: true });
onBeforeUnmount(() => clearTimeout(later));
const byId = computed(() => new Map(props.people.map((p) => [p.id, p])));
const seatedPeople = computed(() => order.value.flatMap((id) => byId.value.get(id) ?? []));
const places = computed(() => seats(free.value.w, free.value.h, props.people.length, page.value.text));
const sitting = computed(() => (places.value.length < seatedPeople.value.length ? seatedPeople.value.slice(0, Math.max(1, places.value.length - 1)) : seatedPeople.value).flatMap((p, i) => (places.value[i] ? [{ p, seat: places.value[i] }] : [])));
/** Those without a place: the last round says how many, and opens the list. */
const rest = computed(() => {
  const count = places.value.length ? props.people.length - sitting.value.length : 0;
  const seat = places.value[sitting.value.length];
  return count > 0 && seat ? { count, seat } : null;
});

/** On the stage: somebody's screen, or the word that ours is shared. */
const stage = computed(() => !ended.value && (props.shared != null || props.sharing === true));
const sharer = computed(() => (props.shared ? (props.people.find((p) => `screen-${p.id}` === props.shared?.id) ?? (props.people.length === 1 ? props.people[0] : undefined))?.id : "self"));
/** Beside the stage in the order they came, but the one who shares is not first: their place runs into the stage clear of its corner. */
const beside = computed(() => {
  const list = [...(props.shared || !props.self ? [] : [props.self]), ...props.people];
  const first = list[0];
  return props.shared && first && first.id === sharer.value && list[1] ? [list[1], first, ...list.slice(2)] : list;
});

// "{name} is here", for 3 s in place of the time. A 1:1 call has one name, said already.
const here = ref("");
let hereTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => props.people,
  (now, before) => {
    const came = props.timer && before.length ? now.find((p) => !before.some((b) => b.id === p.id)) : undefined;
    if (!came) return;
    here.value = t("call.here", { name: came.name });
    clearTimeout(hereTimer);
    hereTimer = setTimeout(() => (here.value = ""), 3_000);
  }
);
onBeforeUnmount(() => clearTimeout(hereTimer));

/** The one line: the key first, then what was cut, the screen, the network. */
const line = computed(() => {
  if (ended.value) return null;
  if (props.keyChanged) return { is: "key", icon: warning, text: props.checkFailed ? t("conversation.keyGate.failed", { name: props.title }) : t("call.keyLine", { name: props.title }) } as const;
  if (props.refused) return { is: "refused", icon: warning, text: props.refused } as const;
  if (props.screenProblem && !shareOpen.value) return { is: "problem", icon: warning, text: t(`call.screen.problem.${props.screenProblem}`) } as const;
  if (props.network !== "good") return { is: "network", icon: props.network === "poor" ? networkCheck : wifiOff, text: t(`call.network.${props.network}`) } as const;
  if (props.notice) return { is: "notice", icon: props.sharing ? presentToAll : person, text: props.notice } as const;
  if (props.screenEnded) return { is: "ended", icon: stopScreenShare, text: props.screenEnded } as const;
  return null;
});
const LINE_IDS = { key: "data-call-key-changed", refused: "data-call-refused", problem: "data-call-screen-problem", network: "data-call-network", notice: "data-call-notice", ended: "data-call-screen-ended" } as const;

const DEFAULT_VIEW: { hidden: boolean; corner: Corner } = { hidden: false, corner: "bottomEnd" };
const view = computed(() => ({ ...DEFAULT_VIEW, ...props.selfView }));
const showSelf = computed(() => props.self !== null && !view.value.hidden && !ended.value && (stage.value ? !props.compact && props.shared != null : props.people.length > 0));
const selfSize = computed(() => {
  const small = props.compact || lying.value || stage.value;
  if (small && props.self?.stream && !stage.value) return props.people.length > 1 || lying.value ? 64 : 88;
  return small ? (page.value.w < 340 || lying.value || stage.value ? 52 : 56) : 88;
});

// Our view goes to the corner nearest to where it is dropped, or where an arrow key points.
const drag = ref<{ x: number; y: number; dx: number; dy: number } | null>(null);
const rtl = (): boolean => getComputedStyle(root.value ?? document.body).direction === "rtl";
function moveTo(corner: Corner): void {
  if (corner !== view.value.corner) emit("selfView", { hidden: view.value.hidden, corner });
}
function onSelfDown(event: PointerEvent): void {
  if (stage.value || !(event.currentTarget instanceof HTMLElement)) return;
  event.currentTarget.setPointerCapture(event.pointerId);
  drag.value = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
}
function onSelfMove(event: PointerEvent): void {
  if (drag.value) drag.value = { ...drag.value, dx: event.clientX - drag.value.x, dy: event.clientY - drag.value.y };
}
function onSelfUp(event: PointerEvent): void {
  const box = root.value?.getBoundingClientRect();
  const moved = drag.value !== null && Math.hypot(drag.value.dx, drag.value.dy) > 8;
  drag.value = null;
  if (!box || !moved) return;
  moveTo(nearestCorner(rtl() ? box.right - event.clientX : event.clientX - box.left, event.clientY - box.top, box.width, box.height));
}
function onSelfKey(event: KeyboardEvent): void {
  if (stage.value) return;
  const next = cornerAfterKey(view.value.corner, event.key, rtl());
  if (!next) return;
  event.preventDefault();
  moveTo(next);
}

// Screen sharing: quality, what to optimise and the sound are chosen in the sheet; the source in the browser's own picker.
const shareOpen = ref(false);
// Screenshots: the sheet opens once the room is up, as it does for a person.
onMounted(() => {
  if (props.shareShown) shareOpen.value = true;
});
const shareOptions = computed(() => props.screen ?? DEFAULT_SCREEN);
function closeShare(): void {
  shareOpen.value = false;
  if (props.screenPicked) emit("screenCancel");
}
/** The link cannot carry the quality chosen. */
const lowered = computed(() => props.screenTier != null && props.screenTier < SCREEN_PRESETS[shareOptions.value.preset].kbps);

/** What "more" offers: only what can be done now. The phone's bar has no room for the first two. */
const more = computed(() => [
  ...(props.compact && props.canShare ? [{ id: "share", icon: props.sharing ? stopScreenShare : presentToAll, label: t(props.sharing ? "call.screen.stop" : "call.screen.start"), run: share }] : []),
  ...(props.sharing ? [{ id: "switch", icon: swapHoriz, label: t("call.screen.switch"), run: () => ((shareOpen.value = true), emit("screenPick")) }, { id: "settings", icon: settings, label: t("call.screen.settings"), run: () => (shareOpen.value = true) }] : []),
  ...(props.compact ? [{ id: "people", icon: group, label: t("call.people.title"), run: () => (peopleOpen.value = true) }] : []),
  { id: "self", icon: view.value.hidden ? visibility : visibilityOff, label: t(view.value.hidden ? "call.selfView.show" : "call.selfView.hide"), run: () => emit("selfView", { hidden: !view.value.hidden, corner: view.value.corner }) }
]);
const MORE_IDS: Record<string, string> = { share: "data-call-share", switch: "data-call-share-switch", settings: "data-call-share-settings", people: "data-call-people-open", self: "data-call-self-toggle" };
function share(): void {
  if (props.sharing) emit("stopShare");
  else shareOpen.value = true;
}
async function choose(run: () => unknown): Promise<void> {
  moreOpen.value = false;
  // The sheet that opens next takes the focus after this one gave it back.
  await nextTick();
  run();
}

// The call sits in the top layer: its sheets open inside it, or they would show beneath it.
const sheets = ref<HTMLElement | null>(null);
provide(sheetHost, sheets);
useGlide(root, () => order.value.join(" "));
usePush(root, () => props.docked);
/** On the layer: who speaks first. */
const faces = computed(() => [...props.people].sort((a, b) => Number(b.speaking) - Number(a.speaking)));
onMounted(() => {
  root.value?.showPopover?.();
  if (root.value) openFromRing(root.value);
});
</script>

<template>
  <section ref="root" :class="['call-room', { 'is-docked': docked, 'is-compact': compact, 'is-lying': lying, 'is-stage': stage, 'is-lost': network === 'reconnecting', 'is-ended': ended }]" :data-sheet="failed ? 'red' : 'chat'" :style="tint" :aria-label="t('call.panel')" popover="manual">
    <div ref="sheets" class="call-room__sheets"></div>
    <!-- Sheets of the caller's: here, they open above the call. -->
    <slot />
    <template v-if="docked">
      <button type="button" class="call-room__open m3-interactive m3-ring-in" data-call-dock @click="emit('dock')">
        <span class="m3-state motion-state" aria-hidden="true"></span>
        <span class="call-room__faces" aria-hidden="true">
          <Avatar v-for="p in faces.slice(0, 3)" :key="p.id" :class="{ 'is-speaking': p.speaking }" :name="p.face?.name || p.name" :src="p.face?.src ?? ''" :accent="p.accent" />
          <span v-if="faces.length > 3">+{{ faces.length - 3 }}</span>
        </span>
        <span class="call-room__names">
          <strong class="m3-ellipsis">{{ title }}</strong>
          <span class="m3-ellipsis">{{ network === "reconnecting" ? t("call.network.reconnecting") : sharing ? t("call.screen.title.live") : timer || status }}</span>
        </span>
        <span class="m3-visually-hidden">{{ t("call.chat.hide") }}</span>
      </button>
      <button type="button" class="call-key is-mic m3-interactive m3-ring motion-state" :class="{ 'is-off': !microphone }" :aria-label="t(microphone ? 'call.mute' : 'call.unmute')" :aria-pressed="!microphone" data-call-mute @click="emit('microphone')"><MaterialSymbol class="m3-icon" :icon="microphone ? mic : micOff" /></button>
      <button type="button" class="call-key is-leave m3-interactive m3-ring" :aria-label="t('call.hangUp')" data-call-hangup @click="emit('hangUp')"><MaterialSymbol class="m3-icon" :icon="callEnd" /></button>
    </template>

    <div v-else-if="ended" class="call-end">
      <Avatar class="call-end__face" :name="people[0]?.face?.name || title" :src="people[0]?.face?.src ?? ''" :accent="accent ?? people[0]?.accent ?? ''" />
      <h2 class="call-end__why" role="status" data-call-ended>{{ endedText }}</h2>
      <p v-if="timer" class="call-end__time">{{ timer }}</p>
      <div class="call-end__acts">
        <button v-if="again" type="button" class="call-act is-main m3-interactive m3-ring" data-call-again @click="emit('again')"><MaterialSymbol class="m3-icon" :icon="callIcon" />{{ t("call.prejoin.join") }}</button>
        <button type="button" class="call-act m3-interactive m3-ring" :class="{ 'is-main': !again }" data-call-close @click="emit('close')"><MaterialSymbol class="m3-icon" :icon="chat" />{{ t("call.back") }}</button>
      </div>
    </div>

    <template v-else>
      <header ref="head" class="call-room__top">
        <IconButton class="call-room__back" :icon="arrowBack" :label="t('call.chat.show')" data-call-dock @click="emit('dock')" />
        <div class="call-room__heading">
          <h2 class="call-room__title m3-ellipsis">{{ title }}</h2>
          <p v-if="here" class="call-room__sub m3-ellipsis" role="status">{{ here }}</p>
          <p v-else-if="timer" class="call-room__sub" role="timer" data-call-status>{{ timer }}</p>
          <p v-else class="call-room__sub">{{ t(video ? "call.video" : "call.voice") }}</p>
        </div>
        <template v-if="!compact">
          <IconButton :icon="chat" :label="t('call.toChat')" data-call-chat @click="emit('chat')" />
          <IconButton :icon="group" :label="t('call.people.title')" data-call-people-open @click="peopleOpen = true" />
        </template>
        <span v-if="trust" :data-call-trust="trust" :class="['call-room__trust', { 'is-changed': trust === 'changed' }]">
          <IconButton :icon="trust === 'changed' ? warning : verifiedUser" :label="t(`call.trust.${trust}`)" @click="people.length === 1 ? emit('verify') : (peopleOpen = true)" />
        </span>
        <span v-if="verified" class="m3-visually-hidden" data-call-verified>{{ t("call.encrypted") }}. {{ t("call.verified") }}</span>
      </header>

      <component
        :is="line.is === 'key' ? 'button' : 'p'"
        v-if="line"
        v-bind="{ [LINE_IDS[line.is]]: line.is === 'network' ? network : line.is === 'problem' ? screenProblem : '' }"
        :type="line.is === 'key' ? 'button' : undefined"
        :class="['call-line', `is-${line.is}`, { 'm3-interactive m3-ring': line.is === 'key' }]"
        :role="line.is === 'key' ? undefined : line.is === 'refused' || line.is === 'problem' ? 'alert' : 'status'"
        :data-call-verify="line.is === 'key' ? '' : undefined"
        @click="line.is === 'key' && emit('verify')"
      >
        <MaterialSymbol class="m3-icon" :icon="line.icon" />
        <span :role="line.is === 'key' ? 'alert' : undefined">{{ line.text }}</span>
        <IconButton v-if="line.is === 'problem' || line.is === 'ended'" :icon="close" :label="t('m3.close')" @click="line.is === 'problem' ? emit('dismissProblem') : emit('dismissEnded')" />
      </component>

      <div v-if="stage" class="call-stage" data-call-layout="share">
        <div :class="['call-stage__screen', 'call-room__main', { 'is-mine': !shared }]">
          <CallScreen v-if="shared" :key="shared.id" :person="shared" :filled="compact" />
          <div v-else class="call-stage__mine" data-call-sharing>
            <MaterialSymbol class="m3-icon" :icon="presentToAll" />
            <p class="call-stage__word" role="status">{{ t("call.screen.sharing") }}</p>
            <p v-if="lowered" class="call-stage__low" data-share-quality data-lowered="">{{ t("call.screen.lowered") }}</p>
            <button type="button" class="call-act is-main m3-interactive m3-ring" data-call-share-stop @click="emit('stopShare')"><MaterialSymbol class="m3-icon" :icon="stopScreenShare" />{{ t("call.screen.stop") }}</button>
          </div>
        </div>
        <div class="call-stage__people call-room__grid" role="group" tabindex="0" :aria-label="t('call.people.title')">
          <div v-for="p in beside" :key="p.id" :class="['call-stage__tab', { 'call-stage__shared': p.id === sharer }]">
            <CallTile :person="p" :d="compact ? 60 : 52" :room="compact ? 75 * Math.max(1, page.text * 0.8) : 110" :row="!compact" :text="page.text" :self="p.id === 'self'" />
          </div>
        </div>
      </div>
      <div v-else ref="field" :class="['call-room__field', { 'is-one': people.length === 1 }]" data-call-layout="gallery">
        <div v-if="people.length" class="call-room__grid">
          <CallTile v-for="(it, i) in sitting" :key="it.p.id" :class="{ 'is-waiting': !timer }" :person="it.p" :d="it.p.stream ? it.seat.d * 1.06 : it.seat.d" :room="it.seat.name" :large="i === 0" :text="page.text" :style="{ insetInlineStart: `${it.seat.x}px`, insetBlockStart: `${it.seat.y - it.seat.d / 2}px` }" />
          <button v-if="rest" type="button" class="call-room__rest m3-interactive m3-ring" :style="{ '--_d': `${rest.seat.d}px`, insetInlineStart: `${rest.seat.x}px`, insetBlockStart: `${rest.seat.y - rest.seat.d / 2}px` }" :aria-label="t('call.others', { count: String(rest.count) })" data-call-rest @click="peopleOpen = true">+{{ rest.count }}</button>
          <p v-if="!timer && sitting[0]" class="call-room__wait" role="status" :style="{ insetBlockStart: `${sitting[0].seat.y + sitting[0].seat.d / 2}px` }" data-call-status>{{ status }}</p>
        </div>
        <div v-else-if="self" class="call-room__alone">
          <CallTile :person="self" :d="150" self />
          <p class="call-room__word" role="status" :data-call-status="timer ? undefined : ''">{{ timer ? t("call.alone") : status }}</p>
        </div>
      </div>

      <div
        v-if="showSelf && self"
        :class="['call-room__self', 'm3-ring', { 'is-dragging': drag }]"
        :style="drag ? { translate: `${drag.dx}px ${drag.dy}px` } : undefined"
        role="group"
        tabindex="0"
        :aria-label="t('call.selfView.move')"
        :data-self-corner="view.corner"
        data-call-self
        @pointerdown="onSelfDown"
        @pointermove="onSelfMove"
        @pointerup="onSelfUp"
        @pointercancel="drag = null"
        @keydown="onSelfKey"
      >
        <CallTile :person="self" :d="selfSize" :room="140" self />
      </div>

      <div class="call-room__bar" role="group" :aria-label="t('call.controls')">
        <button v-if="canShare && !compact && !lying" type="button" class="call-key m3-interactive m3-ring motion-state" :class="{ 'is-on': sharing }" :aria-label="t(sharing ? 'call.screen.stop' : 'call.screen.start')" :aria-pressed="!!sharing" data-call-share @click="share"><MaterialSymbol class="m3-icon" :icon="presentToAll" /></button>
        <button v-if="hasCamera" type="button" class="call-key m3-interactive m3-ring motion-state" :class="{ 'is-on': camera }" :aria-label="t(camera ? 'call.cameraOff' : 'call.cameraOn')" :aria-pressed="!camera" data-call-camera @click="emit('camera')"><MaterialSymbol class="m3-icon" :icon="camera ? videocam : videocamOff" /></button>
        <button type="button" class="call-key is-mic m3-interactive m3-ring motion-state" :class="{ 'is-off': !microphone }" :aria-label="t(microphone ? 'call.mute' : 'call.unmute')" :aria-pressed="!microphone" data-call-mute @click="emit('microphone')"><MaterialSymbol class="m3-icon" :icon="microphone ? mic : micOff" /></button>
        <button type="button" class="call-key is-leave m3-interactive m3-ring" :aria-label="t('call.hangUp')" data-call-hangup @click="emit('hangUp')"><MaterialSymbol class="m3-icon" :icon="callEnd" /></button>
        <button type="button" class="call-key m3-interactive m3-ring" :aria-label="t('call.more')" aria-haspopup="dialog" :aria-expanded="moreOpen" data-call-more @click="moreOpen = true"><MaterialSymbol class="m3-icon" :icon="moreVert" /></button>
      </div>

      <Sheet :open="moreOpen" :title="t('call.more')" @close="moreOpen = false">
        <List :label="t('call.more')">
          <ListItem v-for="action in more" :key="action.id" interactive :icon="action.icon" :headline="action.label" v-bind="{ [MORE_IDS[action.id] ?? '']: '' }" @click="choose(action.run)" />
        </List>
      </Sheet>
      <Sheet :open="peopleOpen" :title="t('call.people.title')" detent="half" @close="peopleOpen = false">
        <CallPeople :people="people" :host="host" :pinned="presenter" @host="emit('host', $event)" @pin="emit('pin', $event)" />
      </Sheet>
      <ScreenShareSheet
        :open="shareOpen"
        :options="shareOptions"
        :sharing="!!sharing"
        :picked="!!screenPicked"
        :preview="screenPreview ?? null"
        :problem="screenProblem ?? null"
        @update:options="(options) => emit('screenOptions', options)"
        @pick="emit('screenPick')"
        @cancel="emit('screenCancel')"
        @start="shareOpen = false; emit('screenStart')"
        @stop="shareOpen = false; emit('stopShare')"
        @close="closeShare"
      />
    </template>
  </section>
</template>
