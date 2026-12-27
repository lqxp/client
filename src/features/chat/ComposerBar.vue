<script setup lang="ts">
/**
 * Message composer, on the page's own colour: a 52 px hollow holding the tray
 * button, the text (it grows) and the emoji button, then Send, a round of
 * full ink. With voice notes on, Send shows a microphone while the field is
 * empty. A byte budget shows once the text
 * gets close; the emoji picker is a popover from medium windows and a panel
 * under the field on phones. Enter sends (Shift+Enter for a new line),
 * Escape leaves a reply, an edit, the tray or the picker. Files come from
 * the tray or a paste; the conversation pane takes dropped ones.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, check, close, edit as editSymbol, mic, mood, notificationsOff, reply, send as sendSymbol } from "@/ui/icons/symbols";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import EmojiSlot from "@/features/chat/EmojiSlot.vue";
import ComposerTray from "@/features/chat/ComposerTray.vue";
import ShortcodeSuggest from "@/features/emoji/ShortcodeSuggest.vue";
import { insertShortcode, shortcodeAt } from "@/features/emoji/shortcode";
import { settleTime } from "@/design/spring";
import { tokenSource } from "@/design/tokens";
import { reducedMotion, springSize } from "@/ui/motion/spring";
import { usePopoverFocus } from "@/ui/focusTrap";
import type { ComposerContext, TrayItem } from "@/features/chat/types";
import type { ConversationId } from "@/qxp2/protocol";
import { shownChat } from "@/qxp2/store/shown";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    maxBytes: number;
    /** Why sending is not possible now ("" when it is). */
    disabledReason?: string;
    busy?: boolean;
    attachments?: boolean;
    /** Takes the files picked or pasted. The picker answers the function given when it was opened: the files go where they were picked, with the chat then on screen. */
    takeFiles?: ((files: File[], shown: ConversationId | null) => void) | null;
    label: string;
    /** "Message Ana". */
    placeholder?: string;
    context?: ComposerContext | null;
    /** The tray's buttons; `photo`, `camera` and `file` open the file picker here, the rest come back as `tray`. */
    tray?: readonly TrayItem[];
    /** Voice notes can be sent: the empty field's button records. */
    voice?: boolean;
    /** The text can also leave without a sound: an entry of the tray while there is one. */
    silent?: boolean;
    /** A voice note under way: `held` follows the finger, `locked` sends on the button, `message` shows the recorder's notice. The `recorder` slot replaces the field. */
    recordState?: "off" | "held" | "locked" | "message";
    /**
     * A suggestion list open under the field (mentions): it sees each key
     * first and returns true for the ones it used; the field points at its
     * active option (combobox pattern).
     */
    suggest?: { onKey: (event: KeyboardEvent) => boolean; listId: string; activeId: string | undefined } | null;
  }>(),
  { disabledReason: "", busy: false, attachments: false, takeFiles: null, placeholder: "", context: null, tray: () => [], voice: false, silent: false, recordState: "off", suggest: null }
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
  send: [text: string];
  /** Send without a notification sound on the receiver. */
  sendSilently: [text: string];
  cancelContext: [];
  tray: [id: string];
  /** The record button without a hold (keyboard, screen reader, or a press while locked). */
  record: [];
  /** Hold to record: where the press started and moved (client px), and its end. */
  recordPress: [x: number, y: number];
  recordMove: [x: number, y: number];
  recordRelease: [];
  /** The caret moved (typing, a click, the arrows): where the text before it ends. */
  caret: [at: number];
}>();

const { t } = useI18n();
const field = ref<HTMLTextAreaElement | null>(null);
const files = ref<HTMLInputElement | null>(null);
let pickingFor = props.takeFiles;
let pickingIn = shownChat();
const form = ref<HTMLFormElement | null>(null);
const pickerOpen = ref(false);
/** `:shortcode` suggestions, when no other list (mentions) is open. */
const caretAt = ref(0);
const shortcodeDismissed = ref<number | null>(null);
const shortcodeList = ref<InstanceType<typeof ShortcodeSuggest> | null>(null);
const shortcode = computed(() => {
  const at = props.suggest ? null : shortcodeAt(props.modelValue, caretAt.value);
  return at && at.start !== shortcodeDismissed.value ? at : null;
});
const combo = computed(() => props.suggest ?? (shortcode.value && shortcodeList.value?.options.length ? shortcodeList.value : null));
const trayOpen = defineModel<boolean>("trayOpen", { default: false });
/** The counter shows from this share of the budget on; before, only screen readers get it. */
const BUDGET_SHOWN = 0.8;

const bytes = computed(() => new TextEncoder().encode(props.modelValue).length);
const over = computed(() => bytes.value > props.maxBytes);
const canSend = computed(() => !props.disabledReason && !props.busy && props.modelValue.trim() !== "" && !over.value);
const trayItems = computed<readonly TrayItem[]>(() =>
  props.silent && canSend.value && !props.context ? [...props.tray, { id: "silent", label: t("qxp2.composer.sendSilently"), icon: notificationsOff, group: "interactive" }] : props.tray
);
const budgetShown = computed(() => bytes.value >= props.maxBytes * BUDGET_SHOWN);
const recording = computed(() => props.recordState !== "off" || (props.voice && !props.context && props.modelValue.trim() === ""));
/** The record state when the pointer went down: the click that ends that press acts only on a locked note. */
let pressedIn: "off" | "held" | "locked" | "message" | null = null;

// The field grows or shrinks with its text (a new line, a send): on a spring, from the height it had.
let heightBefore = 0;
watch(() => props.modelValue, () => (heightBefore = field.value?.getBoundingClientRect().height ?? 0), { flush: "pre" });
watch(
  () => props.modelValue,
  () => {
    if (field.value) springSize(field.value, heightBefore);
  },
  { flush: "post" }
);

/** A copy of the text just sent, lifting off the field while it clears (motion.css .motion-leave-up). */
const leaving = ref<{ key: number; text: string; box: Record<string, string> } | null>(null);
let leavingTimer = 0;
function liftOff(text: string): void {
  const el = field.value;
  if (!el || reducedMotion() || document.documentElement.dataset["motion"] === "off") return;
  const spring = tokenSource.motion.springs.standard["default-spatial"];
  leaving.value = {
    key: (leaving.value?.key ?? 0) + 1,
    text,
    box: { insetInlineStart: `${el.offsetLeft}px`, insetBlockStart: `${el.offsetTop}px`, inlineSize: `${el.offsetWidth}px` },
  };
  window.clearTimeout(leavingTimer);
  leavingTimer = window.setTimeout(() => (leaving.value = null), Math.round(settleTime(spring, tokenSource.identity.settleTolerance) * 1000));
}
onBeforeUnmount(() => window.clearTimeout(leavingTimer));

function onTray(id: string): void {
  if (id === "silent") return sendSilently();
  const input = files.value;
  if (!input || !["photo", "camera", "file"].includes(id)) {
    emit("tray", id);
    return;
  }
  input.accept = id === "file" ? "" : "image/*,video/*";
  if (id === "camera") input.setAttribute("capture", "environment");
  else input.removeAttribute("capture");
  pickingFor = props.takeFiles;
  pickingIn = shownChat();
  input.click();
}

function onSendButton(event: MouseEvent): void {
  if (!recording.value) return send();
  // A pointer press records through recordPress/recordRelease; its click only sends a note locked before it.
  const keyboard = event.detail === 0;
  if (keyboard || pressedIn === "locked") emit("record");
  pressedIn = null;
}

function onRecordDown(event: PointerEvent): void {
  pressedIn = props.recordState;
  if (!recording.value || props.recordState !== "off" || event.button !== 0) return;
  if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId);
  emit("recordPress", event.clientX, event.clientY);
}

function onRecordMove(event: PointerEvent): void {
  if (props.recordState === "held") emit("recordMove", event.clientX, event.clientY);
}

function onRecordUp(): void {
  if (props.recordState === "held") emit("recordRelease");
}

// Opened from the keyboard, the picker and the tray take the focus and give it back to their button.
const pickerFocus = usePopoverFocus(pickerOpen, () => form.value?.querySelector<HTMLElement>(".composer__picker"));
usePopoverFocus(trayOpen, () => form.value?.querySelector<HTMLElement>(".tray--popover"));

function closePicker(refocus: boolean): void {
  pickerOpen.value = false;
  if (refocus && !pickerFocus.restore()) field.value?.focus();
}

function onOutside(event: PointerEvent): void {
  if (event.target instanceof Node && form.value && !form.value.contains(event.target)) closePicker(false);
}

watch(pickerOpen, (open) => {
  if (open) document.addEventListener("pointerdown", onOutside);
  else document.removeEventListener("pointerdown", onOutside);
});
onBeforeUnmount(() => document.removeEventListener("pointerdown", onOutside));

function onInput(event: Event): void {
  if (!(event.target instanceof HTMLTextAreaElement)) return;
  emit("update:modelValue", event.target.value);
  caretAt.value = event.target.selectionStart;
  emit("caret", event.target.selectionStart);
}

function onCaret(event: Event): void {
  if (!(event.target instanceof HTMLTextAreaElement)) return;
  caretAt.value = event.target.selectionStart;
  emit("caret", event.target.selectionStart);
}

/**
 * Replaces the text and puts the caret at `at` at once, in the field itself:
 * a key typed right after a picked suggestion lands after it, never in an
 * older copy of the text.
 */
function replaceText(text: string, at: number): void {
  const el = field.value;
  if (el) {
    el.value = text;
    el.focus();
    el.setSelectionRange(at, at);
  }
  emit("update:modelValue", text);
  caretAt.value = at;
  emit("caret", at);
}
defineExpose({ replaceText });

function send(): void {
  if (!canSend.value) return;
  const text = props.modelValue.trim();
  emit("send", text);
  // Only once the field did clear (a send the page refused keeps its text).
  void nextTick(() => {
    if (props.modelValue === "") liftOff(text);
  });
  // The button turns back into the microphone (a new element): typing goes on in the field.
  if (props.voice && document.activeElement?.closest(".composer__send")) field.value?.focus();
}

// Same send, marked so receivers don't sound. The caller clears the field.
function sendSilently(): void {
  if (!canSend.value) return;
  const text = props.modelValue.trim();
  emit("sendSilently", text);
  // Only once the field did clear (a send the page refused keeps its text).
  void nextTick(() => {
    if (props.modelValue === "") liftOff(text);
  });
  // The button turns back into the microphone (a new element): typing goes on in the field.
  if (props.voice && document.activeElement?.closest(".composer__send")) field.value?.focus();
}

function onFormKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && pickerOpen.value) {
    event.preventDefault();
    event.stopPropagation();
    closePicker(true);
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (props.suggest?.onKey(event) || (shortcode.value && shortcodeList.value?.onKey(event))) return;
  if (event.key === "Escape" && pickerOpen.value) return;
  if (event.key === "Escape" && props.context) {
    event.preventDefault();
    emit("cancelContext");
    return;
  }
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    send();
  }
}

function pickShortcode(emoji: string): void {
  const at = shortcode.value;
  if (!at) return;
  const next = insertShortcode(props.modelValue, at, emoji);
  replaceText(next.text, next.caret);
}

function insertEmoji(emoji: string): void {
  const el = field.value;
  const start = el?.selectionStart ?? props.modelValue.length;
  const end = el?.selectionEnd ?? start;
  emit("update:modelValue", `${props.modelValue.slice(0, start)}${emoji}${props.modelValue.slice(end)}`);
}

function onPaste(event: ClipboardEvent): void {
  const files = [...(event.clipboardData?.files ?? [])];
  if (!props.attachments || !files.length) return;
  event.preventDefault();
  props.takeFiles?.(files, shownChat());
}

function onFiles(event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.files) return;
  pickingFor?.([...input.files], pickingIn);
  input.value = "";
}
</script>

<template>
  <form ref="form" class="composer" :aria-label="label" @submit.prevent="send" @keydown="onFormKeydown">
    <p v-if="disabledReason" class="composer__blocked" role="status">{{ disabledReason }}</p>
    <MotionTransition kind="rise">
      <div v-if="context && !disabledReason" class="composer__context" :data-composer-context="context.kind">
        <MaterialSymbol class="m3-icon" :icon="context.kind === 'reply' ? reply : editSymbol" />
        <span class="composer__context-text">
          <strong>{{ context.kind === "reply" ? t("shell.composer.replyingTo", { name: context.author }) : t("shell.composer.editing") }}</strong>
          <span>{{ context.text }}</span>
        </span>
        <IconButton :icon="close" :label="context.kind === 'reply' ? t('shell.composer.cancelReply') : t('shell.composer.cancelEdit')" @click="emit('cancelContext')" />
      </div>
    </MotionTransition>
    <slot name="suggest" />
    <ShortcodeSuggest v-if="shortcode" ref="shortcodeList" :query="shortcode.query" @pick="pickShortcode" @dismiss="shortcodeDismissed = shortcode?.start ?? null" />
    <div class="composer__row">
      <slot v-if="recordState !== 'off'" name="recorder" />
      <div v-else class="composer__field" :class="{ 'is-invalid': over, 'is-plain': !props.tray.length }">
        <IconButton
          v-if="props.tray.length"
          class="composer__tray"
          :icon="add"
          :label="t('composer.tray.open')"
          :aria-expanded="trayOpen"
          :disabled="Boolean(disabledReason)"
          data-tray-open
          @click="trayOpen = !trayOpen"
        />
        <textarea
          ref="field"
          class="composer__input"
          name="message"
          rows="1"
          :value="modelValue"
          :placeholder="placeholder || t('qxp2.composer.placeholder')"
          :aria-label="placeholder || t('qxp2.composer.placeholder')"
          :disabled="Boolean(disabledReason)"
          :aria-invalid="over"
          aria-describedby="composer-budget"
          :role="combo ? 'combobox' : undefined"
          :aria-expanded="combo ? true : undefined"
          :aria-controls="combo?.listId"
          :aria-activedescendant="combo?.activeId"
          :aria-autocomplete="combo ? 'list' : undefined"
          @input="onInput"
          @click="onCaret"
          @keyup="onCaret"
          @keydown="onKeydown"
          @paste="onPaste"
        ></textarea>
        <span v-if="leaving" :key="leaving.key" class="composer__input composer__leaving motion-leave-up" :style="leaving.box" aria-hidden="true">{{ leaving.text }}</span>
        <IconButton
          :icon="mood"
          :label="t('composer.emoji')"
          :aria-expanded="pickerOpen"
          aria-haspopup="dialog"
          :disabled="Boolean(disabledReason)"
          @click="pickerOpen = !pickerOpen"
        />
        <input v-if="attachments" ref="files" type="file" multiple class="m3-visually-hidden" tabindex="-1" aria-hidden="true" name="attachment" data-attach-input @change="onFiles" />
      </div>
      <!-- The microphone and send cross in place (motion-pop) when the field fills or empties. -->
      <span class="composer__send-slot">
        <MotionTransition kind="pop">
          <IconButton
            :key="recording ? 'record' : 'send'"
            class="composer__send"
            variant="filled"
            size="m"
            :class="{ 'composer__send--record': recording && recordState !== 'locked' }"
            :icon="recordState === 'locked' ? sendSymbol : recording ? mic : context?.kind === 'edit' ? check : sendSymbol"
            :label="recordState === 'locked' ? t('voice.send') : recording ? t('composer.record') : context?.kind === 'edit' ? t('shell.composer.saveEdit') : t('qxp2.composer.send')"
            :disabled="recording ? Boolean(disabledReason) || recordState === 'message' : !canSend"
            :data-record="recording ? recordState : undefined"
            @click="onSendButton"
            @pointerdown="onRecordDown"
            @pointermove="onRecordMove"
            @pointerup="onRecordUp"
            @pointercancel="onRecordUp"
          />
        </MotionTransition>
      </span>
    </div>
    <ComposerTray v-model:open="trayOpen" :items="trayItems" @pick="onTray" />
    <small id="composer-budget" class="composer__budget" :class="{ 'm3-visually-hidden': !budgetShown, 'is-over': over }">{{ bytes }} / {{ maxBytes }}</small>
    <MotionTransition kind="pop">
      <div v-if="pickerOpen" class="composer__picker">
        <EmojiSlot picker="composer" @pick="insertEmoji" />
      </div>
    </MotionTransition>
  </form>
</template>

<style>
@layer components {
  .composer {
    position: relative;
    display: flex;
    flex: none;
    flex-direction: column;
    gap: calc(8 * var(--u));
    padding: calc(12 * var(--u));
    font-family: var(--font);
  }

  .composer .m3-icon-button {
    color: inherit;
    --_fg: var(--_ink, var(--c-on-surface));
  }

  .composer .m3-interactive:focus-visible,
  :where(.composer) .m3-interactive:focus-visible .m3-ring {
    outline-color: currentColor;
  }

  .composer__blocked {
    margin: 0;
    padding-inline: calc(16 * var(--u));
    font-weight: var(--w-500);
    line-height: var(--sheet-line);
  }

  .composer__context {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    padding-inline-start: calc(16 * var(--u));
    --_icon: 24px;
  }

  .composer__context-text {
    display: grid;
    flex: 1 1 auto;
    min-inline-size: 0;
    font-size: calc(14 * var(--t));
    line-height: var(--sheet-line);
  }

  .composer__context-text > strong {
    font-size: calc(13 * var(--t));
    font-weight: var(--w-680);
  }

  .composer__context-text > span {
    overflow: hidden;
    color: var(--_quiet, var(--c-on-surface-variant));
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .composer__row {
    display: flex;
    align-items: flex-end;
    gap: calc(8 * var(--u));
  }

  .composer__field {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    align-items: flex-end;
    min-inline-size: 0;
    min-block-size: 52px;
    padding: calc(2 * var(--u)) calc(4 * var(--u));
    box-sizing: border-box;
    border-radius: calc(26 * var(--u));
    background-color: var(--_strong, var(--c-surface-container-high));
    --_icon: 24px;
  }

  :where(:root[data-keys]) .composer__field:focus-within {
    outline: var(--focus-width) solid currentColor;
    outline-offset: calc(-1 * var(--focus-width));
  }

  .composer__field.is-plain {
    padding-inline-start: calc(18 * var(--u));
  }

  .composer__field.is-invalid {
    outline: var(--text-field-indicator-focus) solid currentColor;
  }

  .composer__input {
    flex: 1 1 auto;
    align-self: center;
    min-inline-size: 0;
    max-block-size: var(--chat-composer-max);
    margin: 0;
    padding: calc(10 * var(--u)) calc(2 * var(--u));
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: calc(16 * var(--t));
    font-weight: var(--w-470);
    line-height: var(--sheet-line);
    resize: none;
    field-sizing: content;
  }

  .composer__send-slot {
    display: grid;
  }

  .composer__send-slot > * {
    grid-area: 1 / 1;
  }

  /* Full ink, the page's colour in it: the one main button here. */
  .composer .composer__send {
    --_h: 52px;
    --_pad: 14px;
    --_r: 26px;
    --_r-pressed: 20px;
    --_bg: var(--_ink, var(--c-on-surface));
    --_fg: var(--_f, var(--c-surface));
  }

  /* On a page that asks to check the key, the button that does it comes first. */
  [data-sheet="alarm"] .composer .composer__send {
    --_bg: var(--_strong);
    --_fg: var(--_ink);
  }

  :where(.composer) .composer__send:disabled .m3-icon-button__container {
    background-color: var(--_strong, var(--c-surface-container-high));
    color: var(--_quiet, var(--c-on-surface-variant));
  }

  .composer .composer__send[data-record="held"] {
    scale: 1.385;
  }

  /* A held finger must not scroll the page, select text or open the long-press menu. */
  .composer__send--record {
    touch-action: none;
    user-select: none;
    -webkit-touch-callout: none;
  }

  .composer__leaving {
    position: absolute;
    box-sizing: border-box;
    white-space: pre-wrap;
    pointer-events: none;
  }

  .composer__input:focus {
    outline: none;
  }

  .composer__input::placeholder {
    color: var(--_quiet, var(--c-on-surface-variant));
    opacity: 1;
  }

  .composer__budget {
    align-self: flex-end;
    padding-inline-end: var(--s-16);
    color: var(--_quiet, var(--c-on-surface-variant));
    font-size: var(--t-label-small-size);
    font-variant-numeric: tabular-nums;
    line-height: var(--t-label-small-line-height);
  }

  .composer__budget.is-over {
    color: inherit;
    font-weight: var(--sheet-bold);
  }

  .composer__field [aria-expanded="true"] .m3-icon-button__container {
    background-color: var(--_f, var(--c-surface));
  }

  /* The page's own surface goes on under the field, to the window's edges. */
  .composer__picker {
    margin: calc(-4 * var(--u)) calc(-12 * var(--u)) calc(-12 * var(--u));
  }

  /* A wide window: it rises from the foot along the right edge, with a hollow at each end. */
  @media (width >= 840px) {
    .composer__picker {
      position: absolute;
      inset-block-end: calc(100% - 1px);
      inset-inline-end: calc(12 * var(--u));
      z-index: 1;
      inline-size: min(496px, 100% - 24px);
      margin: 0;
      transform-origin: bottom right;
    }

    .composer__picker > .emoji-picker {
      border-start-start-radius: 20px;
    }

    .composer__picker::before,
    .composer__picker::after {
      position: absolute;
      inline-size: 12px;
      block-size: 12px;
      background: radial-gradient(circle at 0 0, transparent 12px, var(--_f) 12.5px);
      content: "";
    }

    .composer__picker::before {
      inset-block-end: 100%;
      inset-inline-end: 0;
    }

    .composer__picker::after {
      inset-block-end: 0;
      inset-inline-end: 100%;
    }
  }
}
</style>
