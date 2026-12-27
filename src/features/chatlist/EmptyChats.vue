<script setup lang="ts">
/**
 * Discussions while there is no chat at all: a pile of sheets, one of them
 * open. My code, my link, the scanner, the short code, and the product's
 * channel at the foot. On a wide page the sheets stand side by side. What it
 * does comes from `actions`, so the screens of the harness can show every
 * state. The camera is asked for only by the tap that opens the scanner.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import type { InviteCode } from "@/qxp2/protocol";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { arrowBack, check, contentCopy, key, link as linkIcon, qrCode2, qrCodeScanner, refresh, share, star, wifiOff } from "@/ui/icons/symbols";
import QrCode from "@/ui/QrCode.vue";
import { BUBBLES } from "@/ui/qr";
import { useQrCamera } from "@/ui/useQrCamera";
import { jumpTo, reducedMotion, springTo } from "@/ui/motion/spring";
import MyPicture from "@/shell/MyPicture.vue";
import type { Me } from "@/shell/appFrame";
import { formatCountdown, secondsLeft } from "@/shell/backupInvite";
import { errorText } from "@/shell/errors";
import { CODE_LENGTH, formatCode, type PileActions, type PileSheet } from "./pile";
import "@/styles/sheets.css";

const props = withDefaults(
  defineProps<{
    title: string;
    actions: PileActions;
    online?: boolean;
    me?: Me | null;
    /** The product's channel, when this server has one. */
    channel?: string;
    /** The band open at first. */
    start?: PileSheet;
    /** Over another page ("Add someone"): a way back instead of the list's own doors. */
    back?: boolean;
    /** The two group doors, above the bands. */
    groups?: boolean;
    /** A link opened from outside: shown to be confirmed. */
    pasteLink?: string;
  }>(),
  { online: true, me: null, channel: "", start: "qr", back: false, groups: false, pasteLink: "" }
);
const emit = defineEmits<{ saved: []; me: []; channel: []; close: []; joined: []; newGroup: []; joinGroup: [] }>();
const { t } = useI18n();

const open = ref<PileSheet>(props.start);
const root = useTemplateRef<HTMLElement>("root");
const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
const canScan = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices);
const SHEETS = [
  { id: "qr", ground: "green", icon: qrCode2, name: "mine" },
  { id: "link", ground: "gold", icon: canShare ? share : contentCopy, name: canShare ? "share" : "copy" },
  { id: "scan", ground: "brick", icon: qrCodeScanner, name: "scan" },
  { id: "code", ground: "slate", icon: key, name: "code" },
] as const;
/** An open code or link says what it is for; without a link its name stays. */
function heading(sheet: (typeof SHEETS)[number]): string {
  if (sheet.id === open.value && link.value && sheet.id === "qr") return t("pile.show");
  if (sheet.id === open.value && link.value && sheet.id === "link") return t("pile.once");
  return t(`pile.${sheet.name}`);
}
const plain = (id: PileSheet): boolean => id === open.value && link.value !== "" && (id === "qr" || id === "link");

// ---- one sheet opens, the others give way: only their places move.
async function show(id: PileSheet): Promise<void> {
  if (id === open.value) return;
  const sheets = [...(root.value?.querySelectorAll<HTMLElement>("[data-pile-sheet]") ?? [])];
  const before = sheets.map((el) => el.getBoundingClientRect());
  if (open.value === "scan") stop();
  open.value = id;
  problem.value = "";
  await nextTick();
  if (reducedMotion()) return;
  for (const [i, el] of sheets.entries()) {
    const was = before[i];
    if (!was) continue;
    // Where it lies now, without the spring that may still be moving it.
    jumpTo(el, "translateY", 0);
    const now = el.getBoundingClientRect();
    const side = Math.abs(was.top - now.top) < 1;
    const by = side ? was.left - now.left : was.top - now.top;
    if (Math.abs(by) < 1) continue;
    const property = side ? "translateX" : "translateY";
    jumpTo(el, property, by);
    springTo(el, { property, to: 0, spring: "default-spatial" }, by);
  }
}

function tap(id: PileSheet): void {
  // The open heading goes back to my code.
  if (id === open.value) return void show("qr");
  void show(id);
  if (id === "scan" && canScan) void startCamera();
  if (id === "link" && !canShare && link.value) void copy();
}

// ---- my invitation
const link = ref("");
const failed = ref("");
async function invite(): Promise<void> {
  if (link.value) return;
  try {
    link.value = await props.actions.invite();
    failed.value = "";
  } catch (err) {
    failed.value = errorCode(err) === "network" ? "" : errorText(t, errorCode(err));
  }
}
onMounted(invite);
watch(() => props.online, (now) => now && void invite());
const shownLink = computed(() => link.value.replace(/^https?:\/\//, ""));

const copied = ref(false);
const said = ref("");
let copyTimer: ReturnType<typeof setTimeout> | undefined;
async function copy(): Promise<void> {
  clearTimeout(copyTimer);
  try {
    await navigator.clipboard.writeText(link.value);
    copied.value = true;
    said.value = t("pile.copied");
    copyTimer = setTimeout(() => {
      copied.value = false;
      said.value = "";
    }, 2000);
  } catch {
    said.value = "";
    failed.value = t("qxp2.invite.copyFailed");
  }
}
async function shareLink(): Promise<void> {
  // Closed without a choice: nothing to say.
  await navigator.share({ url: link.value }).catch(() => undefined);
}

// ---- someone else's
const picture = useTemplateRef<HTMLInputElement[]>("picture");
const problem = ref("");
const joining = ref(false);
const pasted = ref(props.pasteLink);
async function join(text: string): Promise<void> {
  if (joining.value || !text.trim()) return;
  joining.value = true;
  problem.value = "";
  try {
    const answer = await props.actions.join(text.trim());
    if (answer === "done") emit("joined");
    else problem.value = t(answer === "notALink" ? "shell.invite.notALink" : "shell.invite.safetyCode");
  } catch (err) {
    problem.value = errorText(t, errorCode(err));
  } finally {
    joining.value = false;
  }
  // Not an invitation: the camera goes on.
  if (problem.value && open.value === "scan" && canScan && camera.value !== "camera" && !scanning.value) {
    const why = problem.value;
    await startCamera();
    problem.value = why;
  }
}
const { video, scanning, problem: camera, startCamera, stop, onPicture } = useQrCamera((text) => void join(text));
const noCamera = computed(() => !canScan || camera.value === "camera");
/** Refs inside v-for are lists. */
function hold(el: unknown): void {
  video.value = el instanceof HTMLVideoElement ? el : null;
}
function onHidden(): void {
  if (document.hidden) stop();
  else if (open.value === "scan" && canScan && !noCamera.value && !props.pasteLink) void startCamera();
}
onMounted(() => document.addEventListener("visibilitychange", onHidden));

// ---- the short code
const typed = ref("");
const checking = ref(false);
const mine = ref<InviteCode | null>(null);
const making = ref(false);
const now = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | undefined;
const left = computed(() => (mine.value ? secondsLeft(mine.value.expiresAtMs, now.value) : 0));
watch(typed, (value) => {
  // A link pasted here is taken as it is: the code's own shape would ruin it.
  if (value.includes("/")) {
    typed.value = "";
    return void join(value);
  }
  problem.value = "";
  const tidy = formatCode(value);
  if (tidy !== value) typed.value = tidy;
});
async function useCode(): Promise<void> {
  if (checking.value || typed.value.length !== CODE_LENGTH) return;
  checking.value = true;
  problem.value = "";
  try {
    await props.actions.useCode(typed.value);
    emit("joined");
  } catch (err) {
    const code = errorCode(err);
    problem.value = code === "invalid" || code === "notFound" ? t(`shell.inviteCode.${code}`) : errorText(t, code);
  } finally {
    checking.value = false;
  }
}
async function makeCode(): Promise<void> {
  if (making.value) return;
  making.value = true;
  problem.value = "";
  try {
    mine.value = await props.actions.makeCode();
    now.value = Date.now();
    clearInterval(ticker);
    ticker = setInterval(() => {
      now.value = Date.now();
      if (left.value === 0) clearInterval(ticker);
    }, 1000);
  } catch (err) {
    problem.value = errorText(t, errorCode(err));
  } finally {
    making.value = false;
  }
}

/** The on-screen keyboard took its room: the error and the button of the field in use come into view, and above all the field. */
function reveal(): void {
  const field = document.activeElement;
  if (!root.value || !field?.matches(".heap__field input")) return;
  for (const part of root.value.querySelectorAll(".heap__problem, .heap__form [type=submit]")) part.scrollIntoView({ block: "nearest" });
  field.closest(".heap__field")?.scrollIntoView({ block: "nearest" });
}
let resized: ResizeObserver | undefined;
onMounted(() => {
  resized = new ResizeObserver(reveal);
  if (root.value) resized.observe(root.value);
});
watch([problem, camera, () => typed.value !== ""], reveal, { flush: "post" });

onBeforeUnmount(() => {
  resized?.disconnect();
  clearTimeout(copyTimer);
  clearInterval(ticker);
  document.removeEventListener("visibilitychange", onHidden);
});
</script>

<template>
  <div class="heap" data-chats-empty>
    <header class="heap__head">
      <IconButton v-if="props.back" :icon="arrowBack" :label="t('shell.back')" data-add-back @click="emit('close')" />
      <h1 class="heap__title">{{ props.title }}</h1>
      <IconButton v-if="!props.back" :icon="star" :label="t('saved.title')" data-saved-entry @click="emit('saved')" />
      <MyPicture v-if="props.me" class="heap__me" :me="props.me" @click="emit('me')" />
    </header>
    <slot name="notices" />
    <div v-if="props.groups" class="heap__groups">
      <button type="button" class="heap__button m3-interactive" data-sheet="gold" data-add-group="new" @click="emit('newGroup')">{{ t("groups.create.title") }}</button>
      <button type="button" class="heap__button m3-interactive" data-sheet="gold" data-add-group="join" @click="emit('joinGroup')">{{ t("groups.join.title") }}</button>
    </div>
    <div ref="root" class="heap__sheets">
      <section v-for="sheet in SHEETS" :key="sheet.id" data-pile-sheet :class="['heap__sheet', `heap__sheet--${sheet.id}`, { 'is-open': sheet.id === open }]" :data-sheet="sheet.ground">
        <h2 class="heap__name">
          <button type="button" class="heap__tap m3-interactive" :aria-expanded="sheet.id === open" :aria-controls="sheet.id === open ? `pile-${sheet.id}` : undefined" :data-pile-open="sheet.id" @click="tap(sheet.id)">
            <MaterialSymbol v-if="!plain(sheet.id)" class="m3-icon" :icon="sheet.icon" />
            <span class="heap__words">{{ heading(sheet) }}</span>
          </button>
        </h2>
        <div v-if="sheet.id === open" :id="`pile-${sheet.id}`" class="heap__body motion-come">
          <template v-if="sheet.id === 'qr'">
            <div v-if="link" class="heap__card"><QrCode :value="link" :label="t('pile.mine')" :size="520" /></div>
            <p v-else-if="failed" class="heap__say" role="alert">{{ failed }}</p>
            <div v-else class="heap__none" role="status">
              <svg viewBox="0 0 57 57" fill="currentColor" aria-hidden="true"><path v-for="[x, y] in [[0, 0], [46, 0], [0, 46]]" :key="`${x} ${y}`" fill-rule="evenodd" :d="`M${x} ${y}h11v11h-11zm1.6 1.6v7.8h7.8v-7.8zm1.6 1.6h4.6v4.6h-4.6z`" /></svg>
              <span v-if="!props.online"><MaterialSymbol class="m3-icon" :icon="wifiOff" />{{ t("pile.offline") }}</span>
            </div>
          </template>

          <template v-else-if="sheet.id === 'link'">
            <template v-if="link">
              <p class="heap__link" data-pile-link>{{ shownLink }}</p>
              <button v-if="canShare" type="button" class="heap__button is-main m3-interactive" @click="shareLink"><MaterialSymbol class="m3-icon" :icon="share" />{{ t("pile.share") }}</button>
              <button type="button" :class="['heap__button', 'm3-interactive', { 'is-main': !canShare }]" @click="copy"><MaterialSymbol class="m3-icon" :icon="copied ? check : contentCopy" />{{ t(copied ? "pile.copied" : "pile.copy") }}</button>
              <p v-if="failed" class="heap__problem" role="alert">{{ failed }}</p>
            </template>
            <p v-else-if="failed" class="heap__say" role="alert">{{ failed }}</p>
            <p v-else-if="!props.online" class="heap__say" role="status"><MaterialSymbol class="m3-icon" :icon="wifiOff" />{{ t("pile.waiting") }}</p>
          </template>

          <template v-else-if="sheet.id === 'scan'">
            <template v-if="!props.pasteLink">
            <p v-if="noCamera" class="heap__say" role="alert">{{ t("qr.problem.camera") }}</p>
            <div v-else class="heap__view">
              <video :ref="hold" muted playsinline :aria-label="t('qr.cameraView')"></video>
              <svg viewBox="0 0 96 96" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M2 22V14Q2 2 14 2H22M74 2H82Q94 2 94 14V22M94 74V82Q94 94 82 94H74M22 94H14Q2 94 2 82V74" /></svg>
            </div>
            <button type="button" :class="['heap__button', 'm3-interactive', { 'is-main': noCamera }]" @click="picture?.[0]?.click()">{{ t("qr.choosePicture") }}</button>
            <input ref="picture" type="file" accept="image/*" class="m3-visually-hidden" tabindex="-1" aria-hidden="true" data-qr-picture @change="onPicture" />
            <button v-if="noCamera && canScan" type="button" class="heap__button m3-interactive" @click="startCamera"><MaterialSymbol class="m3-icon" :icon="refresh" />{{ t("qr.useCamera") }}</button>
            </template>
            <p v-if="problem || camera === 'noCode'" class="heap__problem" role="alert">{{ problem || t("qr.problem.noCode") }}</p>
            <form class="heap__field" @submit.prevent="join(pasted)">
              <MaterialSymbol class="m3-icon" :icon="linkIcon" />
              <input v-model="pasted" type="text" name="pile-link" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" :placeholder="t('qxp2.invite.paste')" :aria-label="t('qxp2.invite.paste')" @paste="nextTick(() => join(pasted))" />
            </form>
            <button v-if="pasted" type="button" :class="['heap__button', 'is-main', 'm3-interactive']" :disabled="joining" data-add-link @click="join(pasted)">{{ t("shell.add.title") }}</button>
          </template>

          <template v-else>
            <template v-if="mine && !typed">
              <template v-if="left > 0">
                <p class="heap__code" data-pile-code>{{ mine.code }}</p>
                <!-- Not a live region: a countdown is not read each second. -->
                <p class="heap__left">{{ t("shell.inviteCode.validFor", { time: formatCountdown(left) }) }}</p>
              </template>
              <template v-else>
                <p class="heap__say" role="status">{{ t("shell.inviteCode.expired") }}</p>
                <button type="button" class="heap__button is-main m3-interactive" :disabled="making" @click="makeCode">{{ t("shell.inviteCode.again") }}</button>
              </template>
            </template>
            <p v-if="!props.online" class="heap__problem" role="status"><MaterialSymbol class="m3-icon" :icon="wifiOff" />{{ t("pile.waiting") }}</p>
            <form class="heap__form" @submit.prevent="useCode">
              <span class="heap__field heap__field--code">
                <input v-model="typed" type="text" name="pile-code" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" :placeholder="t('shell.inviteCode.type')" :aria-label="t('shell.inviteCode.type')" :aria-invalid="problem !== '' || undefined" />
              </span>
              <p v-if="problem" class="heap__problem" role="alert">{{ problem }}</p>
              <button v-if="typed" type="submit" :class="['heap__button', 'm3-interactive', { 'is-main': typed.length === CODE_LENGTH && !checking }]" :aria-disabled="typed.length !== CODE_LENGTH || checking || undefined">{{ t(checking ? "shell.inviteCode.checking" : "shell.inviteCode.use") }}</button>
            </form>
            <button v-if="!typed && !mine" type="button" class="heap__button is-main m3-interactive" :disabled="making" @click="makeCode">{{ t("shell.inviteCode.create") }}</button>
          </template>
        </div>
      </section>

      <section v-if="props.channel" class="heap__sheet heap__home" data-pile-sheet data-sheet="blue">
        <span class="heap__logo" aria-hidden="true"><svg viewBox="-5.58 -5.58 27.16 27.16" fill="currentColor"><path v-for="d in BUBBLES" :key="d" :d="d" /></svg></span>
        <h2 class="heap__about"><b>QxChat</b><span>{{ props.channel }}</span></h2>
        <button type="button" class="heap__join m3-interactive" data-channel-entry @click="emit('channel')">{{ t("pile.open") }}</button>
      </section>
    </div>
    <p class="m3-visually-hidden" role="status">{{ said }}</p>
  </div>
</template>

<style>
@layer components {
  .heap {
    --_closed: 66px;
    --_over: 20px;

    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    font-family: var(--font);
    container-type: inline-size;
  }

  .heap__groups {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: calc(8 * var(--u));
    padding: calc(8 * var(--u)) calc(16 * var(--u));
  }

  .heap__groups > * {
    flex: 1 1 10rem;
  }

  .heap__head {
    display: flex;
    gap: calc(8 * var(--u));
    flex: none;
    align-items: center;
    min-block-size: 64px;
    padding-inline: calc(20 * var(--u)) calc(12 * var(--u));
  }

  .heap__title {
    flex: 1 1 auto;
    margin: 0;
    font-size: calc(28 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
  }

  .heap__sheets {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    overflow: hidden auto;
    overscroll-behavior: contain;
  }

  /* Each sheet lies on the one before, which goes on under its corners; its colour runs on below while the places move. */
  .heap__sheet {
    --_run: 0 60vh 0 0 var(--_f);

    position: relative;
    display: flex;
    flex: none;
    flex-direction: column;
    box-sizing: border-box;
    min-block-size: calc(var(--_closed) + var(--_over));
    margin-block-end: calc(-1 * var(--_over));
    padding-block-end: var(--_over);
    border-block-start: 1.5px solid var(--_edge);
    border-start-start-radius: var(--_over);
    border-start-end-radius: var(--_over);
    box-shadow: var(--_run);
  }

  .heap__sheet:first-child {
    border-block-start-color: transparent;
    background-clip: border-box;
  }

  .heap__sheet:last-child {
    min-block-size: var(--_closed);
    margin-block-end: 0;
    padding-block-end: 0;
  }

  .heap__sheet.is-open {
    flex: 1 0 auto;
  }

  .heap__name {
    display: grid;
    margin: 0;
    font: inherit;
  }

  .heap__tap {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    min-block-size: calc(var(--_closed) - 1.5px);
    padding: calc(8 * var(--u)) calc(20 * var(--u));
    border: 0;
    background: none;
    color: inherit;
    font-family: inherit;
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    text-align: start;
    --_icon: calc(24 * var(--t));
  }

  .heap__tap:focus-visible {
    outline: 3px solid var(--sheet-ink);
    outline-offset: -9px;
    border-radius: calc(24 * var(--u));
  }

  .heap__body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: calc(8 * var(--u));
    padding: 0 calc(16 * var(--u)) calc(16 * var(--u));
  }

  .heap__body p {
    margin: 0;
  }

  /* The code gives its own light ground, margin and corners. */
  .heap__card {
    box-sizing: border-box;
    inline-size: clamp(168px, 100dvh - 5 * var(--_closed) - 190px, min(100%, 520px));
    aspect-ratio: 1;
    margin: auto;
  }

  .heap__card .qr-code {
    inline-size: 100%;
    block-size: 100%;
  }

  .heap__none {
    position: relative;
    display: grid;
    flex: 1 1 auto;
    place-items: center;
    min-block-size: 200px;
  }

  .heap__none svg:not(.m3-icon) {
    inline-size: min(75%, 288px);
    block-size: auto;
  }

  .heap__none span {
    position: absolute;
    display: grid;
    justify-items: center;
    gap: calc(12 * var(--u));
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-firm);
    text-align: center;
    --_icon: calc(36 * var(--u));
  }

  .heap__say,
  .heap__problem {
    display: flex;
    align-items: center;
    gap: calc(10 * var(--u));
    padding: calc(4 * var(--u)) calc(4 * var(--u)) calc(8 * var(--u));
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--sheet-line);
  }

  .heap__problem {
    color: var(--sheet-error);
    font-size: calc(15 * var(--t));
  }

  .heap__problem[role="status"] {
    color: inherit;
  }

  .heap__link {
    padding: calc(16 * var(--u)) calc(24 * var(--u));
    border-radius: var(--_over);
    background-color: var(--_strong);
    font-size: calc(17 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: var(--sheet-line);
    overflow-wrap: anywhere;
    user-select: all;
  }

  .heap__button {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: calc(14 * var(--u));
    min-block-size: 56px;
    padding: calc(8 * var(--u)) calc(20 * var(--u));
    border: 0;
    border-radius: calc(28 * var(--u));
    background-color: var(--_strong);
    color: inherit;
    font-family: inherit;
    font-size: calc(16 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--sheet-line-tight);
  }

  .heap__button.is-main {
    background-color: var(--sheet-ink);
    color: var(--_f);
  }

  .heap__button:focus-visible,
  .heap__join:focus-visible {
    outline: 3px solid var(--sheet-ink);
    outline-offset: 3px;
  }

  .heap__field {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    min-block-size: 60px;
    padding-inline: calc(20 * var(--u));
    border-radius: calc(30 * var(--u));
    background-color: var(--_strong);
    --_icon: calc(24 * var(--u));
  }

  .heap__field:focus-within {
    outline: 3px solid var(--sheet-ink);
  }

  .heap__field input {
    flex: 1 1 0;
    min-inline-size: 0;
    min-block-size: 56px;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: inherit;
    font-family: inherit;
    font-size: calc(17 * var(--t));
    font-weight: var(--sheet-plain);
    text-overflow: ellipsis;
  }

  .heap__field input::placeholder {
    color: var(--_quiet);
    opacity: 1;
  }

  .heap__field--code input:not(:placeholder-shown) {
    font-size: calc(30 * var(--t));
    font-weight: var(--row-name);
  }

  .heap__form {
    display: flex;
    flex-direction: column;
    gap: calc(8 * var(--u));
  }

  .heap__code {
    font-size: min(calc(54 * var(--t)), 13cqi);
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    user-select: all;
    white-space: nowrap;
  }

  .heap__left {
    padding-block-end: calc(14 * var(--u));
    color: var(--_quiet);
    font-size: calc(16 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--sheet-plain);
  }

  .heap__view {
    position: relative;
    display: grid;
    flex: 1 1 auto;
    place-items: center;
    min-block-size: 140px;
    overflow: hidden;
    border-radius: calc(28 * var(--u));
    background-color: var(--qr-dark);
    color: var(--qr-light);
  }

  .heap__view video {
    position: absolute;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .heap__view svg {
    position: relative;
    inline-size: 112px;
    block-size: 112px;
  }

  .heap__home {
    flex-flow: row wrap;
    align-items: center;
    column-gap: calc(14 * var(--u));
    padding-inline: calc(20 * var(--u)) calc(14 * var(--u));
  }

  .heap__logo {
    flex: none;
    inline-size: 48px;
    block-size: 48px;
    border-radius: var(--group-corner);
    background-color: var(--brand);
    color: var(--qr-light);
  }

  .heap__logo svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }

  .heap__about {
    display: grid;
    flex: 1 1 0;
    min-inline-size: min-content;
    margin: 0;
    font-size: calc(17 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line);
  }

  .heap__about span {
    color: var(--_quiet);
    font-size: calc(14 * var(--t));
    font-weight: var(--place-label);
  }

  .heap__join {
    flex: none;
    min-block-size: var(--target-min);
    padding-inline: calc(18 * var(--u));
    border: 0;
    border-radius: calc(24 * var(--u));
    background-color: var(--sheet-ink);
    color: var(--_f);
    font-family: inherit;
    font-size: calc(15 * var(--t));
    font-weight: var(--sheet-firm);
  }

  @media (height < 760px) {
    .heap {
      --_closed: 60px;
    }
  }

  @media (height < 680px) {
    .heap {
      --_closed: 56px;
    }
  }

  @media (width >= 600px) {
    .heap__head {
      min-block-size: 76px;
      padding-inline: calc(24 * var(--u)) calc(28 * var(--u));
    }

    .heap__me {
      display: none;
    }

    .heap__sheets {
      margin: 0 calc(8 * var(--u)) calc(8 * var(--u)) 0;
      border-radius: calc(22 * var(--u));
    }

    .heap__body {
      box-sizing: border-box;
      inline-size: min(100%, 592px);
      margin-inline: auto;
    }

    .heap__sheet.is-open .heap__tap {
      box-sizing: border-box;
      inline-size: min(100%, 592px);
      margin-inline: auto;
    }

    .heap__sheet--qr.is-open .heap__tap {
      justify-content: center;
    }
  }

  /* Room for the four closed sheets and an open one of 440: side by side. */
  @container (inline-size >= 69.5rem) {
    .heap__sheets {
      flex-direction: row;
      overflow: auto hidden;
    }

    .heap__sheet,
    .heap__sheet:last-child {
      --_run: 60vw 0 0 0 var(--_f);

      flex: 0 0 auto;
      min-inline-size: calc(168px + var(--_over));
      min-block-size: 0;
      margin-block-end: 0;
      margin-inline-end: calc(-1 * var(--_over));
      padding-block-end: 0;
      padding-inline-end: var(--_over);
      border-block-start: 0;
      border-inline-start: 1.5px solid var(--_edge);
      border-start-end-radius: 0;
      border-end-start-radius: var(--_over);
    }

    .heap__sheet:first-child {
      border-inline-start-color: transparent;
    }

    .heap__sheet:last-child {
      min-inline-size: 168px;
      margin-inline-end: 0;
      padding-inline-end: 0;
    }

    .heap__sheet.is-open {
      flex: 1 1 0;
      justify-content: center;
      min-inline-size: 440px;
    }

    .heap__sheet:not(.is-open) .heap__name {
      flex: 1 1 auto;
    }

    .heap__tap {
      flex-direction: column;
      align-items: flex-start;
      gap: calc(18 * var(--u));
      padding: calc(32 * var(--u)) calc(22 * var(--u));
      font-size: calc(21 * var(--t));
      --_icon: calc(32 * var(--u));
    }

    .heap__sheet.is-open .heap__tap,
    .heap__body {
      box-sizing: border-box;
      inline-size: min(100% - 48px, 480px);
      padding-inline: 0;
    }

    .heap__sheet.is-open .heap__tap {
      min-block-size: 0;
      padding-block: calc(8 * var(--u)) calc(24 * var(--u));
      font-size: calc(34 * var(--t));
    }

    .is-open .heap__tap .m3-icon {
      display: none;
    }

    .heap__body {
      flex: none;
      padding-block-end: 0;
    }

    .heap__sheet--qr.is-open .heap__tap,
    .heap__sheet--qr .heap__body {
      inline-size: min(100% - 48px, 520px);
    }

    .heap__sheet--qr.is-open .heap__tap {
      align-items: center;
      text-align: center;
    }

    .heap__card {
      inline-size: clamp(168px, 100dvh - 260px, min(100%, 520px));
    }

    .heap__view {
      flex: none;
      block-size: 280px;
    }

    .heap__sheet.heap__home {
      flex-flow: column nowrap;
      align-items: flex-start;
      gap: calc(14 * var(--u));
      padding: calc(28 * var(--u)) calc(14 * var(--u)) calc(22 * var(--u)) calc(22 * var(--u));
    }

    .heap__logo {
      inline-size: 64px;
      block-size: 64px;
    }

    .heap__about {
      flex: 1 1 auto;
      align-content: start;
      gap: calc(6 * var(--u));
      font-size: calc(21 * var(--t));
    }

    .heap__about span {
      font-size: calc(15 * var(--t));
    }

    .heap__join {
      align-self: stretch;
      margin-inline-start: calc(-8 * var(--u));
    }
  }
}
</style>
