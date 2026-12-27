<script setup lang="ts">
/**
 * The open conversation's header, 72 px, on the page's own colour: the
 * picture (opens the profile), the name (opens the chat's info) with a tick
 * once checked, one line with the trust and any mode in force, then search,
 * voice and video call. Under large text the name goes below the icons.
 * `bare`: the page shows the picture itself (no message yet).
 */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeMark from "@/ui/BadgeMark.vue";
import Chip from "@/ui/m3/Chip.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { arrowBack, block, call, personAdd, schedule, search, timer, verifiedUser, videocam, warning } from "@/ui/icons/symbols";
import type { Accent, HeaderTrust } from "@/features/chat/types";

const props = withDefaults(
  defineProps<{
    name: string;
    avatarSrc: string;
    accent: Accent;
    trust: HeaderTrust;
    /** How long messages stay ("1 week"), or "". */
    mode?: string;
    /** A plain line before the mode ("3 members" in a group), or "". */
    status?: string;
    /** People waiting to join: takes the place of `status`. */
    waiting?: number;
    badges?: readonly string[];
    calls?: boolean;
    searchable?: boolean;
    infoOpen?: boolean;
    square?: boolean;
    bare?: boolean;
    /** The key changed and the page has no button for it: a chip here. */
    checkable?: boolean;
  }>(),
  { mode: "", status: "", waiting: 0, badges: () => [], calls: false, searchable: false, infoOpen: false, square: false, bare: false, checkable: false }
);
const emit = defineEmits<{ back: []; profile: []; search: []; voice: []; video: []; info: []; check: [] }>();
const { t } = useI18n();
</script>

<template>
  <header class="conversation-header" :class="{ 'is-bare': bare }">
    <IconButton class="conversation-header__back" :icon="arrowBack" :label="t('shell.back')" @click="emit('back')" />
    <button v-if="!bare" type="button" class="conversation-header__who m3-interactive m3-ring" :aria-label="t('members.openProfile', { username: props.name })" @click="emit('profile')">
      <Avatar :name="props.name" :src="props.avatarSrc" :accent="props.accent" :square="props.square" size="md" />
    </button>
    <div class="conversation-header__titles">
      <h2 class="conversation-header__title">
        <span class="conversation-header__name">{{ props.name }}</span>
        <MaterialSymbol v-if="trust === 'verified'" class="m3-icon conversation-header__tick" :icon="verifiedUser" />
        <BadgeMark v-for="badge in props.badges.slice(0, 2)" :key="badge" :badge="badge" small />
      </h2>
      <p class="conversation-header__status">
        <span v-if="trust === 'blocked'" class="conversation-header__state"><MaterialSymbol small class="m3-icon" :icon="block" /><span data-contact-blocked>{{ t("shell.contact.blockedBadge") }}</span></span>
        <span v-else-if="trust === 'verified'" class="conversation-header__state">{{ t("qxp2.verified") }}</span>
        <span v-else-if="trust === 'keyChanged' || trust === 'checkFailed'" class="conversation-header__state" data-contact-unverified><MaterialSymbol small class="m3-icon" :icon="warning" />{{ t(`conversation.${trust}`) }}</span>
        <span v-else-if="trust === 'awaiting'" class="conversation-header__state"><MaterialSymbol small class="m3-icon" :icon="schedule" />{{ t("qxp2.awaiting") }}</span>
        <span v-if="waiting" class="conversation-header__state" data-header-waiting><MaterialSymbol small class="m3-icon" :icon="personAdd" />{{ t("groups.page.waiting", { count: String(waiting) }) }}</span>
        <span v-else-if="status" class="conversation-header__state" data-header-status>{{ status }}</span>
        <span v-if="mode" class="conversation-header__state" :title="t('conversation.disappear', { timer: mode })"><MaterialSymbol small class="m3-icon" :icon="timer" /><span class="m3-visually-hidden">{{ t("conversation.disappear", { timer: mode }) }}</span><span aria-hidden="true">{{ mode }}</span></span>
      </p>
      <!-- Over the name and its line, which stay a heading and a text of their own. -->
      <button type="button" class="conversation-header__info m3-interactive m3-ring" :class="{ 'conversation-header__who': bare }" :aria-label="t('conversation.info')" :aria-expanded="infoOpen" @click="emit('info')"></button>
      <Chip v-if="checkable" class="conversation-header__check" @click="emit('check')">{{ t("conversation.check") }}</Chip>
    </div>
    <div class="conversation-header__actions">
      <IconButton v-if="searchable" class="conversation-header__wide" :icon="search" :label="t('conversation.search')" @click="emit('search')" />
      <template v-if="calls">
        <IconButton :icon="call" :label="t('call.voice')" data-call-start="voice" @click="emit('voice')" />
        <IconButton :icon="videocam" :label="t('call.video')" data-call-start="video" @click="emit('video')" />
      </template>
    </div>
  </header>
</template>

<style>
@layer components {
  .conversation-header {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    min-block-size: var(--chat-header);
    padding-inline: calc(4 * var(--u)) calc(6 * var(--u));
    container-type: inline-size;
    font-family: var(--font);
    --_icon: 24px;
  }

  .conversation-header .m3-icon-button {
    --_fg: inherit;
  }

  .conversation-header .m3-icon-button__container {
    color: inherit;
  }

  .conversation-header .m3-icon-button,
  .conversation-header__info,
  .conversation-header__who {
    color: inherit;
  }

  .conversation-header .m3-interactive:focus-visible,
  :where(.conversation-header) .m3-interactive:focus-visible .m3-ring {
    outline-color: currentColor;
  }

  .conversation-header__who {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 48px;
    block-size: 48px;
    padding: 0;
    border: 0;
    border-radius: calc(24 * var(--u));
    background: none;
  }

  .conversation-header__who .avatar {
    --_size: 42px;
  }

  .conversation-header__who .avatar.is-square {
    border-radius: var(--group-corner);
  }

  .conversation-header__titles {
    position: relative;
    display: flex;
    flex: 1 1 0;
    flex-wrap: wrap;
    align-items: center;
    column-gap: calc(12 * var(--u));
    min-inline-size: 0;
    margin-inline-start: calc(9 * var(--u));
  }

  .conversation-header.is-bare .conversation-header__titles {
    margin-inline-start: 0;
  }

  .conversation-header__title {
    display: flex;
    flex: 1 1 100%;
    align-items: center;
    gap: calc(5 * var(--u));
    min-inline-size: 0;
    margin: 0;
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: calc(23 * var(--t));
    --_icon: calc(18 * var(--t));
  }

  .conversation-header__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .conversation-header__tick {
    flex: none;
  }

  .conversation-header__status {
    display: flex;
    align-items: center;
    gap: calc(10 * var(--u));
    min-inline-size: 0;
    margin: 0;
    overflow: hidden;
    color: var(--_quiet, var(--c-on-surface-variant));
    font-size: calc(13 * var(--t));
    font-weight: var(--w-550);
    line-height: calc(20 * var(--t));
    white-space: nowrap;
    --_icon: calc(16 * var(--t));
  }

  .conversation-header__state {
    display: inline-flex;
    align-items: center;
    gap: calc(4 * var(--u));
  }

  .conversation-header__state:last-child {
    min-inline-size: 0;
  }

  .conversation-header__state > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .conversation-header__info {
    position: absolute;
    inset: -4px;
    inline-size: auto;
    block-size: auto;
    padding: 0;
    border: 0;
    border-radius: calc(12 * var(--u));
    background: none;
  }

  .conversation-header__check {
    position: relative;
  }

  .conversation-header__actions {
    display: flex;
    align-items: center;
    margin-inline-start: auto;
  }

  /* On a phone a long name takes two lines, in the height the head has. Before the large-text rule, which wins. */
  @media (width < 600px) {
    .conversation-header__name {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow-wrap: anywhere;
      white-space: normal;
    }

    .conversation-header__wide {
      display: none;
    }
  }

  /* Large text: the name on a line of its own, under the icons. */
  @container (width < 18.7rem) {
    .conversation-header__titles,
    .conversation-header.is-bare .conversation-header__titles {
      flex: 1 1 100%;
      order: 1;
      margin: 0 calc(16 * var(--u)) calc(10 * var(--u));
    }

    /* One line on the whole width: more would make the head taller than half a phone. */
    .conversation-header__name {
      display: block;
      white-space: nowrap;
    }

    .conversation-header__status {
      flex-wrap: wrap;
      white-space: normal;
    }
  }

  @media (width >= 840px) {
    .conversation-header {
      padding-inline-start: calc(13 * var(--u));
    }

    .conversation-header.is-bare {
      padding-inline-start: calc(20 * var(--u));
    }

    .conversation-header__back {
      display: none;
    }
  }

}
</style>
