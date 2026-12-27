<script setup lang="ts">
/**
 * The messages of one conversation, on the panel of its page: the days, the
 * runs of one author as surfaces held by the page's edge, theirs on the left,
 * ours on the right in the colour of the chat. It sticks to the bottom while
 * the reader is there, and offers a jump back otherwise. With no message yet,
 * no panel: the other person's picture, large, on the page itself. Only
 * messages that arrive while the list is shown animate in. Older pages load
 * when the reader scrolls to the top (or presses the button there), keeping
 * the view where it was. The sentence on encryption opens the history and
 * "Ana is typing" closes it. One action menu serves every message: a menu
 * by the message from medium windows, an action sheet on phones.
 * Only a window of WINDOW messages is in the page, moved by STEP as the
 * reader nears either end, so a long history costs a bounded number of
 * nodes.
 * `role="log"`: screen readers announce new messages.
 */
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { wantEmojiAnimations } from "@/emoji/animate";
import { useI18n } from "@/composables/useI18n";
import MessageBubble from "@/features/chat/MessageBubble.vue";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import { arrowDownward, lock, warning } from "@/ui/icons/symbols";
import ActionMenu from "@/features/chat/ActionMenu.vue";
import { messageActions } from "@/features/chat/messageActions";
import { QUICK_REACTIONS } from "@/features/chat/messageActions";
import { dayLabel, groupMessages, runsOf } from "@/features/chat/runs";
import { firstUnread } from "@/features/chat/unread";
import { arrivals } from "@/features/chat/arrivals";
import { jumpRequest } from "@/features/chat/jumpRequest";
import { jumpQuiet, jumpTarget } from "@/features/search/paging";
import { NO_MESSAGE_ACTIONS, type Accent, type MenuAction, type MessageCapabilities, type MessageView, type TimelineEvent } from "@/features/chat/types";
import { timer, verifiedUser } from "@/ui/icons/symbols";

const props = withDefaults(
  defineProps<{
    messages: readonly MessageView[];
    actions?: MessageCapabilities;
    label: string;
    /** Loads the page before the first message; resolves false when there was none. */
    loadOlder?: (() => Promise<boolean>) | null;
    /** Names above other people's runs; a conversation with one person needs none. */
    authors?: boolean;
    /** Who can read this conversation, above its first message. */
    intro?: string;
    /** Whose chat this is: shown large while it has no message. */
    face?: { name: string; src: string; accent: Accent; square: boolean } | null;
    /** "Check Ana", under the sentence of a chat with no message: `check`. */
    checkLabel?: string;
    /** "Ana is typing", under the last message. */
    typing?: string;
    /** The conversation's history has been read: a first message after it arrives with motion. */
    loaded?: boolean;
    /** Security and membership events, as pills between the messages at their time. */
    events?: readonly TimelineEvent[];
    /** Entries the features add to a message's menu (`src/features/<name>/feature.ts`); they come back as `action`. */
    extraActions?: (message: MessageView) => MenuAction[];
    /** Messages unread when the list opened (the core's count): the divider goes before the first, and the list opens there. */
    unread?: number;
  }>(),
  { actions: () => NO_MESSAGE_ACTIONS, loadOlder: null, authors: true, intro: "", face: null, checkLabel: "", typing: "", loaded: false, events: () => [], extraActions: () => [], unread: 0 }
);

const emit = defineEmits<{
  react: [messageId: string, emoji: string];
  reply: [messageId: string];
  /** An entry of the action menu other than reply and react (messageActions.ts). */
  action: [messageId: string, action: string];
  seenBy: [messageId: string];
  history: [messageId: string];
  openAuthor: [memberId: string];
  openThread: [messageId: string];
  vote: [messageId: string, options: number[]];
  download: [messageId: string, part: "full" | "thumbnail"];
  cancelTransfer: [messageId: string];
  save: [messageId: string];
  check: [];
}>();

const { t, locale } = useI18n();

const BOTTOM_SLACK = 48;
/** Distance from either end (px) at which the window moves or the previous page is fetched. */
const TOP_SLACK = 240;
const WINDOW = 80;
const STEP = 40;

const feed = ref<HTMLElement | null>(null);
const atBottom = ref(true);
const missed = ref(0);
const loadingOlder = ref(false);
/** Messages that arrived at the bottom after the list opened. */
const fresh = ref<ReadonlySet<string>>(new Set());

/** The first message unread when the list opened: fixed while the list is open, gone when it is left. */
const dividerAt = ref<string | null>(null);
const opening = props.unread;

/** Last message of the window, or null while it follows the latest one. */
const lastShown = ref<string | null>(null);
const end = computed(() => {
  const at = lastShown.value === null ? -1 : props.messages.findIndex((m) => m.id === lastShown.value);
  return at < 0 ? props.messages.length : at + 1;
});
const start = computed(() => Math.max(0, end.value - WINDOW));

const timeline = computed(() => {
  const now = Date.now();
  const shown = props.messages.slice(start.value, end.value);
  const from = start.value > 0 ? (props.messages[start.value - 1]?.sentAtMs ?? 0) : -Infinity;
  const upTo = end.value < props.messages.length ? (shown[shown.length - 1]?.sentAtMs ?? Infinity) : Infinity;
  const events = props.events.filter((e) => e.atMs > from && e.atMs <= upTo).sort((a, b) => a.atMs - b.atMs);
  let next = 0;
  const until = (ms: number) => {
    const from = next;
    while (next < events.length && (events[next]?.atMs ?? 0) <= ms) next++;
    return events.slice(from, next);
  };
  const above = new Map(shown.map((message) => [message.id, until(message.sentAtMs)]));
  // A line between two messages parts their run: the "new" line, an event, a timer. A poll stands alone.
  const cuts = new Set<string>();
  shown.forEach((message, i) => {
    if (message.id === dividerAt.value || above.get(message.id)?.length || message.body.kind === "timer" || message.body.kind === "poll" || shown[i - 1]?.body.kind === "poll" || shown[i - 1]?.body.kind === "timer") cuts.add(message.id);
  });
  const days = groupMessages(shown, cuts).map((day) => ({
    ...day,
    label: dayLabel(day.firstMs, now, locale.value),
    runs: runsOf(day.entries).map((run) => {
      const [first] = run.entries;
      return { ...run, first: first?.message, events: above.get(run.key) ?? [], poll: first?.message.body.kind === "poll", own: first?.message.own ?? false, fresh: fresh.value.has(run.key) };
    }),
  }));
  return { days, after: events.slice(next) };
});
const days = computed(() => timeline.value.days);
/** No message, and none on its way: the page has no panel. */
const bare = computed(() => props.face !== null && props.loaded && !props.messages.length && !props.events.length);

function nearBottom(): boolean {
  const el = feed.value;
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_SLACK;
}

const showUntil = (index: number): void => {
  lastShown.value = index >= props.messages.length ? null : (props.messages[index - 1]?.id ?? null);
  // Away from the latest, whether or not a scroll was told: the way back shows, nothing pulls the view down.
  if (lastShown.value !== null) atBottom.value = false;
};
const shiftUp = (): void => showUntil(Math.max(Math.min(WINDOW, props.messages.length), end.value - STEP));
const shiftDown = (): void => showUntil(end.value + STEP);

/** Runs `change`, then scrolls so the first row in view stays where it was. */
async function keepView(change: () => unknown): Promise<void> {
  const el = feed.value;
  if (!el || loadingOlder.value) return;
  loadingOlder.value = true;
  try {
    const top = el.getBoundingClientRect().top;
    const anchor = [...el.querySelectorAll<HTMLElement>("[data-message-id]")].find((row) => row.getBoundingClientRect().bottom > top);
    const before = anchor?.getBoundingClientRect().top ?? 0;
    await change();
    await nextTick();
    // An older page can join the first run, which is then drawn anew.
    const row = anchor?.isConnected ? anchor : el.querySelector(`[data-message-id="${CSS.escape(anchor?.dataset["messageId"] ?? "")}"]`);
    if (row) el.scrollTop += row.getBoundingClientRect().top - before;
  } finally {
    loadingOlder.value = false;
  }
}

async function older(): Promise<void> {
  const load = props.loadOlder;
  if (load) await keepView(async () => (await load()) && shiftUp());
}

/** The "older messages" button: loads the page before when the first loaded one shows, then shows the oldest. */
async function showOldest(): Promise<void> {
  if (start.value === 0) await older();
  if (start.value > 0) await keepView(() => showUntil(Math.min(WINDOW, props.messages.length)));
}

/**
 * The size of the feed and of what it holds the view was last set for. Only
 * what the observer below is told of: `scrollHeight` also counts a message
 * sliding in, and would stay different for good once it has arrived.
 */
let size = "";
const sizeOf = (el: HTMLElement): string => `${el.clientWidth} ${el.clientHeight} ${content.value?.offsetHeight ?? 0}`;

function onScroll(): void {
  const el = feed.value;
  // The size changed since (a window, a font or a picture that came late): not
  // the reader leaving the end. The observer below puts the end back.
  if (!el || (atBottom.value && size !== "" && size !== sizeOf(el))) return;
  atBottom.value = lastShown.value === null && nearBottom();
  if (atBottom.value) missed.value = 0;
  if (el.scrollTop <= TOP_SLACK) void (start.value > 0 ? keepView(shiftUp) : older());
  else if (lastShown.value !== null && el.scrollHeight - el.scrollTop - el.clientHeight <= TOP_SLACK) void keepView(shiftDown);
}

const list = ref<HTMLElement | null>(null);
const menuFor = ref<MessageView | null>(null);
const menuOpen = ref(false);
const anchor = ref({ top: 0, own: false });
const reactingId = ref<string | null>(null);
/** The sheet is named by the message it acts on. */
const menuLabel = computed(() => {
  const m = menuFor.value;
  return m?.body.kind === "text" ? `${m.author.displayName || t("qxp2.unnamed")} : ${Array.from(m.body.text.replace(/\s+/g, " ")).slice(0, 60).join("")}` : t("message.actions");
});
const menuActions = computed(() => {
  const message = menuFor.value;
  if (!message) return [];
  const base = messageActions(message, props.actions, t);
  const extra = props.extraActions(message);
  // The extras (forward, pin, delete for me...) come before the destructive end of the menu.
  const end = base.findIndex((a) => a.separated);
  return end < 0 ? [...base, ...extra] : [...base.slice(0, end), ...extra, ...base.slice(end)];
});

function openMenu(message: MessageView, at: HTMLElement): void {
  const box = list.value?.getBoundingClientRect();
  menuFor.value = message;
  anchor.value = { top: at.getBoundingClientRect().bottom - (box?.top ?? 0), own: message.own };
  menuOpen.value = true;
}

function onMenu(action: string): void {
  const id = menuFor.value?.id;
  if (!id) return;
  if (action === "reply") emit("reply", id);
  else if (action === "react") reactingId.value = id;
  else if (action === "history") emit("history", id);
  else emit("action", id, action);
}

/** Shows the original of a reply when it is loaded, moving the window to it if needed. */
async function jumpTo(messageId: string, block: ScrollLogicalPosition = "center", quiet = false): Promise<void> {
  const at = props.messages.findIndex((m) => m.id === messageId);
  if (at < 0) return;
  if (at < start.value || at >= end.value) {
    showUntil(Math.min(props.messages.length, at + 1 + STEP));
    await nextTick();
  }
  const target = feed.value?.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`);
  if (!(target instanceof HTMLElement)) return;
  target.scrollIntoView({ block });
  atBottom.value = lastShown.value === null && nearBottom();
  if (block === "center" && !quiet) target.focus({ preventScroll: true });
}

watch(jumpRequest, (request) => void (request && jumpTo(request.id)), { flush: "post" });

async function scrollToBottom(): Promise<void> {
  if (lastShown.value !== null) {
    lastShown.value = null;
    await nextTick();
  }
  const el = feed.value;
  if (el) el.scrollTop = el.scrollHeight;
  missed.value = 0;
  atBottom.value = true;
}

// A turned phone, a resized window, the keyboard, or messages that grow once
// drawn (their font, a picture): who was at the end stays there.
const content = ref<HTMLElement | null>(null);
watch([feed, content], ([el, inner], _, onCleanup) => {
  if (!el || !inner) return;
  size = "";
  const sized = new ResizeObserver(() => {
    if (size && atBottom.value && lastShown.value === null) el.scrollTop = el.scrollHeight;
    size = sizeOf(el);
  });
  sized.observe(el);
  sized.observe(inner);
  onCleanup(() => sized.disconnect());
});

// The history arrives in the same change as `loaded`: only a message after
// that render can be the first one of an empty conversation.
const ready = ref(false);
watch(
  () => props.loaded,
  (loaded) => {
    if (!loaded) return;
    if (dividerAt.value === null) dividerAt.value = firstUnread(props.messages, opening);
    void nextTick(() => {
      ready.value = true;
      void showDivider();
    });
  },
  { immediate: true }
);

// a search hit opens the conversation at its message, not at the divider.
const wanted = computed(() => (ready.value ? jumpTarget.value : null));
watch(
  wanted,
  async (id) => {
    if (id === null) return;
    jumpTarget.value = null;
    await jumpTo(id, "center", jumpQuiet.value);
  },
  { immediate: true }
);

/** Opens at the divider when there is something below the screen; the pill then counts what is left to read. */
async function showDivider(): Promise<void> {
  const id = dividerAt.value;
  const el = feed.value;
  if (id === null || !el || jumpTarget.value !== null) return;
  await jumpTo(id, "start");
  feed.value?.querySelector("[data-new-divider]")?.scrollIntoView({ block: "start" });
  if (!nearBottom()) {
    atBottom.value = false;
    missed.value = opening;
  }
}

// Only messages after the previous last one are new: an older page added
// at the top moves neither the view nor the count.
watch(
  () => props.messages[props.messages.length - 1]?.id,
  async (last, previous) => {
    // The first history of a list that opens at its divider: showDivider places the view.
    if (previous === undefined && dividerAt.value !== null) return;
    const stick = atBottom.value;
    const at = previous === undefined ? -1 : props.messages.findIndex((m) => m.id === previous);
    const added = last === undefined ? 0 : props.messages.length - 1 - at;
    const moving = arrivals(props.messages.map((m) => m.id), previous, ready.value);
    if (moving.length) fresh.value = new Set([...fresh.value, ...moving]);
    await nextTick();
    if (stick) void scrollToBottom();
    else missed.value += added;
  }
);

onMounted(() => void scrollToBottom());
onMounted(wantEmojiAnimations);
/** For the pinned bar: whether a message is loaded, and going to it. */
defineExpose({ jumpTo, has: (id: string): boolean => props.messages.some((m) => m.id === id) });
</script>

<template>
  <div ref="list" class="message-list" :class="{ 'is-bare': bare }">
    <div ref="feed" class="feed m3-ring-in" :data-above="start" role="log" aria-live="polite" aria-relevant="additions" :aria-label="label" tabindex="0" @scroll.passive="onScroll">
      <div ref="content" class="feed__content">
      <div v-if="bare && face" class="feed__first">
        <Avatar class="feed__face" :name="face.name" :src="face.src" :accent="face.accent" :square="face.square" size="xl" />
        <p v-if="intro" class="feed__sentence">{{ intro }}</p>
        <Button v-if="checkLabel" class="feed__check" variant="tonal" data-first-check @click="emit('check')">{{ checkLabel }}</Button>
      </div>
      <p v-else-if="intro && loaded" class="feed__line"><MaterialSymbol small class="m3-icon" :icon="lock" />{{ intro }}</p>
      <Button v-if="loadOlder && messages.length" class="feed__older" variant="tonal" :disabled="loadingOlder" data-older-messages @click="showOldest">
        {{ t("shell.conversation.older") }}
      </Button>
      <section v-for="day in days" :key="day.key" class="feed__day" :aria-label="day.label">
        <h3 class="feed__day-label">{{ day.label }}</h3>
        <template v-for="run in day.runs" :key="run.key">
        <p v-if="run.key === dividerAt" class="feed__new" data-sheet="chat" data-new-divider role="separator">{{ t("shell.conversation.newMessages", { count: String(opening) }) }}</p>
        <p v-for="event in run.events" :key="event.id" class="feed__line" :data-tone="event.tone"><MaterialSymbol small class="m3-icon" :icon="event.icon ?? (event.tone === 'warning' ? warning : verifiedUser)" />{{ event.text }}</p>
        <p v-if="run.first?.body.kind === 'timer'" class="feed__line" :data-message-id="run.key" data-timer-line>
          <MaterialSymbol small class="m3-icon" :icon="timer" />{{ t("shell.conversation.timerLine", { timer: t(`shell.privacy.timer.${run.first.body.timer}`) }) }}
        </p>
        <div v-else class="run" :class="{ 'is-own': run.own && !run.poll, 'is-poll': run.poll, 'motion-arrive': run.fresh }" :data-sheet="run.own && !run.poll ? 'chat' : 'still'">
        <MessageBubble
          v-for="entry in run.entries"
          :key="entry.message.id"
          :message="entry.message"
          :run="entry.run"
          :show-author="props.authors"
          :fresh="!run.fresh && fresh.has(entry.message.id)"
          :actions="props.actions"
          :reacting="reactingId === entry.message.id"
          @update:reacting="(on) => (reactingId = on ? entry.message.id : null)"
          @react="(emoji) => emit('react', entry.message.id, emoji)"
          @reply="emit('reply', entry.message.id)"
          @menu="(at) => openMenu(entry.message, at)"
          @seen-by="emit('seenBy', entry.message.id)"
          @history="emit('history', entry.message.id)"
          @open-reply="jumpTo"
          @open-thread="emit('openThread', entry.message.id)"
          @open-author="emit('openAuthor', entry.message.author.id)"
          @vote="(options) => emit('vote', entry.message.id, options)"
          @send-again="emit('action', entry.message.id, 'sendAgain')"
          @close-poll="emit('action', entry.message.id, 'closePoll')"
          @download="(part) => emit('download', entry.message.id, part)"
          @cancel-transfer="emit('cancelTransfer', entry.message.id)"
          @save="emit('save', entry.message.id)"
        />
        </div>
        </template>
      </section>
      <p v-for="event in timeline.after" :key="event.id" class="feed__line" :data-tone="event.tone"><MaterialSymbol small class="m3-icon" :icon="event.icon ?? (event.tone === 'warning' ? warning : verifiedUser)" />{{ event.text }}</p>
      <p v-if="typing" class="run feed__typing" data-sheet="still" aria-live="off"><span class="feed__dots motion-typing" aria-hidden="true"><i></i><i></i><i></i></span>{{ typing }}</p>
      </div>
    </div>
    <div class="message-list__anchor" :class="{ 'is-own': anchor.own }" :style="{ insetBlockStart: `${anchor.top}px` }">
      <ActionMenu v-model:open="menuOpen" sheet :reactions="QUICK_REACTIONS" :actions="menuActions" :label="menuLabel" @select="onMenu" @react="(emoji) => menuFor && emit('react', menuFor.id, emoji)" />
    </div>
    <MotionTransition kind="pop">
      <button
        v-if="!atBottom"
        type="button"
        class="message-list__jump m3-interactive m3-ring"
        :aria-label="missed ? undefined : t('shell.conversation.latest')"
        @click="scrollToBottom"
      >
        <span class="m3-state motion-state" aria-hidden="true"></span>
        <MaterialSymbol class="m3-icon" :icon="arrowDownward" />
        <template v-if="missed">{{ t("shell.conversation.newMessages", { count: String(missed) }) }}</template>
      </button>
    </MotionTransition>
  </div>
</template>

<style>
@layer components {
  .message-list {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    border-radius: calc(20 * var(--u));
    background-color: var(--c-surface);
    color: var(--c-on-surface);
  }

  /* From 840 px the page shows around its panel. */
  @media (width >= 840px) {
    .message-list {
      margin-inline: calc(12 * var(--u));
    }
  }

  /* Chat wallpaper (Appearance, src/shell/theme.ts): a flat pattern in a tone of the theme, or the user's image kept on this device; dim and blur. */
  :where(:root[data-wallpaper]) .message-list::before {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background-color: var(--c-outline-variant);
    content: "";
    opacity: calc(1 - var(--wall-dim));
    filter: blur(var(--wall-blur));
    pointer-events: none;
    mask: var(--wall-mask) repeat;
  }

  :root[data-wallpaper="dots"] {
    --wall-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Ccircle cx='10' cy='10' r='1.5'/%3E%3C/svg%3E");
  }

  :root[data-wallpaper="grid"] {
    --wall-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Cpath d='M0 0h24v1H1v23H0z'/%3E%3C/svg%3E");
  }

  :where(:root[data-wallpaper="image"]) .message-list::before {
    background: var(--wall-image) center / cover;
    mask: none;
  }

  .feed {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    overflow: hidden auto;
    overscroll-behavior: contain;
    border-radius: inherit;
    /* A bar between the panel and its edge would part our messages from the page. */
    scrollbar-width: none;
  }

  .feed::-webkit-scrollbar {
    display: none;
  }

  /* A short conversation stands on the field, not under the head. */
  .feed__content {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    justify-content: flex-end;
    /* Under the last message both curves fit whole: its hollow (12), then the page's corner (20). */
    padding-block: calc(16 * var(--u)) calc(12px + 20 * var(--u));
  }

  .feed__empty {
    margin: auto;
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
  }

  /* No message yet: the page is theirs. */
  .message-list.is-bare {
    container-type: size;
    background: none;
    color: inherit;
  }

  .feed__first {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: calc(14 * var(--u));
    padding-inline: calc(20 * var(--u));
  }

  .feed__face.avatar {
    --_size: max(0px, min(340px, 100cqi - 40px, 100cqb - 10rem));
    --_type: calc(var(--_size) * 0.32);
  }

  /* So large, the polygon of the small pictures shows its sides. */
  .feed__face.avatar:not(.is-square) {
    border-radius: 50%;
    clip-path: none;
  }

  .feed__face.avatar.is-square {
    border-radius: var(--group-corner);
  }

  .feed__sentence {
    max-inline-size: 560px;
    margin: 0;
    font-size: calc(17 * var(--t));
    font-weight: var(--w-500);
    line-height: var(--lh-135);
  }

  .feed__check.m3-button {
    font-size: calc(16 * var(--t));
    font-weight: var(--sheet-firm);
    --_h: 56px;
    --_r: 28px;
    --_pad: 28px;
    --_bg: var(--_strong);
    --_fg: var(--_ink);
  }

  .feed__older {
    align-self: center;
    margin-block: var(--s-12);
  }

  .feed__day {
    display: flex;
    flex-direction: column;
  }

  .feed__day-label {
    align-self: center;
    margin: calc(14 * var(--u)) 0 0;
    color: var(--c-on-surface-variant);
    font-size: calc(13 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: calc(26 * var(--t));
  }

  /* From edge to edge, in the page's own colour. */
  .feed__new {
    margin: calc(14 * var(--u)) 0 0;
    padding: calc(6 * var(--u)) calc(16 * var(--u));
    font-size: calc(13 * var(--t));
    font-weight: var(--w-680);
    line-height: calc(20 * var(--t));
    text-align: center;
  }

  .feed__line {
    display: flex;
    align-items: flex-start;
    align-self: center;
    gap: calc(7 * var(--u));
    margin: calc(14 * var(--u)) calc(33 * var(--u)) 0;
    color: var(--c-on-surface-variant);
    font-size: calc(13 * var(--t));
    font-weight: var(--w-550);
    line-height: var(--lh-135);
    --_icon: calc(17 * var(--t));
  }

  /*
   * A run: one surface held by the page's edge, free corners round, hollow
   * where it meets the edge.
   */
  .run {
    position: relative;
    display: flex;
    flex-direction: column;
    align-self: flex-start;
    gap: calc(7 * var(--u));
    box-sizing: border-box;
    max-inline-size: min(92%, max(74%, 14.8rem), 27.5rem);
    margin-block-start: calc(14 * var(--u));
    padding: calc(11 * var(--u)) calc(16 * var(--u));
    border-start-end-radius: var(--chat-bubble-r);
    border-end-end-radius: var(--chat-bubble-r);
  }

  .run.is-own {
    align-self: flex-end;
    border-radius: 0;
    border-start-start-radius: var(--chat-bubble-r);
    border-end-start-radius: var(--chat-bubble-r);
  }

  .run:has(.att-file, pre) {
    max-inline-size: min(92%, max(86%, 14.8rem), 27.5rem);
  }

  /* A poll, anyone's, is a band from one edge to the other. */
  .run.is-poll {
    inline-size: 100%;
    max-inline-size: 40rem;
    padding: calc(14 * var(--u)) 0 calc(12 * var(--u));
  }

  .run::before,
  .run::after {
    position: absolute;
    inset-block-end: 100%;
    inset-inline-start: 0;
    inline-size: 12px;
    block-size: 12px;
    background: radial-gradient(circle at 100% 0, transparent 12px, var(--_f) 12.5px);
    content: "";
    pointer-events: none;
  }

  .run::after {
    inset-block: 100% auto;
    background: radial-gradient(circle at 100% 100%, transparent 12px, var(--_f) 12.5px);
  }

  .run.is-own::before {
    inset-inline: auto 0;
    background: radial-gradient(circle at 0 0, transparent 12px, var(--_f) 12.5px);
  }

  .run.is-own::after {
    inset-inline: auto 0;
    background: radial-gradient(circle at 0 100%, transparent 12px, var(--_f) 12.5px);
  }

  .feed__typing {
    flex-direction: row;
    align-items: center;
    gap: calc(12 * var(--u));
    margin-block-end: 0;
    padding-block: calc(8 * var(--u));
    color: var(--_quiet);
    font-size: calc(13 * var(--t));
    font-weight: var(--w-500);
    line-height: calc(18 * var(--t));
  }

  .feed__dots {
    display: flex;
    gap: calc(3 * var(--u));
  }

  .feed__dots > i {
    inline-size: var(--badge-small);
    block-size: var(--badge-small);
    border-radius: var(--r-full);
    background-color: currentColor;
  }

  .message-list__anchor {
    position: absolute;
    inset-inline-start: var(--s-48);
  }

  .message-list__anchor.is-own {
    inset-inline: auto var(--s-24);
  }

  .message-list__jump {
    position: absolute;
    inset-block-end: calc(14 * var(--u));
    inset-inline-end: calc(14 * var(--u));
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: calc(7 * var(--u));
    min-inline-size: 48px;
    min-block-size: 48px;
    padding: 0 calc(15 * var(--u)) 0 calc(13 * var(--u));
    border: 0;
    border-radius: calc(24 * var(--u));
    background-color: var(--c-surface-container-highest);
    box-shadow: 0 0 0 calc(3 * var(--u)) var(--c-surface);
    color: var(--c-on-surface);
    font-family: inherit;
    font-size: calc(14 * var(--t));
    font-weight: var(--sheet-firm);
    --_icon: 22px;
  }
}
</style>
