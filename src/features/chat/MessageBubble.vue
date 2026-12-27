<script setup lang="ts">
/**
 * One message. Pure presentation: everything it shows comes from a
 * `MessageView`, every action is an event. The run it belongs to is the
 * surface (MessageList.vue): the first message carries the author's picture
 * and name in a group, the last one the time. An earlier one shows its own
 * footer only when it has more to say than the time. Hovering or focusing it shows React,
 * Reply and More; More, a right-click or a long press ask the list for the
 * message's whole action menu (`menu`). Peer text is untrusted: plain
 * text is rendered as text; markdown only through the escaping renderer
 * (`v-safe-html`), never `v-html`.
 */
import { computed, ref, useTemplateRef, watch } from "vue";
import { dateFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeMark from "@/ui/BadgeMark.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { addCircle, addReaction, check, checkBox, checkBoxOutlineBlank, checkCircle, circle, doneAll, deleteSymbol, error, forward, keep, moreVert, reply, schedule, star } from "@/ui/icons/symbols";
import type { SymbolPaths } from "@/ui/icons/symbols";
import { QUICK_REACTIONS } from "@/features/chat/messageActions";
import { receiptOf } from "@/features/chat/receipts";
import { ageText, canSendAgain, notSentFor } from "@/features/receipts/notSent";
import { useNow } from "@/features/receipts/clock";
import type { RunPosition } from "@/features/chat/runs";
import { plainTextHtml } from "@/ui/safeHtml";
import MarkdownView from "@/features/markdown/MarkdownView";
import EmojiSlot from "@/features/chat/EmojiSlot.vue";
import ReactionPicker from "@/features/chat/ReactionPicker.vue";
import { emojiOnly } from "@/emoji/text";
import AttachmentBody from "@/features/chat/AttachmentBody.vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import Button from "@/ui/m3/Button.vue";
import "@/ui/m3/m3.css";
// Its shared settings-block classes (the poll's hints), loaded wherever a bubble is.
import "@/features/settings/SettingsPane.vue";
import { NO_MESSAGE_ACTIONS, type MessageCapabilities, type MessageView, type Tick } from "@/features/chat/types";

const props = withDefaults(
  defineProps<{
    message: MessageView;
    /** Place in the run of one author: the name shows on the first, the avatar on the last. */
    run?: RunPosition;
    showAuthor?: boolean;
    /** Arrived while the conversation was open: it moves in. */
    fresh?: boolean;
    actions?: MessageCapabilities;
    /** Mentions that resolve to a member (markdown only). */
    isKnownMention?: (name: string) => boolean;
  }>(),
  { run: "single", showAuthor: true, fresh: false, actions: () => NO_MESSAGE_ACTIONS, isKnownMention: () => false }
);

const emit = defineEmits<{
  react: [emoji: string];
  reply: [];
  /** The action menu, anchored on `at`. */
  menu: [at: HTMLElement];
  seenBy: [];
  history: [];
  sendAgain: [];
  openAuthor: [];
  openReply: [messageId: string];
  openThread: [];
  /** Our whole new choice: the core counts a member's last vote. */
  vote: [options: number[]];
  closePoll: [];
  download: [part: "full" | "thumbnail"];
  cancelTransfer: [];
  save: [];
}>();

const { t, locale } = useI18n();

/** The quick reactions, from the toolbar or the menu's React. */
const reacting = defineModel<boolean>("reacting", { default: false });
const pickerOpen = ref(false);
const bubble = useTemplateRef<HTMLElement>("bubble");
// On a phone the quick reactions are the top of the picker.
watch(reacting, (on) => {
  if (on && matchMedia("(width < 600px)").matches) pickerOpen.value = true;
});
/** Faces shown on an answer (one letter each); more are counted. */
const SHOWN_VOTERS = 3;

const body = computed(() => props.message.body);

const time = computed(() => {
  try {
    return dateFormat(locale.value, { hour: "numeric", minute: "2-digit" }).format(new Date(props.message.sentAtMs));
  } catch {
    return "";
  }
});

const receipt = computed(() => (props.message.notSent && props.message.notSent !== "edit" ? null : receiptOf(props.message)));
const TICK_ICONS: Readonly<Record<Tick, SymbolPaths>> = { sending: schedule, sent: check, delivered: doneAll, read: doneAll };
/** Past 60 s still sending, "Not sent yet" and its age; nothing is ever shown as lost. */
const now = useNow();
const waiting = computed(() => {
  const age = notSentFor(props.message, now.value);
  return age === null ? null : ageText(age, locale.value);
});
/** "Sent" says whether the signed feed has it yet: accepted by the server, or in the signed feed. */
const tickLabel = computed(() => {
  const tick = receipt.value?.tick;
  if (!tick) return "";
  const status = props.message.status;
  const proof = status === "included" && tick !== "sending" ? "qxp2.status.included" : tick === "sent" && status === "sent" ? "qxp2.status.acked" : null;
  return proof ? `${t(`message.tick.${tick}`)}, ${t(proof)}` : t(`message.tick.${tick}`);
});
const firstOfRun = computed(() => props.run === "single" || props.run === "start");
const lastOfRun = computed(() => props.run === "single" || props.run === "end");
/** The footer of an earlier message of the run says nothing the last one does not: read aloud, not drawn. */
const footless = computed(() => {
  const m = props.message;
  return !lastOfRun.value && m.body.kind !== "poll" && !m.edited && !m.threadReplies && !m.pinned && !m.saved && !m.notSent && waiting.value === null && receipt.value?.tick !== "sending";
});

/** The text of a Markdown message (rendered as nodes by MarkdownView, never as HTML). */
const markdownText = computed(() => (body.value.kind === "text" && body.value.format === "markdown" ? body.value.text : null));

// One to three emoji alone are shown large and animated; emoji inside text stay static.
const alone = computed(() => (body.value.kind === "text" ? emojiOnly(body.value.text) : null));

// Computed so a re-render keeps the same value.
const plainText = computed(() => (body.value.kind === "text" ? plainTextHtml(body.value.text) : null));

/** A tap votes at once (as in the app). The core takes no empty vote: our last answer stays. */
function vote(index: number): void {
  if (body.value.kind !== "poll") return;
  const { options, multi } = body.value.poll;
  const mine = options.flatMap((o, i) => (o.mine ? [i] : []));
  const next = multi ? (mine.includes(index) ? mine.filter((i) => i !== index) : [...mine, index].sort((a, b) => a - b)) : [index];
  if (next.length && next.join() !== mine.join()) emit("vote", next);
}

/** Results show once we voted, to the author, and on a closed poll. */
const pollResults = computed(() => body.value.kind === "poll" && (body.value.poll.voted || body.value.poll.canClose || body.value.poll.closed));

/** A circle or a box to tick; on a closed poll only our answer keeps its tick. */
function pollMark(mine: boolean): SymbolPaths {
  if (body.value.kind !== "poll") return check;
  const { multi } = body.value.poll;
  if (multi) return mine ? checkBox : checkBoxOutlineBlank;
  return mine ? checkCircle : circle;
}

function pollShare(votes: number, total: number): number {
  return total > 0 ? votes / total : 0;
}

/** Once a poll is closed, only what won keeps the full colour. */
const pollWon = (votes: number): boolean => body.value.kind !== "poll" || !body.value.poll.closed || votes === Math.max(...body.value.poll.options.map((o) => o.votes));

/** How an answer's colour meets its neighbour's: longer rounds its corner, shorter is hollowed, equal runs on. */
function pollEdge(index: number, by: -1 | 1): string {
  if (body.value.kind !== "poll") return "";
  const { options, totalVotes } = body.value.poll;
  const of = (i: number): number => (pollResults.value ? pollShare(options[i]?.votes ?? 0, totalVotes) : 0);
  const beside = options[index + by];
  const step = beside ? of(index) - of(index + by) : 1;
  return step > 0 ? "round" : step < 0 ? "hollow" : "flat";
}

function pick(emoji: string): void {
  pickerOpen.value = false;
  reacting.value = false;
  emit("react", emoji);
}

function openMenu(event: Event): void {
  if (event.currentTarget instanceof HTMLElement) emit("menu", event.currentTarget);
}

// A long press is the phone's right-click.
const LONG_PRESS_MS = 500;
let pressTimer: ReturnType<typeof setTimeout> | undefined;

function onPointerDown(event: PointerEvent): void {
  const at = event.currentTarget;
  if (event.pointerType !== "touch" || !(at instanceof HTMLElement)) return;
  pressTimer = setTimeout(() => emit("menu", at), LONG_PRESS_MS);
}

function cancelPress(): void {
  clearTimeout(pressTimer);
}
</script>

<template>
  <article
    class="msg"
    :class="[`msg--${run}`, { 'is-own': message.own, 'is-deleted': body.kind === 'deleted', 'motion-arrive': fresh }]"
    :aria-label="t('shell.message.from', { name: message.author.displayName || t('qxp2.unnamed'), time })"
    :data-status="message.status"
    :data-message-id="message.id"
    tabindex="-1"
    @contextmenu.prevent="openMenu"
    @pointerdown="onPointerDown"
    @pointerup="cancelPress"
    @pointercancel="cancelPress"
    @pointermove="cancelPress"
  >
    <div ref="bubble" class="bubble" :class="{ 'bubble--deleted': body.kind === 'deleted', 'bubble--poll': body.kind === 'poll' }">
      <div v-if="body.kind !== 'deleted'" class="bubble-actions motion-state" :class="{ 'is-open': reacting || pickerOpen }">
        <div v-if="reacting" class="pick" role="group" :aria-label="t('message.react')">
          <button v-for="emoji in QUICK_REACTIONS" :key="emoji" type="button" class="pick__button m3-interactive m3-ring-in motion-state motion-standard" :aria-label="t('shell.message.reactWith', { emoji })" @click="pick(emoji)">
            <EmojiSlot :emoji="emoji" class="motion-state motion-standard" />
          </button>
          <button type="button" class="pick__button m3-interactive m3-ring-in motion-state motion-standard" :aria-label="t('message.moreReactions')" :aria-expanded="pickerOpen" @click="pickerOpen = !pickerOpen">
            <MaterialSymbol class="m3-icon" :icon="addCircle" />
          </button>
        </div>
        <div v-else class="pick" role="group" :aria-label="t('message.actions')">
          <button v-if="props.actions.react" type="button" class="pick__button m3-interactive m3-ring-in motion-state motion-standard" :aria-label="t('message.react')" @click="reacting = true">
            <MaterialSymbol class="m3-icon" :icon="addReaction" />
          </button>
          <button v-if="props.actions.reply" type="button" class="pick__button m3-interactive m3-ring-in motion-state motion-standard" :aria-label="t('message.reply')" @click="emit('reply')">
            <MaterialSymbol class="m3-icon" :icon="reply" />
          </button>
          <button type="button" class="pick__button m3-interactive m3-ring-in motion-state motion-standard" :aria-label="t('message.more')" aria-haspopup="menu" @click="openMenu">
            <MaterialSymbol class="m3-icon" :icon="moreVert" />
          </button>
        </div>
        <ReactionPicker v-if="pickerOpen" :beside="bubble" :own="message.own" @pick="pick" @close="(pickerOpen = false), (reacting = false)" />
      </div>

      <div v-if="showAuthor && firstOfRun && !message.own" class="bubble__author">
        <button type="button" class="bubble__author-name m3-interactive m3-ring" @click="emit('openAuthor')">
          <Avatar class="bubble__face" :name="message.author.displayName || '?'" :src="message.author.avatarSrc" :accent="message.author.accent" size="sm" />{{ message.author.displayName || t("qxp2.unnamed") }}
        </button>
        <BadgeMark v-for="badge in message.author.badges?.slice(0, 2) ?? []" :key="badge" :badge="badge" small />
      </div>

      <p v-if="message.forwarded" class="bubble__forwarded" data-forwarded><MaterialSymbol small class="m3-icon" :icon="forward" />{{ t("forward.mark") }}</p>

      <p v-if="message.replyTo?.state === 'unavailable'" class="reply-card is-missing" data-quote="unavailable">
        <span class="reply-card__text m3-ellipsis">{{ t("shell.message.replyMissing") }}</span>
      </p>
      <button v-else-if="message.replyTo" type="button" class="reply-card" :data-quote="message.replyTo.state" @click="emit('openReply', message.replyTo.messageId)">
        <span class="m3-visually-hidden">{{ t("shell.message.jumpToOriginal", { name: message.replyTo.author }) }}</span>
        <span class="reply-card__author">{{ message.replyTo.author }}</span>
        <span class="reply-card__text m3-ellipsis">{{ message.replyTo.state === "text" ? `${message.replyTo.text}${message.replyTo.truncated ? "…" : ""}` : t("shell.message.unsupported") }}</span>
      </button>

      <div class="bubble__line" :class="{ 'is-stacked': body.kind === 'poll' || body.kind === 'attachment' || message.reactions.length }">
      <div v-if="body.kind === 'deleted'" class="bubble__body">
        <p class="bubble__text bubble__text--deleted"><MaterialSymbol small class="m3-icon" :icon="deleteSymbol" />{{ t("shell.message.deleted") }}</p>
      </div>

      <div v-else-if="body.kind === 'unsupported'" class="bubble__body" data-unsupported>
        <p class="bubble__text bubble__text--deleted">{{ t("shell.message.unsupported") }}</p>
        <details class="bubble__more">
          <summary>{{ t("shell.message.unsupportedLearnMore") }}</summary>
          <p class="bubble__text">{{ t("shell.message.unsupportedHelp") }}</p>
        </details>
      </div>

      <div v-else-if="body.kind === 'text'" class="bubble__body">
        <p v-if="alone" class="bubble__text bubble__alone" data-emoji-only><EmojiSlot v-for="(emoji, index) in alone" :key="index" :emoji="emoji" /></p>
        <MarkdownView v-else-if="markdownText !== null" class="bubble__text" :text="markdownText" :is-known-mention="isKnownMention" />
        <p v-else-if="plainText" v-safe-html="plainText" class="bubble__text bubble__text--plain"></p>
      </div>

      <!-- The bubble is the poll's card: on surface colours on either side, the time in its footer. -->
      <div v-else-if="body.kind === 'poll'" class="bubble__body poll" role="group" :aria-label="body.poll.question" data-poll :data-poll-closed="body.poll.closed ? '' : undefined">
        <div class="poll__question">{{ body.poll.question }}</div>
        <!-- The marks show it: a circle, or squares for several. -->
        <p class="m3-visually-hidden">{{ t(body.poll.multi ? "groups.poll.several" : "groups.poll.one") }}</p>
        <button
          v-for="(option, index) in body.poll.options"
          :key="index"
          type="button"
          class="poll__option m3-interactive m3-ring"
          :class="{ 'is-mine': option.mine }"
          :role="body.poll.multi ? 'checkbox' : undefined"
          :aria-checked="body.poll.multi ? option.mine : undefined"
          :aria-pressed="body.poll.multi ? undefined : option.mine"
          :disabled="body.poll.closed"
          :data-lost="pollWon(option.votes) ? undefined : ''"
          :data-share="pollResults ? pollShare(option.votes, body.poll.totalVotes) : undefined"
          :data-votes="option.votes"
          :data-top="pollEdge(index, -1)"
          :data-bottom="pollEdge(index, 1)"
          data-poll-option
          @click="vote(index)"
        >
          <span class="poll__fill motion-fill" :data-poll-fill="pollResults ? '' : undefined" :style="{ '--_share': pollResults ? pollShare(option.votes, body.poll.totalVotes) : 0 }"></span>
          <MaterialSymbol v-if="!body.poll.closed || option.mine" class="m3-icon" :icon="pollMark(option.mine)" :filled="option.mine" />
          <span class="poll__label">{{ option.label }}</span>
          <template v-if="pollResults">
            <span v-if="option.voters.length" class="poll__voters" data-poll-voters>
              <Avatar v-for="voter in option.voters.slice(0, SHOWN_VOTERS)" :key="voter.id" :name="Array.from(voter.displayName || '?')[0] ?? '?'" :src="voter.avatarSrc" :accent="voter.accent" size="sm" />
              <span v-if="option.voters.length > SHOWN_VOTERS">+{{ option.voters.length - SHOWN_VOTERS }}</span>
              <span class="m3-visually-hidden">{{ option.voters.map((v) => v.displayName || t("qxp2.unnamed")).join(", ") }}</span>
            </span>
            <span data-poll-count>{{ t("groups.poll.share", { share: String(Math.round(pollShare(option.votes, body.poll.totalVotes) * 100)) }) }}</span>
          </template>
        </button>
        <div class="poll__foot">
          <span class="settings-block__hint" data-poll-voter-count>{{ [t("groups.poll.votersCount", { count: String(body.poll.totalVotes) }), body.poll.closed ? t("groups.poll.kindClosed") : pollResults ? "" : t("groups.poll.public")].filter(Boolean).join(" · ") }}</span>
          <Button v-if="body.poll.canClose && !body.poll.closed" variant="text" data-poll-close @click="emit('closePoll')">{{ t("groups.poll.close") }}</Button>
        </div>
      </div>

      <AttachmentBody
        v-else-if="body.kind === 'attachment'"
        :attachment="body.attachment"
        :message-id="message.id"
        :own="message.own"
        @download="(part) => emit('download', part)"
        @cancel="emit('cancelTransfer')"
        @save="emit('save')"
      />

      <div v-if="message.reactions.length && body.kind !== 'deleted'" class="reactions">
        <button
          v-for="reaction in message.reactions"
          :key="reaction.emoji"
          type="button"
          class="reaction m3-interactive motion-state motion-standard"
          :class="{ 'is-mine': reaction.mine }"
          :aria-pressed="reaction.mine"
          :aria-label="t('shell.message.reactionCount', { emoji: reaction.emoji, count: String(reaction.count) })"
          :disabled="!props.actions.react"
          @click="emit('react', reaction.emoji)"
        >
          <EmojiSlot :emoji="reaction.emoji" class="reaction__emoji motion-state motion-standard" />
          <span>{{ reaction.count }}</span>
        </button>
      </div>

      <footer class="bubble__meta" :class="{ 'm3-visually-hidden': footless }">
        <button v-if="message.edited" type="button" class="bubble__edited" data-edited @click="emit('history')">{{ t("shell.message.edited") }}</button>
        <button v-if="message.threadReplies" type="button" class="bubble__thread" data-open-thread @click="emit('openThread')">{{ t("shell.message.replies", { count: String(message.threadReplies) }) }}</button>
        <button v-if="receipt?.seenBy" type="button" class="bubble__seen" data-seen-by @click="emit('seenBy')">{{ t("message.seenBy", { count: String(receipt.seenBy.length) }) }}</button>
        <span v-else-if="receipt?.tick === 'read'" class="bubble__read" aria-hidden="true">{{ t("message.tick.read") }}</span>
        <time :datetime="new Date(message.sentAtMs).toISOString()">{{ time }}</time>
        <span v-if="receipt" class="bubble__status" :data-tick="receipt.tick" :title="tickLabel">
          <MotionTransition kind="pop">
            <MaterialSymbol small :key="receipt.tick" class="m3-icon" :icon="TICK_ICONS[receipt.tick]" />
          </MotionTransition>
          <span class="m3-visually-hidden">{{ tickLabel }}</span>
        </span>
        <MaterialSymbol small v-if="message.pinned" class="m3-icon" :icon="keep" filled :aria-label="t('pins.mark')" data-pinned-mark />
        <MaterialSymbol small v-if="message.saved" class="m3-icon" :icon="star" filled :aria-label="t('saved.mark')" data-saved-mark />
      </footer>
      </div>
      <div v-if="message.notSent" class="bubble__lost" role="note" :data-lost="message.notSent">
        <MaterialSymbol small class="m3-icon" :icon="error" filled />
        <span>{{ t(`receipts.lost.${message.notSent}`) }}</span>
        <Button v-if="canSendAgain(message)" variant="tonal" size="xs" data-send-again @click="emit('sendAgain')">{{ t("receipts.sendAgain") }}</Button>
      </div>
      <p v-if="waiting" class="bubble__waiting" data-not-sent><MaterialSymbol class="m3-icon" :icon="schedule" />{{ t("receipts.notSentYet") }} · {{ waiting }}</p>
    </div>
  </article>
</template>

<style>
@layer components {
  .msg {
    position: relative;
    min-inline-size: 0;
    border-radius: calc(12 * var(--u));
    touch-action: manipulation;
  }

  .msg:focus-visible {
    outline: var(--focus-width) solid var(--_ink);
    outline-offset: 0;
  }

  /* The message on the run's surface; its time stands beside the last line when there is room. */
  .bubble {
    min-inline-size: 0;
    color: var(--_fg);
    font-family: var(--font);
    font-size: calc(16 * var(--t));
    font-weight: var(--w-470);
    line-height: calc(22 * var(--t));
    overflow-wrap: anywhere;
    --_bg: var(--_f);
    --_fg: var(--_ink);
    --_meta: var(--_quiet);
  }

  .bubble__line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    column-gap: calc(14 * var(--u));
  }

  .bubble__line.is-stacked {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .bubble__line.is-stacked > .bubble__meta {
    justify-self: end;
  }

  /* The chat's colour is a spine at the edge; each vote pulls its answer further (S/message-menu). */
  .poll {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    --_spine: calc(56 * var(--u));
    --_chat: var(--chat-dark, var(--sheet-slate));
  }

  :root[data-theme="light"] .poll {
    --_chat: var(--chat-light, var(--sheet-slate));
  }

  .is-poll .bubble__author,
  .is-poll .bubble__forwarded,
  .is-poll .bubble__line > :not(.poll),
  .is-poll .bubble__lost,
  .is-poll .bubble__waiting {
    margin-inline: calc(14 * var(--u)) calc(16 * var(--u));
  }

  .poll__question,
  .poll__foot {
    margin-inline: calc(70 * var(--u)) calc(16 * var(--u));
  }

  .poll .settings-block__hint {
    color: var(--_quiet);
    font-size: calc(13 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: calc(20 * var(--t));
  }

  .poll__question {
    margin-block-end: calc(12 * var(--u));
    font-size: calc(19 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--lh-125);
  }

  .poll__option {
    position: relative;
    display: flex;
    align-items: center;
    gap: calc(10 * var(--u));
    min-block-size: calc(54 * var(--u));
    padding: calc(6 * var(--u)) calc(16 * var(--u)) calc(6 * var(--u)) calc(70 * var(--u));
    border: 0;
    background: none;
    color: var(--_ink);
    font: inherit;
    font-weight: var(--w-550);
    text-align: start;
    --_icon: 24px;
  }

  .poll__option.is-mine {
    font-weight: var(--sheet-bold);
  }

  .poll__fill {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    inline-size: calc(var(--_spine) + (100% - var(--_spine)) * var(--_share));
    background-color: var(--_chat);
  }

  .poll__option[data-lost] {
    --_chat: color-mix(in srgb, var(--chat-dark, var(--sheet-slate)) 45%, var(--_f));
  }

  :where(:root[data-theme="light"]) .poll__option[data-lost] {
    --_chat: color-mix(in srgb, var(--chat-light, var(--sheet-slate)) 45%, var(--_f));
  }

  [data-top="round"] > .poll__fill { border-start-end-radius: calc(20 * var(--u)); }
  [data-bottom="round"] > .poll__fill { border-end-end-radius: calc(20 * var(--u)); }

  [data-top="hollow"] > .poll__fill::before,
  [data-bottom="hollow"] > .poll__fill::after {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 100%;
    inline-size: 12px;
    block-size: 12px;
    background: radial-gradient(circle at 100% 100%, transparent 12px, var(--_chat) 12.5px);
    content: "";
  }

  [data-bottom="hollow"] > .poll__fill::after {
    inset-block: auto 0;
    background: radial-gradient(circle at 100% 0, transparent 12px, var(--_chat) 12.5px);
  }

  .poll__option > .m3-icon {
    position: absolute;
    inset-inline-start: calc((var(--_spine) - 24px) / 2);
  }

  /* Positioned after the fill, so they paint above it. */
  .poll__option > :not(.poll__fill, .m3-icon) {
    position: relative;
  }

  .poll__label {
    flex: 1;
  }

  .poll__voters {
    display: flex;
    font-size: calc(12 * var(--t));
  }

  .poll__voters .avatar {
    margin-inline-end: calc(-1 * var(--s-4));
    --_size: 26px;
  }

  .poll__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-block-size: calc(44 * var(--u));
  }

  .poll__foot .m3-button {
    --_fg: var(--_ink);
  }

  .bubble__author {
    display: flex;
    align-items: center;
    gap: calc(6 * var(--u));
    margin-block-end: calc(4 * var(--u));
  }

  .bubble__author-name {
    display: flex;
    align-items: center;
    gap: calc(9 * var(--u));
    min-block-size: 26px;
    margin-inline-start: calc(-1 * var(--u));
    padding: 0;
    border: 0;
    border-radius: calc(13 * var(--u));
    background: none;
    color: inherit;
    font-family: inherit;
    font-size: calc(14 * var(--t));
    font-weight: var(--w-680);
    line-height: calc(20 * var(--t));
    text-align: start;
  }

  /* The touch target reaches over the free ground of the run. */
  .bubble__author-name::after {
    position: absolute;
    inset: -11px -8px;
    content: "";
  }

  .bubble__face.avatar {
    --_size: 26px;
    --_type: 10px;
  }

  .bubble__text {
    margin: 0;
    white-space: pre-wrap;
    user-select: text;
  }

  .bubble__text--deleted {
    display: flex;
    align-items: center;
    gap: calc(8 * var(--u));
    color: var(--_quiet);
    --_icon: calc(18 * var(--t));
  }

  .bubble__alone {
    font-size: var(--t-display-small-size);
    line-height: 1;
  }

  .bubble__body {
    min-inline-size: 0;
  }

  .bubble__meta {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: calc(5 * var(--u));
    margin-inline-start: auto;
    color: var(--_meta);
    font-size: calc(12 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--w-500);
    line-height: calc(20 * var(--t));
    --_icon: calc(16 * var(--t));
  }

  /* The smallest target WCAG 2.2 allows (2.5.8), so the history opens on a phone too. */
  .bubble__edited,
  .bubble__seen,
  .bubble__thread {
    min-inline-size: 24px;
    min-block-size: 24px;
    margin-block: calc(-2 * var(--u));
    /* Over what it reaches into by those 2 px (the reactions), or it is under 24 px. */
    position: relative;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
  }

  .bubble__thread {
    font-weight: var(--w-680);
  }

  .bubble__edited::after,
  .bubble__seen::after,
  .bubble__thread::after,
  .bubble__read::after {
    margin-inline-start: calc(4 * var(--u));
    content: "·" / "";
  }

  .bubble__edited:hover,
  .bubble__seen:hover,
  .bubble__thread:hover {
    text-decoration: underline;
  }

  .bubble__status {
    display: inline-grid;
  }

  .bubble__status > .m3-icon {
    grid-area: 1 / 1;
  }

  .bubble__forwarded {
    display: flex;
    align-items: center;
    gap: calc(8 * var(--u));
    margin: 0;
    color: var(--_quiet);
    font-size: calc(13 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: calc(20 * var(--t));
    --_icon: calc(17 * var(--t));
  }

  /* Kept here, not sent: a hollow in the message, as long as it waits. */
  .bubble__waiting,
  .bubble__lost {
    display: flex;
    align-items: center;
    gap: calc(6 * var(--u)) calc(10 * var(--u));
    min-block-size: 48px;
    margin: calc(6 * var(--u)) calc(-8 * var(--u)) 0;
    padding: calc(8 * var(--u)) calc(12 * var(--u));
    border-radius: calc(12 * var(--u));
    background-color: var(--_strong);
    color: var(--_ink);
    font-size: calc(14 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--lh-125);
    --_icon: 22px;
  }

  .bubble__lost {
    flex-wrap: wrap;
    background-color: var(--sheet-changed);
    color: var(--sheet-ink);
  }

  .bubble__lost > span {
    flex: 1 1 20ch;
  }

  .reply-card {
    display: flex;
    box-sizing: border-box;
    inline-size: 100%;
    flex-direction: column;
    min-inline-size: 0;
    margin: 0 0 calc(8 * var(--u));
    padding: calc(7 * var(--u)) calc(14 * var(--u));
    border: 0;
    border-radius: calc(12 * var(--u));
    background-color: var(--_strong);
    color: var(--_ink);
    font-family: inherit;
    text-align: start;
  }

  .reply-card__author {
    font-size: calc(13 * var(--t));
    font-weight: var(--w-680);
    line-height: var(--lh-125);
  }

  .reply-card__text {
    color: var(--_quiet);
    font-size: calc(14 * var(--t));
    line-height: var(--lh-125);
  }

  .reactions {
    display: flex;
    flex-wrap: wrap;
    gap: calc(4 * var(--u));
    margin-block-start: calc(6 * var(--u));
  }

  .reaction {
    display: inline-flex;
    align-items: center;
    gap: calc(5 * var(--u));
    min-block-size: 28px;
    padding: 0 calc(10 * var(--u)) 0 calc(9 * var(--u));
    border: 0;
    border-radius: calc(14 * var(--u));
    background-color: var(--_strong);
    color: var(--_ink);
    font: inherit;
    font-size: calc(13 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--sheet-firm);
  }

  .reaction__emoji {
    display: inline-grid;
    place-items: center;
    line-height: 1;
    vertical-align: 0;
  }

  .reaction.is-mine {
    background-color: var(--_ink);
    color: var(--_f);
  }

  .reaction:active {
    scale: 0.92;
  }

  .reaction:focus-visible {
    outline: var(--focus-width) solid var(--_ink);
    outline-offset: var(--focus-offset);
  }

  /* A floating toolbar beside the run, on hover or when the message holds the focus.
     Not drawn at rest, so it never widens the feed. in a pane under 560 px it can run past the feed's edge (clipped); touch opens the long-press menu instead. */
  .bubble-actions {
    position: absolute;
    inset-block-start: calc(50% - 22px);
    inset-inline-start: 100%;
    z-index: 1;
    display: none;
    /* The way from the message to the toolbar keeps the pointer. */
    padding-inline-start: calc(28 * var(--u));
  }

  .msg.is-own .bubble-actions {
    inset-inline: auto 100%;
    padding-inline: 0 calc(28 * var(--u));
  }

  .msg:hover .bubble-actions,
  .msg:focus-within .bubble-actions,
  .bubble-actions.is-open {
    display: block;
  }

  .pick {
    display: flex;
    align-items: center;
    padding: calc(2 * var(--u)) calc(6 * var(--u));
    border-radius: calc(22 * var(--u));
    background-color: var(--c-surface-container-highest);
    color: var(--c-on-surface);
    --_icon: 22px;
  }

  .pick__button {
    display: grid;
    place-items: center;
    inline-size: 40px;
    block-size: 40px;
    padding: 0;
    border: 0;
    border-radius: calc(20 * var(--u));
    background: none;
    color: inherit;
    font-size: var(--t-title-large-size);
  }

  .pick__button:hover {
    background-color: color-mix(in srgb, currentColor 10%, transparent);
  }
}
</style>
