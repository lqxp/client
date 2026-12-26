<script setup lang="ts">
/**
 * A public channel: the configuration's own (read-only for everyone) or one a
 * user created. The worker reads it over a connection of its own, paid with
 * one anonymous token and opened only while this screen is shown. Every post
 * shown is covered by a channel head signed by the server and cosigned by the
 * witnesses; a split view pauses the channel until the user acknowledges it.
 * In a user channel the owner and certified moderators post and remove posts
 * (the owner anyone's); everyone else reads.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { dateFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { arrowBack, deleteSymbol, groupAdd, key as keySymbol, link as linkSymbol, lock, moreVert, personRemove, verified, download } from "@/ui/icons/symbols";
import NoticeCard from "@/shell/NoticeCard.vue";
import ActionMenu from "@/features/chat/ActionMenu.vue";
import ComposerBar from "@/features/chat/ComposerBar.vue";
import type { MenuAction } from "@/features/chat/types";
import { channel } from "@/qxp2/store/channel";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { MAX_TEXT_BYTES, type ChannelPostView } from "@/qxp2/protocol";
import { channelErrorText, errorText } from "@/shell/errors";
import ChannelHealthBanner from "./ChannelHealthBanner.vue";
import ChannelHealthChip from "./ChannelHealthChip.vue";
import ChannelConfirmSheet from "./ChannelConfirmSheet.vue";
import ChannelKeySheet from "./ChannelKeySheet.vue";
import ChannelModeratorsSheet from "./ChannelModeratorsSheet.vue";
import ChannelRootKeySheet from "./ChannelRootKeySheet.vue";

/** `null`: the configuration's channel. */
const props = defineProps<{ channelId: string | null }>();
const emit = defineEmits<{ close: [] }>();
const { t, locale } = useI18n();

const DAY_MS = 86_400_000;
const status = channel.current;
const role = channel.role;
const error = ref("");
const acknowledging = ref(false);
const loadingOlder = ref(false);

const menuOpen = ref(false);
const moderatorsOpen = ref(false);
const keyOpen = ref(false);
const rootKeyOpen = ref(false);
const unfollowOpen = ref(false);
const retracting = ref<number | null>(null);
const postMenu = ref<number | null>(null);
const busy = ref(false);
const confirmError = ref("");
const draft = ref("");
const sending = ref(false);

const name = computed(() => status.value?.name || t("shell.channel.defaultName"));
const isOwner = computed(() => role.value === "owner");

const menuActions = computed<MenuAction[]>(() => {
  if (props.channelId === null) return [];
  return [
    { id: "link", label: t("shell.channel.copyLink"), icon: linkSymbol },
    ...(isOwner.value ? [{ id: "moderators", label: t("shell.channel.moderators"), icon: groupAdd }] : [{ id: "key", label: t("shell.channel.myKey"), icon: keySymbol }]),
    ...(isOwner.value ? [{ id: "root", label: t("shell.channel.saveKey"), icon: download }] : []),
    { id: "unfollow", label: t("shell.channel.unfollow"), icon: personRemove, danger: true, separated: true }
  ];
});

const retractAction = computed<MenuAction[]>(() => [{ id: "retract", label: t("shell.channel.retract"), icon: deleteSymbol, danger: true }]);

/** The owner removes any post; a moderator their own. */
function removable(post: ChannelPostView): boolean {
  if (post.removed || !channel.canPost.value) return false;
  return isOwner.value || post.mine;
}

function dayLabel(day: number): string {
  return dateFormat(locale.value, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day * DAY_MS));
}

function removedText(post: ChannelPostView): string {
  return post.removed === "owner" ? t("shell.channel.removedByOwner") : t("shell.channel.removedByModerator");
}

async function acknowledge(): Promise<void> {
  acknowledging.value = true;
  error.value = "";
  try {
    await channel.acknowledgeSplitView();
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    acknowledging.value = false;
  }
}

async function older(): Promise<void> {
  loadingOlder.value = true;
  try {
    await channel.loadOlder();
  } finally {
    loadingOlder.value = false;
  }
}

async function onMenu(id: string): Promise<void> {
  if (id === "moderators") moderatorsOpen.value = true;
  else if (id === "key") keyOpen.value = true;
  else if (id === "root") rootKeyOpen.value = true;
  else if (id === "unfollow") {
    confirmError.value = "";
    unfollowOpen.value = true;
  } else if (id === "link" && props.channelId !== null) {
    try {
      await navigator.clipboard.writeText(await channel.link(props.channelId));
      channel.notify(t("shell.channel.linkCopied"));
    } catch (err) {
      console.warn("copy refused", err);
      error.value = t("shell.channel.copyFailed");
    }
  }
}

function onPostMenu(index: number): void {
  confirmError.value = "";
  retracting.value = index;
}

async function send(text: string): Promise<void> {
  if (sending.value) return;
  sending.value = true;
  error.value = "";
  draft.value = "";
  try {
    await channel.post(text);
  } catch (err) {
    draft.value = text;
    error.value = channelErrorText(t, errorCode(err), "post");
  } finally {
    sending.value = false;
  }
}

async function retract(): Promise<void> {
  const index = retracting.value;
  if (index === null || busy.value) return;
  busy.value = true;
  confirmError.value = "";
  try {
    await channel.retract(index);
    retracting.value = null;
    channel.notify(t("shell.channel.retracted"));
  } catch (err) {
    confirmError.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

async function unfollow(): Promise<void> {
  if (props.channelId === null || busy.value) return;
  const account = shownAccount();
  busy.value = true;
  confirmError.value = "";
  try {
    await channel.close(account);
    await channel.unfollow(props.channelId, account);
    unfollowOpen.value = false;
    channel.notify(t("shell.channel.unfollowed", { name: name.value }));
    emit("close");
  } catch (err) {
    confirmError.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  channel.open(props.channelId).catch((err: unknown) => {
    error.value = errorText(t, errorCode(err));
  });
});

onBeforeUnmount(() => {
  channel.close().catch((err: unknown) => {
    // The worker stops reading with the next account change anyway.
    console.warn("channel close not sent", errorCode(err));
  });
});
</script>

<template>
  <section class="channel" data-sheet="still" :aria-label="name" data-channel>
    <header class="conversation-header">
      <IconButton class="conversation-header__back" :icon="arrowBack" :label="t('shell.back')" @click="emit('close')" />
      <div class="conversation-header__titles">
        <h2 class="conversation-header__title"><span class="conversation-header__name m3-ellipsis">{{ name }}</span></h2>
        <p class="conversation-header__status channel__chips">
          <span class="chat__chip" data-public-chip>{{ t("shell.channel.public") }}</span>
          <span v-if="role" class="chat__chip" data-channel-role>{{ t(isOwner ? "shell.channel.owner" : "shell.channel.moderator") }}</span>
          <ChannelHealthChip v-if="status" :health="status.health" />
        </p>
      </div>
      <div v-if="channelId !== null" class="channel__more">
        <IconButton :icon="moreVert" :label="t('shell.channel.more')" aria-haspopup="menu" :aria-expanded="menuOpen" data-channel-menu @click="menuOpen = !menuOpen" />
        <ActionMenu v-model:open="menuOpen" :actions="menuActions" :label="t('shell.channel.more')" @select="onMenu" />
      </div>
    </header>
    <div class="conversation-notices">
      <NoticeCard class="channel__notice" role="note" data-channel-public-notice>
        <p>{{ t("shell.channel.publicNotice") }}</p>
        <p>{{ t("shell.channel.anonymousRead") }}</p>
      </NoticeCard>
      <ChannelHealthBanner v-if="status" :health="status.health" :busy="acknowledging" @read-again="acknowledge" />
      <NoticeCard v-if="error" tone="alarm" role="alert">{{ error }}</NoticeCard>
      <NoticeCard v-else-if="channel.state.error" tone="alarm" role="alert" data-channel-error>{{ errorText(t, channel.state.error) }}</NoticeCard>
      <p v-if="status?.description" class="channel__description">{{ status.description }}</p>
    </div>

    <div class="feed m3-ring-in" role="log" aria-live="polite" aria-relevant="additions" :aria-label="t('shell.channel.posts', { name })" tabindex="0">
      <Button v-if="channel.hasOlder.value" class="feed__older" variant="tonal" :disabled="loadingOlder" @click="older">{{ t("shell.channel.older") }}</Button>
      <p v-if="!channel.state.posts.length" class="feed__empty">{{ t("shell.channel.empty") }}</p>
      <article v-for="post in channel.state.posts" :key="post.index" class="run msg channel-post" data-sheet="still" :data-channel-post="post.index" :aria-label="t('shell.channel.postFrom', { name: post.author, day: dayLabel(post.day) })">
        <div class="bubble bubble--tail">
          <div class="bubble__author">
            <span class="bubble__author-name">{{ post.author }}</span>
            <span class="chat__chip channel__moderator" data-moderator-badge>{{ t("shell.channel.moderator") }}</span>
            <span v-if="removable(post)" class="channel__more channel-post__more">
              <IconButton :icon="moreVert" :label="t('shell.channel.postMore')" aria-haspopup="menu" :aria-expanded="postMenu === post.index" data-post-menu @click="postMenu = postMenu === post.index ? null : post.index" />
              <ActionMenu :open="postMenu === post.index" :actions="retractAction" :label="t('shell.channel.postMore')" @update:open="(open: boolean) => (postMenu = open ? post.index : null)" @select="onPostMenu(post.index)" />
            </span>
          </div>
          <p v-if="post.replyTo !== undefined" class="reply-card is-missing">{{ t("shell.channel.inReply") }}</p>
          <p v-if="post.removed" class="bubble__text bubble--deleted">{{ removedText(post) }}</p>
          <p v-else class="bubble__text">{{ post.text }}</p>
          <footer class="bubble__meta">
            <time :datetime="new Date(post.day * DAY_MS).toISOString().slice(0, 10)">{{ dayLabel(post.day) }}</time>
            <MaterialSymbol class="m3-icon" :icon="verified" filled />
            <span data-post-verified>{{ t("shell.channel.verified") }}</span>
          </footer>
        </div>
      </article>
    </div>
    <ComposerBar
      v-if="channel.canPost.value"
      v-model="draft"
      :max-bytes="MAX_TEXT_BYTES"
      :busy="sending"
      @send="send"
      :label="t('shell.channel.composer', { name })"
      :placeholder="t('shell.channel.composerPlaceholder')"
    />
    <p v-else class="channel__readonly" role="status" data-channel-readonly><MaterialSymbol class="m3-icon" :icon="lock" />{{ t(channelId === null ? "shell.channel.readOnly" : "shell.channel.readOnlyUser") }}</p>
    <ChannelModeratorsSheet :open="moderatorsOpen" @close="moderatorsOpen = false" />
    <ChannelKeySheet v-if="channelId !== null" :open="keyOpen" :channel-id="channelId" @close="keyOpen = false" />
    <ChannelRootKeySheet :open="rootKeyOpen" :name="name" @close="rootKeyOpen = false" />
    <ChannelConfirmSheet
      :open="unfollowOpen"
      :title="t('shell.channel.unfollow')"
      :text="isOwner ? `${t('shell.channel.unfollowConfirm', { name })} ${t('shell.channel.unfollowOwner')}` : t('shell.channel.unfollowConfirm', { name })"
      :yes="t('shell.channel.unfollowYes')"
      :busy="busy"
      :error="confirmError"
      @close="unfollowOpen = false"
      @confirm="unfollow"
    />
    <ChannelConfirmSheet
      :open="retracting !== null"
      :title="t('shell.channel.retract')"
      :text="t('shell.channel.retractConfirm')"
      :yes="t('shell.channel.retractYes')"
      :busy="busy"
      :error="confirmError"
      @close="retracting = null"
      @confirm="retract"
    />
  </section>
</template>

<style>
@layer components {
  .channel {
    display: flex;
    flex-direction: column;
    block-size: 100%;
    min-block-size: 0;
  }

  .channel .feed {
    padding-block-end: calc(18 * var(--u));
    border-radius: calc(20 * var(--u));
    background-color: var(--c-surface);
    color: var(--c-on-surface);
  }

  @media (width >= 840px) {
    .channel .feed {
      margin-inline: calc(12 * var(--u));
    }
  }

  .channel__description {
    margin: 0;
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
  }

  .channel__moderator {
    margin-inline-start: var(--s-4);
  }

  .channel__chips {
    flex-wrap: wrap;
    gap: var(--s-4);
  }

  .channel__more {
    position: relative;
    margin-inline-start: auto;
  }


  .channel__readonly {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--s-4);
    margin: var(--s-8) var(--s-12) var(--s-12);
    padding: var(--s-12);
    border-radius: var(--r-full);
    background-color: var(--c-surface-container);
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
    --_icon: var(--t-body-large-size);
  }
}
</style>
