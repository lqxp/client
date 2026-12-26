<script setup lang="ts">
/**
 * A contact's profile: the banner behind them, their photo, the name and the
 * status, then the description in plain text, then blocks (activity, links,
 * bot commands, how sure we are of their key), and one row of actions:
 * Message, Call, then the rest in the ⋯ menu. Everything comes from a `ProfileView`; the description is the owner's
 * markdown, rendered only through the escaping renderer. No presence, no
 * artwork fetched. ProfileLayer shows it in a bottom sheet, where the banner
 * reaches the edges and the close button floats on it.
 */
import { computed, ref, useTemplateRef } from "vue";
import { useNow } from "@/composables/useNow";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeMark from "@/ui/BadgeMark.vue";
import BadgeList from "@/ui/BadgeList.vue";
import { botBadges } from "@/features/bots/types";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import Menu from "@/ui/m3/Menu.vue";
import MenuItem from "@/ui/m3/MenuItem.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { call, chat, groupAdd, moreHoriz, verifiedUser, videocam, notVerified, warning } from "@/ui/icons/symbols";
import { profileHtml } from "@/ui/safeHtml";
import { formatElapsed } from "@/utils/activity";
import type { ProfileView } from "@/features/profile/types";
import ProfilePile from "./ProfilePile.vue";
import { tones } from "./tones";
import { useHue } from "./useHue";
import StatusTab from "./StatusTab.vue";
import type { BlockId, ProfileBlocks } from "./blocks";
import { accentHex, nameFit } from "@/features/profile/profileDraft";
import { v1Scope } from "@/config/v1Scope";
import "./profileTalk.css";

const props = withDefaults(defineProps<{ profile: ProfileView; self?: boolean; calls?: boolean }>(), { self: false, calls: false });
const emit = defineEmits<{ message: []; call: []; video: []; safety: []; addBot: []; voice: [action: "record" | "stop" | "play" | "pause"]; order: [ids: BlockId[]] }>();
const { t } = useI18n();

const BADGES_SHOWN = 2;
const moreOpen = ref(false);
// A bot's marks are spelled out under its name instead.
const badges = computed(() => {
  if (!v1Scope.accountBadges) return [];
  return props.profile.bot ? props.profile.badges.filter((b) => b !== "bot" && b !== "bot_certified") : props.profile.badges;
});
/** The status tab wears the first sheet's tone, the profile's own colour. */
const tint = useTemplateRef<HTMLElement>("tint");
const colour = computed(() => (props.profile.colour === undefined ? props.profile.accent : accentHex(props.profile.colour)));
const { hue, theme } = useHue(tint, () => colour.value);
const tab = computed(() => tones(hue.value, theme.value, 1)[0]!);
const look = computed(() => ({
  "--_sheet": tab.value.fill,
  "--_sheet-ink": tab.value.ink,
  "--_fit": nameFit(props.profile.displayName),
  ...(props.profile.colour === undefined ? {} : { "--_accent": accentHex(props.profile.colour) }),
}));
const descriptionHtml = computed(() => profileHtml(props.profile.description));
const blocks = computed<ProfileBlocks>(() => ({
  ...props.profile.more,
  links: props.profile.links,
  badges: badges.value,
  commands: props.profile.bot?.commands ?? [],
}));
const keySign = computed(() => (props.profile.verified ? verifiedUser : props.profile.alarm ? warning : notVerified));
const activity = computed(() => props.profile.activity);
const activityHeader = computed(() => {
  switch (activity.value?.kind) {
    case "game":
      return t("activity.playing");
    case "media":
      return t("activity.listening");
    case "call":
      return t("activity.inCall");
    default:
      return t("activity.using");
  }
});

const now = useNow(() => activity.value?.startedAt !== undefined);
</script>

<template>
  <article class="profile-card pf" :class="`avatar--${profile.accent}`" :style="look" :aria-label="t('members.openProfile', { username: profile.displayName })">
    <div class="profile-card__banner">
      <template v-if="profile.bannerSrc"><img v-for="n in 2" :key="n" :src="profile.bannerSrc" alt="" /></template>
    </div>
    <div class="pf__top">
      <span class="profile-card__avatar pf__photo"><Avatar :name="profile.displayName || '?'" :src="profile.avatarSrc" :accent="profile.accent" size="xl" /></span>
      <div class="pf__say">
        <div ref="tint" class="pf__lead"><StatusTab :kind="profile.status ?? (profile.customStatus ? 'online' : 'none')" :text="profile.customStatus" /></div>
        <h2 class="profile-card__name">
          <span class="profile-card__name-text" dir="auto">{{ profile.displayName || t("qxp2.unnamed") }}</span>
          <span v-if="badges.length" class="profile-card__badges">
            <BadgeMark v-for="badge in badges.slice(0, BADGES_SHOWN)" :key="badge" :badge="badge" />
            <span v-if="badges.length > BADGES_SHOWN" class="profile-card__more">+{{ badges.length - BADGES_SHOWN }}</span>
          </span>
        </h2>
        <BadgeList v-if="profile.bot" :badges="botBadges(profile.badges.includes('bot_certified'))" :label="t('bots.kind')" />
        <p v-if="profile.pronouns || props.self" class="pf__sub">
          <bdi v-if="profile.pronouns">{{ profile.pronouns }}</bdi>
          <span v-if="props.self">{{ t("members.you") }}</span>
        </p>
      </div>
    </div>
    <div v-if="profile.description" v-safe-html="descriptionHtml" class="profile-card__description pf__about markdown" dir="auto"></div>
    <p v-if="activity" class="pf__row" role="status">
      {{ [activityHeader, activity.name, activity.details, formatElapsed(activity.startedAt, now)].filter(Boolean).join(" · ") }}
    </p>
    <ProfilePile :blocks="blocks" :colour="colour" @voice="emit('voice', $event)" />
    <!-- The key is checked here, at the bottom: never one of the blocks. -->
    <div v-if="!props.self" class="profile-card__verify pf__row" :class="{ 'is-verified': profile.verified }">
      <MaterialSymbol class="m3-icon" :icon="keySign" :filled="profile.verified" />
      <span class="profile-card__verify-text">{{ profile.verified ? t("qxp2.verified") : t(`conversation.${profile.alarm ?? "notVerified"}`) }}</span>
      <Button variant="tonal" size="xs" @click="emit('safety')">{{ profile.verified ? t("profile.compare") : t("profile.verify") }}</Button>
    </div>
    <div v-if="!props.self" class="profile-card__actions">
      <Button variant="filled" size="m" :icon="chat" @click="emit('message')">{{ t("profile.message") }}</Button>
      <IconButton v-if="profile.bot" variant="tonal" size="m" :icon="groupAdd" :label="t('bots.profile.add')" @click="emit('addBot')" />
      <IconButton v-if="props.calls" variant="tonal" size="m" :icon="call" :label="t('profile.call')" @click="emit('call')" />
      <span class="profile-card__more">
        <IconButton variant="tonal" size="m" :icon="moreHoriz" :label="t('call.more')" aria-haspopup="menu" :aria-expanded="moreOpen" @click="moreOpen = !moreOpen" />
        <Menu v-model:open="moreOpen" :label="t('call.more')">
          <MenuItem v-if="props.calls" :icon="videocam" @select="emit('video')">{{ t("call.video") }}</MenuItem>
          <MenuItem :icon="keySign" @select="emit('safety')">{{ profile.verified ? t("profile.compare") : t("profile.verify") }}</MenuItem>
        </Menu>
      </span>
    </div>
  </article>
</template>

<style>
@layer components {
  /* In the sheet the banner reaches the edges; the handle and the cross float on it. */
  .m3-sheet:has(.profile-card) {
    overflow: hidden;
  }

  .m3-sheet:has(.profile-card) .m3-sheet__handle {
    position: absolute;
    inset: 0 0 auto;
    z-index: 1;
    margin-inline: auto;
  }

  .m3-sheet:has(.profile-card) .m3-sheet__head {
    inset-block-start: var(--s-12);
    inset-inline-end: var(--s-12);
  }

  /* The grip keeps an edge of its own on any picture. */
  .m3-sheet:has(.profile-card) .m3-sheet__grip {
    box-shadow: 0 0 0 var(--s-2) var(--c-surface-container-low);
  }

  .profile-card {
    --_edge: var(--dialog-pad);

    padding-block-end: var(--s-8);
  }

  .profile-card .profile-card__banner {
    margin-inline: calc(-1 * var(--dialog-pad));
  }

  /* A picture keeps its own shape, 2:1 (an older crop) at the tallest. */
  .profile-card .profile-card__banner > img {
    min-block-size: var(--s-64);
    max-block-size: 50cqi;
  }

  /* No picture: a calm tone of the profile's colour. */
  .profile-card .profile-card__banner:not(:has(img)) {
    block-size: calc(2 * var(--s-64));
    background-color: color-mix(in srgb, var(--_accent, var(--_bg)) 50%, var(--c-surface-container-low));
  }

  /* A long status must not run under the close button. */
  .profile-card .pf__lead {
    padding-inline-end: var(--s-40);
  }

  .profile-card__name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8);
  }

  /* The only place the name is written: whole, however long. */
  .profile-card__name-text {
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  /* The marks stay together: a count never drops to a line of its own. */
  .profile-card__badges {
    display: inline-flex;
    align-items: center;
    gap: var(--s-8);
    /* A mark reaches 4 px past its drawing (its target): on a line of its own it stays level with the name. */
    padding-inline: var(--s-4);
  }

  .profile-card__more {
    position: relative;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .profile-card__more > .m3-menu {
    inset-inline: auto 0;
  }

  .profile-card__description > p {
    margin: 0;
  }

  .profile-card__link > a {
    min-inline-size: 0;
    color: inherit;
  }

  .profile-card__verify.is-verified > .m3-icon {
    color: var(--c-success);
  }

  .profile-card__verify-text {
    flex: 1 1 auto;
  }

  .profile-card__actions {
    display: flex;
    gap: var(--s-8);
  }

  .profile-card__actions > .m3-button--filled {
    flex: 1 1 auto;
  }
}
</style>
