<script setup lang="ts">
/**
 * The chats list: title, search (Ctrl+K; its page takes the rows' place, see
 * features/search), the All / Unread / Groups filter, then a listbox of rows 74 px apart, newest first. A row
 * shows the picture, the name with its check, the preview (or the unsent
 * draft), the time and the counter: a disc, an @ when the chat names me, a
 * quiet number when muted. A row with something new takes the colour of its
 * chat, one whose key changed turns red; from 840 px the open one runs into
 * its page. No presence. Right-click, a long press, Shift+F10 or the menu
 * key open the row's actions. `origin` marks the row a conversation was
 * opened from, so the way back can land on it.
 */
import { computed, ref } from "vue";
import { numberFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { archive, warning as keyChangedSymbol, keep, notificationsOff, qrCode2, search as searchSymbol, wifiOff, verifiedUser } from "@/ui/icons/symbols";
import { onRadioGroupKey } from "@/ui/m3/radioGroup";
import { v1Scope } from "@/config/v1Scope";
import { reducedMotion } from "@/ui/motion/spring";
import ActionMenu from "@/features/chat/ActionMenu.vue";
import MyPicture from "@/shell/MyPicture.vue";
import type { Me } from "@/shell/appFrame";
import { chatTint } from "@/ui/chatTint";
import { callsForMe } from "@/features/chatlist/flags";
import { when } from "@/features/chatlist/when";
import SearchBody from "@/features/search/SearchBody.vue";
import SearchHead from "@/features/search/SearchHead.vue";
import { find, openFind } from "@/features/search/find";
import "@/styles/sheets.css";
import type { ChatFilter, ConversationSummary, MenuAction } from "@/features/chat/types";

const props = withDefaults(
  defineProps<{
    conversations: readonly ConversationSummary[];
    activeId: string | null;
    /** The row whose avatar and name the open conversation's header came from. */
    origin?: string | null;
    title: string;
    label: string;
    /** The feed's connection: anything but "online" shows the chip under the title. */
    network?: "online" | "waiting" | "reconnecting";
    /** Nothing cached yet: skeleton rows. */
    loading?: boolean;
    /** The menu of one row; none: no menu. */
    rowActions?: ((id: string) => readonly MenuAction[]) | null;
    /** My avatar at the end of the title row, on phones. */
    me?: Me | null;
  }>(),
  { origin: null, network: "online", loading: false, rowActions: null, me: null }
);
const emit = defineEmits<{ /** `browsing`: the arrows pass over the row and the focus stays in the list. */ select: [id: string, browsing?: boolean]; qr: []; me: []; rowAction: [id: string, action: string] }>();
const showArchived = ref(false);
const filter = defineModel<ChatFilter>("filter", { default: "all" });

const { t, locale } = useI18n();
const scroller = ref<HTMLElement | null>(null);
const menuFor = ref<string | null>(null);
const menuOpen = ref(false);

const unreadCount = computed(() => props.conversations.filter((c) => c.unread > 0 && !c.archived).length);
const FILTERS = ["all", "unread", "groups"] as const;

const shown = computed(() => {
  return props.conversations.filter((c) => {
    if (Boolean(c.archived) !== showArchived.value) return false;
    if (filter.value === "unread" && c.unread === 0) return false;
    return filter.value !== "groups" || (c.kind ?? "direct") !== "direct";
  });
});
const archivedCount = computed(() => props.conversations.filter((c) => c.archived).length);
const menuActions = computed(() => (menuFor.value && props.rowActions ? props.rowActions(menuFor.value) : []));
const activeIndex = computed(() => shown.value.findIndex((c) => c.id === props.activeId));

function preview(c: ConversationSummary): string {
  if (c.lastUnsupported) return t("shell.message.unsupported");
  if (c.lastAttachment) return t(`shell.attachment.kind.${c.lastAttachment}`);
  if (c.state === "awaiting" && !c.lastText) return t("qxp2.awaiting");
  return c.lastText;
}

function onKeydown(event: KeyboardEvent): void {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step || !shown.value.length) return;
  event.preventDefault();
  const next = shown.value[Math.min(shown.value.length - 1, Math.max(0, activeIndex.value + step))];
  if (next) {
    emit("select", next.id, true);
    document.getElementById(`conversation-${next.id}`)?.focus();
  }
}

function openMenu(id: string, row: EventTarget | null): void {
  if (!props.rowActions || !(row instanceof HTMLElement)) return;
  menuFor.value = id;
  menuOpen.value = true;
}

function onRowKey(event: KeyboardEvent, id: string): void {
  if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
    event.preventDefault();
    openMenu(id, event.currentTarget);
  }
}

// A long press opens the menu; the click that ends it must not open the chat
// too. A horizontal swipe does what the menu offers: right archives, left
// marks unread.
const LONG_PRESS_MS = 500;
const SWIPE_PX = 96;
let pressTimer: ReturnType<typeof setTimeout> | undefined;
let longPressed = false;
let startX: number | null = null;

function onPointerDown(event: PointerEvent, id: string): void {
  longPressed = false;
  if (event.pointerType !== "touch") return;
  startX = event.clientX;
  const row = event.currentTarget;
  pressTimer = setTimeout(() => {
    longPressed = true;
    openMenu(id, row);
  }, LONG_PRESS_MS);
}

function cancelPress(): void {
  clearTimeout(pressTimer);
  startX = null;
}

function onPointerUp(event: PointerEvent, id: string): void {
  const dx = startX === null ? 0 : event.clientX - startX;
  cancelPress();
  if (Math.abs(dx) < SWIPE_PX || !props.rowActions) return;
  longPressed = true;
  emit("rowAction", id, dx > 0 ? "archive" : "unread");
}

function onClick(id: string): void {
  if (longPressed) longPressed = false;
  else emit("select", id);
}

function onMenu(action: string): void {
  if (menuFor.value) emit("rowAction", menuFor.value, action);
}

/** The surface of a row: alarm, the chat's colour, or the page's own. */
function sheetOfRow(c: ConversationSummary): "red" | "chat" | undefined {
  if (c.keyChanged) return "red";
  return c.id === props.activeId || callsForMe(c) ? "chat" : undefined;
}

/** The open place tapped again: back to the top, and from the top to the first chat with something new. */
function again(): void {
  const box = scroller.value;
  if (!box) return;
  if (box.scrollTop > 0) box.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  else box.querySelector(".chat-row.is-unread")?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
}

defineExpose({ again });
</script>

<template>
  <div class="chat-list" :class="{ 'is-searching': find.open }">
    <header class="chat-list__head">
      <h1 class="chat-list__title">{{ title }}</h1>
      <div class="chat-list__tools">
        <IconButton :icon="qrCode2" :label="t('chatList.addByQr')" @click="emit('qr')" />
        <IconButton class="chat-list__find" :icon="searchSymbol" :label="t('chatList.search')" @click="openFind()" />
        <MyPicture v-if="me" class="chat-list__me" :me="me" @click="emit('me')" />
      </div>
    </header>
    <SearchHead :chats="conversations" />
    <SearchBody v-if="find.open" :chats="conversations" @chat="emit('select', $event)" />
    <template v-else>
    <div class="chat-list__filters" role="radiogroup" data-scroll-x :aria-label="t('chatList.filter')" @keydown="onRadioGroupKey">
      <button v-for="f in FILTERS" :key="f" type="button" role="radio" class="chat-list__filter m3-interactive" :aria-checked="filter === f" :tabindex="filter === f ? 0 : -1" @click="filter = f">
        <span class="chat-list__pill m3-ring motion-state"
          ><span class="m3-state motion-state" aria-hidden="true"></span>{{ t(`chatList.filters.${f}`) }}<span v-if="f === 'unread' && unreadCount">{{ numberFormat(locale).format(unreadCount) }}</span></span
        >
      </button>
    </div>
    <p v-if="network !== 'online'" class="chat-list__network" role="status">
      <MaterialSymbol class="m3-icon" :icon="wifiOff" />{{ t(`chatList.network.${network}`) }}
    </p>
    <slot name="notices" />

    <div ref="scroller" class="chat-list__scroll">
      <div v-if="loading && !conversations.length" class="chat-list__skeleton" role="progressbar" :aria-label="t('chatList.loading')">
        <span v-for="n in 6" :key="n" class="chat-list__skeleton-row"></span>
      </div>
      <!-- A listbox must hold options: these words sit outside it. No chat at all is EmptyChats. -->
      <p v-else-if="!shown.length" class="chat-list__none">{{ t("chatList.noMatch") }}</p>
      <ul v-else class="chat-list__rows" role="listbox" :aria-label="label" @keydown="onKeydown">
        <li
          v-for="(c, index) in shown"
          :id="`conversation-${c.id}`"
          :key="c.id"
          role="option"
          class="chat-row m3-interactive m3-ring-in motion-state motion-standard"
          :class="{ 'is-active': c.id === activeId, 'is-unread': c.unread > 0 || c.mention, 'is-origin': c.id === origin }"
          :data-sheet="sheetOfRow(c)"
          :style="sheetOfRow(c) === 'chat' ? chatTint(c.avatarSrc, c.accent) : undefined"
          :aria-selected="c.id === activeId"
          :tabindex="c.id === activeId || (activeIndex < 0 && index === 0) ? 0 : -1"
          @click="onClick(c.id)"
          @keydown.enter.prevent="emit('select', c.id)"
          @keydown.space.prevent="emit('select', c.id)"
          @keydown="onRowKey($event, c.id)"
          @contextmenu.prevent="openMenu(c.id, $event.currentTarget)"
          @pointerdown="onPointerDown($event, c.id)"
          @pointerup="onPointerUp($event, c.id)"
          @pointercancel="cancelPress"
          @pointerleave="cancelPress"
        >
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <Avatar class="chat-row__picture" :name="c.title || '?'" :src="c.avatarSrc" :accent="c.accent" :square="(c.kind ?? 'direct') !== 'direct'" size="row" />
          <span class="chat-row__text">
            <span class="chat-row__line">
              <span class="chat-row__name">{{ c.title || t("qxp2.unnamed") }}</span>
              <MaterialSymbol small v-if="c.keyChanged" class="m3-icon chat-row__mark" :icon="keyChangedSymbol" />
              <MaterialSymbol small v-else-if="c.verified" class="m3-icon chat-row__mark is-verified" :icon="verifiedUser" />
              <template v-if="v1Scope.accountBadges">
                <BadgeIcon v-for="badge in c.badges?.slice(0, 2) ?? []" :key="badge" :badge="badge" small />
              </template>
              <span v-if="c.keyChanged || c.verified" class="m3-visually-hidden">{{ c.checkFailed ? t("conversation.checkFailed") : c.keyChanged ? t("chatList.keyChanged") : t("qxp2.verified") }}</span>
              <MaterialSymbol small v-if="c.muted" class="m3-icon chat-row__mark is-quiet" :icon="notificationsOff" />
              <span v-if="c.pinned" class="chat-row__pin"><MaterialSymbol small class="m3-icon chat-row__mark is-quiet" :icon="keep" /><span class="m3-visually-hidden">{{ t("chatList.pinned") }}</span></span>
              <time class="chat-row__time">{{ when(locale, c.lastAtMs) }}</time>
            </span>
            <span class="chat-row__line">
              <span class="chat-row__preview">
                <template v-if="c.draft"><span class="chat-row__draft">{{ t("chatList.draft") }}</span> {{ c.draft }}</template>
                <template v-else>{{ preview(c) }}</template>
              </span>
              <!-- The core counts no unread messages in groups yet: a mention shows on its own. -->
              <span v-if="c.mention" class="chat-row__count is-mention"><span class="chat-row__at" aria-hidden="true">@</span><span class="m3-visually-hidden">{{ t("chatList.mention") }}</span></span>
              <span v-else-if="c.unread" class="chat-row__count" :class="{ 'is-muted': c.muted }"
                ><span aria-hidden="true">{{ c.unread > 99 ? `${numberFormat(locale).format(99)}+` : numberFormat(locale).format(c.unread) }}</span><span class="m3-visually-hidden">{{ t("shell.conversation.unread", { count: String(c.unread) }) }}</span></span
              >
            </span>
          </span>
        </li>
      </ul>
      <div v-if="conversations.length" class="chat-list__foot">
        <Button v-if="archivedCount || showArchived" variant="text" :icon="archive" :aria-pressed="showArchived" @click="showArchived = !showArchived">
          {{ showArchived ? t("chatList.back") : t("chatList.archived", { count: String(archivedCount) }) }}
        </Button>
        <slot name="foot" />
      </div>
    </div>
    </template>
    <ActionMenu v-model:open="menuOpen" sheet :actions="menuActions" :label="t('chatList.actions')" @select="onMenu" />
  </div>
</template>

<style>
@layer components {
  .chat-list {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    color: var(--c-on-surface);
  }

  .chat-list__head {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    min-block-size: 56px;
    padding-inline: calc(20 * var(--u)) calc(12 * var(--u));
  }

  .chat-list__title {
    margin: 0;
    font-size: calc(28 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
  }

  .chat-list__tools {
    display: flex;
    align-items: center;
    margin-inline-start: auto;
  }

  .chat-list__network {
    display: flex;
    align-items: center;
    gap: var(--s-8);
    margin: calc(6 * var(--u)) calc(20 * var(--u));
    color: var(--c-on-surface-variant);
    font-size: calc(15 * var(--t));
    font-weight: var(--sheet-plain);
    --_icon: calc(20 * var(--t));
  }

  .chat-list__filters {
    display: flex;
    flex: none;
    gap: calc(4 * var(--u));
    margin-block: calc(-3 * var(--u)) calc(7 * var(--u));
    padding-inline: calc(16 * var(--u));
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chat-list__filter {
    display: grid;
    flex: none;
    place-items: center;
    min-block-size: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: color-mix(in srgb, var(--c-on-surface) 78%, transparent);
    font-family: inherit;
  }

  .chat-list__pill {
    position: relative;
    display: flex;
    align-items: center;
    gap: calc(8 * var(--u));
    min-block-size: 34px;
    padding-inline: calc(14 * var(--u));
    border-radius: calc(17 * var(--u));
    font-size: calc(14 * var(--t));
    font-weight: var(--sheet-plain);
    white-space: nowrap;
  }

  .chat-list__filter[aria-checked="true"] {
    color: var(--c-on-surface);
  }

  .chat-list__filter[aria-checked="true"] .chat-list__pill {
    background-color: color-mix(in srgb, var(--c-on-surface) 16%, transparent);
  }

  .chat-list__scroll {
    position: relative;
    flex: 1 1 auto;
    min-block-size: 0;
    padding: 0 0 calc(92 * var(--u)) calc(8 * var(--u));
    overflow: hidden auto;
    overscroll-behavior: contain;
  }

  .chat-list__rows {
    display: flex;
    flex-direction: column;
    gap: calc(4 * var(--u));
    margin: 0;
    padding: calc(2 * var(--u)) 0;
    list-style: none;
  }

  .chat-list__foot {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    margin-block-start: var(--s-8);
    padding-inline: calc(8 * var(--u));
  }

  /* Rows out of sight are neither laid out nor painted. */
  .chat-row {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    box-sizing: border-box;
    min-block-size: 70px;
    margin-inline-end: calc(8 * var(--u));
    padding: calc(9 * var(--u)) calc(16 * var(--u));
    border-radius: calc(20 * var(--u));
    content-visibility: auto;
    contain-intrinsic-block-size: auto 70px;
    touch-action: pan-y;
    user-select: none;
  }

  .chat-row__picture.avatar {
    --_size: 52px;
    --_type: calc(18.7 * var(--u));
  }

  .chat-row__picture.is-square {
    border-radius: var(--group-corner);
  }

  .chat-row__text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-inline-size: 0;
  }

  .chat-row__line {
    display: flex;
    align-items: center;
    gap: calc(4 * var(--u));
    min-block-size: calc(25 * var(--u));
  }

  .chat-row__name,
  .chat-row__preview {
    overflow: hidden;
    line-height: var(--sheet-line);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chat-row__name {
    min-inline-size: 0;
    font-size: calc(17 * var(--t));
    font-weight: var(--row-name);
  }

  .chat-row__preview {
    flex: 1 1 0;
    min-inline-size: 0;
    color: var(--_quiet, color-mix(in srgb, var(--c-on-surface) 78%, var(--c-surface)));
    font-size: calc(15 * var(--t));
    font-weight: var(--row-words);
  }

  .chat-row__mark {
    --_icon: calc(17 * var(--t));
  }

  .chat-row__mark.is-verified {
    color: var(--status-free);
  }

  .chat-row__mark.is-quiet {
    --_icon: calc(16 * var(--t));

    opacity: 0.78;
  }

  .chat-row__pin {
    display: contents;
  }

  .chat-row__time {
    flex: none;
    margin-inline-start: auto;
    padding-inline-start: calc(8 * var(--u));
    color: var(--_quiet, color-mix(in srgb, var(--c-on-surface) 78%, var(--c-surface)));
    font-size: calc(13 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--place-label);
    white-space: nowrap;
  }

  .chat-row__draft {
    color: var(--draft);
    font-weight: var(--sheet-plain);
  }

  .chat-row__count {
    display: grid;
    flex: none;
    place-items: center;
    box-sizing: border-box;
    min-inline-size: calc(24 * var(--t));
    block-size: calc(24 * var(--t));
    margin-inline-start: calc(6 * var(--u));
    padding-inline: calc(6 * var(--u));
    border-radius: calc(12 * var(--t));
    background-color: var(--sheet-ink);
    color: var(--_f, var(--sheet-on-ink));
    font-size: calc(14 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--sheet-bold);
  }

  .chat-row__count.is-mention {
    padding-inline: 0;
  }

  /* In SN Pro the "@" runs from 172 under the baseline to 719 over it, its line
     from 315 under to 985 over: the ink hangs 0.062em below the middle. The half
     pixel is the baseline's rounding at small sizes. */
  .chat-row__at {
    translate: 0 calc(-0.062em - 0.5px);
  }

  /* Muted: a number that calls nobody. */
  .chat-row__count.is-muted {
    padding-inline: 0;
    background: none;
    color: inherit;
  }

  /* On the colour of the chat every word takes its ink. */
  .chat-row[data-sheet] .is-verified {
    color: var(--_seal, inherit);
  }

  .chat-row[data-sheet] .chat-row__draft {
    color: var(--_draft, inherit);
  }

  .chat-row.is-unread .chat-row__name {
    font-weight: var(--sheet-bold);
  }

  .chat-row.is-unread .chat-row__preview,
  .chat-row.is-unread .chat-row__time {
    color: inherit;
    font-weight: var(--place-label);
  }

  .chat-row.is-unread .chat-row__time {
    font-weight: var(--sheet-plain);
  }

  .chat-row[data-sheet]:focus-visible {
    outline-color: var(--sheet-ink);
  }

  .chat-list__skeleton-row {
    display: block;
    block-size: 70px;
    margin: calc(2 * var(--u)) calc(8 * var(--u)) calc(4 * var(--u)) 0;
    border-radius: calc(20 * var(--u));
    background-color: var(--c-surface-container-high);
    opacity: 0.6;
  }

  .chat-list__none {
    padding: var(--s-24);
    color: var(--c-on-surface-variant);
    text-align: center;
  }

  @media (width < 600px) {
    .is-searching .chat-list__head {
      display: none;
    }

    .chat-row.is-active:where([data-sheet="chat"]:not(.is-unread)) {
      background: none;
      color: inherit;
      --_quiet: initial;
      --_seal: var(--status-free);
      --_draft: var(--draft);
    }
  }

  @media (width >= 600px) {
    .chat-list__me,
    .chat-list__find {
      display: none;
    }

    .chat-list__head {
      min-block-size: 48px;
      padding: calc(20 * var(--u)) calc(4 * var(--u)) calc(8 * var(--u)) calc(20 * var(--u));
    }

    .chat-list__title {
      font-size: calc(26 * var(--t));
    }

    .chat-list__filters {
      margin-block: calc(-7 * var(--u)) calc(7 * var(--u));
      padding-inline: calc(8 * var(--u));
    }

    .chat-list__scroll {
      padding-block-end: calc(16 * var(--u));
      scrollbar-width: none;
    }

    .chat-row {
      margin-inline-end: calc(16 * var(--u));
    }
  }

  /* The open row is the tab of its page: it runs into it, hollow above and below. */
  @media (width >= 840px) {
    .chat-row.is-active {
      z-index: 1;
      min-block-size: 74px;
      margin-block: calc(-2 * var(--u));
      margin-inline-end: 0;
      padding-inline-end: calc(24 * var(--u));
      border-start-end-radius: 0;
      border-end-end-radius: 0;
      content-visibility: visible;
    }

    .chat-row.is-active::before,
    .chat-row.is-active::after {
      position: absolute;
      inset-block-end: 100%;
      inset-inline-end: 0;
      inline-size: 12px;
      block-size: 12px;
      background: radial-gradient(circle at 0 0, transparent 12px, var(--_f) 12.5px);
      content: "";
    }

    .chat-row.is-active::after {
      inset-block: 100% auto;
      background: radial-gradient(circle at 0 100%, transparent 12px, var(--_f) 12.5px);
    }
  }
}
</style>
