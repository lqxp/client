<script setup lang="ts">
/**
 * An open group: its messages with their authors, the composer with
 * mentions and polls. The group's own page (GroupPage.vue) opens over it. Members reply, react, and edit or delete their own messages
 * as in a one-to-one chat (`messageChanges`); a moderator's delete of
 * another's message is the registry's action.
 *
 * One instance per group (the parent keys it): what it does goes to the group
 * it was made for, and what is under way there (chatWork.ts) waits for it.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { shownAccount, shownChat } from "@/qxp2/store/shown";
import { errorText } from "@/shell/errors";
import { conversations } from "@/qxp2/store/conversations";
import { groups } from "@/qxp2/store/groups";
import { choiceBits, powersOf } from "@/qxp2/store/groupRules";
import { messageId } from "@/qxp2/decode";
import { MAX_TEXT_BYTES } from "@/qxp2/protocol";
import { featureRegistry } from "@/features";
import { accentFor, NO_MESSAGE_ACTIONS, type MenuAction, type MessageView, type TrayItem } from "@/features/chat/types";
import { calls } from "@/features/calls/callStore";
import ConversationHeader from "@/features/chat/ConversationHeader.vue";
import NetworkStatus from "@/shell/NetworkStatus.vue";
import MessageList from "@/features/chat/MessageList.vue";
import ComposerBar from "@/features/chat/ComposerBar.vue";
import MessageInfo from "@/features/chat/MessageInfo.vue";
import { DIRECT_MESSAGE_ACTIONS } from "@/features/chat/messageActions";
import { messageChanges } from "@/features/chat/messageChanges";
import EditHistoryDialog from "@/shell/EditHistoryDialog.vue";
import PinnedBar from "@/features/pin/PinnedBar.vue";
import { jumpToPin } from "@/features/pin/jump";
import { infoFor } from "@/features/receipts/intent";
import NoticeCard from "@/shell/NoticeCard.vue";
import GroupNotice from "@/features/rooms/GroupNotice.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import SearchJump from "@/features/search/SearchJump.vue";
import { openFind } from "@/features/search/find";
import Button from "@/ui/m3/Button.vue";
import type { GroupSubject } from "./groupPage";
import PollComposer from "./PollComposer.vue";
import MentionPicker from "./MentionPicker.vue";
import { insertMention, mentionAt, mentionsKept, type MentionPick } from "./mentions";
import { workField, workOf, type ChatWork } from "@/features/chat/chatWork";
import { sendQueue } from "@/shell/sendDraft";

defineProps<{ /** The group's page is over the conversation. */ infoOpen?: boolean; /** A hit of the search is being read on a phone. */ jumping?: boolean }>();
const emit = defineEmits<{ back: []; openThread: [messageId: string]; /** Opens the group's page, at its lines or at a subject. */ page: [at: GroupSubject | null] }>();
const { t } = useI18n();

const chat = conversations.activeGroup.value?.conversation ?? null;
const group = computed(() => (chat ? groups.groupOf(chat) : null));
const id = computed(() => (group.value ? chat : null));
const detail = computed(() => (id.value ? groups.state.detail[id.value] : undefined));
const powers = computed(() => (group.value ? powersOf(group.value) : null));
const title = computed(() => group.value?.name || t("qxp2.unnamed"));
const status = computed(() => (group.value ? t("groups.members.count", { count: String(group.value.members) }) : ""));
/** How many wait for our answer. */
const waiting = computed(() => (powers.value?.managePolicy && !group.value?.removed ? (detail.value?.requests.length ?? 0) : 0));
const mode = computed(() => {
  const timer = group.value?.timer ?? "off";
  return timer === "off" ? "" : t(`shell.privacy.timer.${timer}`);
});
const disabledReason = computed(() => {
  const g = group.value;
  if (!g) return "";
  if (g.removed) return t("groups.composer.removed");
  if (g.locked && !g.ownRole) return t("groups.composer.locked");
  return "";
});

const draft = workField(() => chat, "draft");
const composing = workField(() => chat, "composing");
const caret = ref(0);
const picked = workField(() => chat, "picked");
const everyone = workField(() => chat, "everyone");
const sendError = workField(() => chat, "error");
/** What ComposerBar exposes. */
const composer = ref<{ replaceText: (text: string, at: number) => void } | null>(null);
const picker = ref<InstanceType<typeof MentionPicker> | null>(null);
const dismissedAt = ref<number | null>(null);
const query = computed(() => {
  const at = mentionAt(draft.value, caret.value);
  return at && at.start !== dismissedAt.value ? at : null;
});
const changes = messageChanges(draft, composing, sendError, t);
const canChange = computed(() => !disabledReason.value);
const suggest = computed(() => (query.value && picker.value ? { onKey: picker.value.onKey, listId: picker.value.listId, activeId: picker.value.activeId } : null));

function pick(choice: MentionPick): void {
  const at = query.value;
  if (!at) return;
  const name = choice.kind === "member" ? (choice.member.displayName ?? "") : t("groups.mention.everyoneWord");
  if (choice.kind === "member") picked.value = [...picked.value, choice.member];
  else everyone.value = true;
  const next = insertMention(draft.value, at, name);
  composer.value?.replaceText(next.text, next.caret);
}

const sends = sendQueue<ChatWork>((err, work) => (work.error = errorText(t, errorCode(err))));

function send(text: string): void {
  const to = id.value;
  if (!to) return;
  const account = shownAccount();
  const shown = shownChat();
  const work = workOf(to);
  sendError.value = "";
  const named = picked.value;
  const mentions = mentionsKept(text, named);
  const all = everyone.value && text.includes(`@${t("groups.mention.everyoneWord")}`);
  const target = composing.value;
  const queued = sends.push(
    work,
    text,
    () => (target?.kind === "edit" ? conversations.edit(to, target.messageId, text, account, shown) : conversations.send(to, text, target?.messageId ?? null, mentions, all, false, account, shown)),
    (alone) => {
      if (alone) work.composing = target;
      work.picked = [...named, ...work.picked];
      work.everyone ||= all;
    }
  );
  if (!queued) return;
  draft.value = "";
  composing.value = null;
  picked.value = [];
  everyone.value = false;
}

const ctx = (message: MessageView) => ({ conversationId: id.value ?? "", group: group.value, message });
function extraActions(message: MessageView): MenuAction[] {
  return featureRegistry.messageActions
    .filter((a) => a.available(ctx(message)))
    .map((a) => ({ id: a.id, label: t(a.labelKey), icon: a.icon, ...(a.id === "moderatorDelete" ? { danger: true, separated: true } : {}) }));
}

const messageList = ref<InstanceType<typeof MessageList> | null>(null);
async function jumpToPinned(target: string): Promise<void> {
  if (!(await jumpToPin(messageList.value, target, conversations.loadOlder))) sendError.value = t("pins.gone");
}

async function onAction(messageIdText: string, action: string): Promise<void> {
  const message = conversations.activeMessages.value.find((m) => m.id === messageIdText);
  if (!message) return;
  if (action === "info") {
    infoFor.value = messageIdText;
    return;
  }
  if (action === "edit") return changes.startEdit(messageIdText);
  if (action === "delete") {
    changes.deleting.value = messageIdText;
    return;
  }
  if (action === "copy" && message.body.kind === "text") {
    await navigator.clipboard.writeText(message.body.text).catch((err: unknown) => console.warn("copy refused", err));
    return;
  }
  const entry = featureRegistry.messageActions.find((a) => a.id === action);
  try {
    await entry?.run(ctx(message));
  } catch (err) {
    sendError.value = errorText(t, errorCode(err));
  }
}

const tray = computed<TrayItem[]>(() =>
  featureRegistry.composerTray.filter((item) => item.available({ conversationId: id.value ?? "", group: group.value })).map((item) => ({ id: item.id, label: t(item.labelKey), icon: item.icon, group: "interactive" }))
);
function onTray(itemId: string): void {
  const item = featureRegistry.composerTray.find((i) => i.id === itemId);
  void item?.run({ conversationId: id.value ?? "", group: group.value });
}

async function vote(messageIdText: string, options: number[]): Promise<void> {
  if (!id.value) return;
  sendError.value = "";
  try {
    await groups.vote(id.value, messageId(messageIdText), choiceBits(options));
  } catch (err) {
    sendError.value = errorText(t, errorCode(err));
  }
}

const deleting = workField(() => chat, "moderating");
const deleteBusy = ref(false);
async function confirmDelete(): Promise<void> {
  const target = deleting.value;
  if (!id.value || !target) return;
  const account = shownAccount();
  deleteBusy.value = true;
  try {
    await groups.change(id.value, { kind: "delete", targets: [messageId(target)] }, account);
    await conversations.reload(id.value, account);
  } catch (err) {
    sendError.value = errorText(t, errorCode(err));
  } finally {
    deleteBusy.value = false;
    deleting.value = null;
  }
}

</script>

<template>
  <template v-if="group && id">
    <ConversationHeader :name="title" :avatar-src="id ? groups.imageOf(id) : ''" :accent="accentFor(id)" trust="unverified" square :bare="conversations.activeLoaded.value && !conversations.activeMessages.value.length" :mode="mode" :status="status" :waiting="waiting" :info-open="Boolean(infoOpen)" :calls="!group.removed" searchable data-group-header @search="openFind(id)" @voice="calls.request(id, false)" @video="calls.request(id, true)" @back="emit('back')" @profile="emit('page', waiting ? 'requests' : null)" @info="emit('page', null)" />
    <div class="conversation-notices">
      <NoticeCard v-if="sendError" tone="alarm" role="alert">{{ sendError }}</NoticeCard>
      <GroupNotice :needs-update="group.needsUpdate" :behind="group.behind" />
    </div>
    <PinnedBar :conversation="id" @jump="jumpToPinned" />
    <MessageList
      ref="messageList"
      :key="id"
      :messages="conversations.activeMessages.value"
      :loaded="conversations.activeLoaded.value"
      :label="t('shell.conversation.with', { name: title })"
      :load-older="conversations.activeHasOlder.value ? conversations.loadOlder : null"
      :actions="canChange ? DIRECT_MESSAGE_ACTIONS : NO_MESSAGE_ACTIONS"
      :extra-actions="extraActions"
      :unread="conversations.summaries.value.find((c) => c.id === id)?.unread ?? 0"
      :intro="t('conversation.introServer')"
      :face="{ name: title, src: groups.imageOf(id), accent: accentFor(id), square: true }"
      @action="onAction"
      @reply="changes.startReply"
      @open-thread="emit('openThread', $event)"
      @react="changes.react"
      @history="changes.showHistory"
      @seen-by="infoFor = $event"
      @vote="vote"
    />
    <MessageInfo :message="infoFor ? (conversations.activeMessages.value.find((m) => m.id === infoFor) ?? null) : null" :conversation="id" @close="infoFor = null" />
    <NetworkStatus line />
    <SearchJump v-if="jumping" />
    <ComposerBar
      v-else
      ref="composer"
      v-model="draft"
      :max-bytes="MAX_TEXT_BYTES"
      :disabled-reason="disabledReason"
      :label="t('shell.conversation.composer', { name: title })"
      :placeholder="t('conversation.placeholderShort')"
      :context="changes.context.value"
      :tray="tray"
      :suggest="suggest"
      @caret="(at: number) => (caret = at)"
      @send="send"
      @cancel-context="changes.cancel"
      @tray="onTray"
    >
      <template #suggest>
        <MentionPicker
          v-if="query && detail"
          ref="picker"
          :members="detail.members.map((member) => ({ ...member, leaves: [...member.leaves] }))"
          :query="query.query"
          :everyone-allowed="powers?.mentionEveryone ?? false"
          :mentioned="picked.length"
          @pick="pick"
          @dismiss="dismissedAt = query.start"
        />
      </template>
    </ComposerBar>
    <EditHistoryDialog :open="changes.history.value.open" :versions="changes.history.value.versions" :error="changes.history.value.error" @close="changes.history.value.open = false" />
    <Sheet :open="changes.deleting.value !== null" :title="t('shell.deleteForEveryone.title')" role="alertdialog" @close="changes.deleting.value = null">
      <p data-delete-confirm>{{ t("shell.deleteForEveryone.groupBody") }}</p>
      <div class="settings-block__pair">
        <Button variant="text" :disabled="changes.deleteBusy.value" @click="changes.deleting.value = null">{{ t("shell.cancel") }}</Button>
        <Button variant="filled" :disabled="changes.deleteBusy.value" data-delete-confirm-yes @click="changes.confirmDelete">{{ t("shell.deleteForEveryone.confirm") }}</Button>
      </div>
    </Sheet>
    <PollComposer :group="id" @sent="void conversations.reload(id)" />
    <Sheet :open="deleting !== null" :title="t('groups.moderation.deleteTitle')" role="alertdialog" @close="deleting = null">
      <p data-moderator-delete-confirm>{{ t("groups.moderation.deleteBody") }}</p>
      <div class="settings-block__pair">
        <Button variant="text" :disabled="deleteBusy" @click="deleting = null">{{ t("shell.cancel") }}</Button>
        <Button variant="filled" :disabled="deleteBusy" data-moderator-delete-yes @click="confirmDelete">{{ t("groups.moderation.delete") }}</Button>
      </div>
    </Sheet>
  </template>
</template>
