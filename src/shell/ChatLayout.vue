<script setup lang="ts">
import { linksOf } from "@/features/profile/profileDraft";
/**
 * Logged-in container: feeds AppFrame (navigation and panes per window
 * class) from the stores. Chats lists the conversations (or, without any,
 * the ways to meet someone), Kêr the channels; the open conversation or the channel
 * fills the detail pane. Calls and People show what they will hold;
 * Settings opens the settings dialog. Invitation and safety number dialogs,
 * the contact actions (block, unblock, remove: all local to this device, in
 * the overflow menu) and the message actions (reply, edit, react). A contact
 * key that changed shows as a notice in its conversation, not as an alarm.
 */
import { defineAsyncComponent, computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { v1Scope } from "@/config/v1Scope";
import { dateFormat } from "@/utils/intl";
import { useRouter } from "vue-router";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Snackbar from "@/ui/m3/Snackbar.vue";
import { avatars, avatarUrl } from "@/qxp2/store/avatars";
import {
  call, description, forum, group, groupAdd, personAdd, photoCamera,
  photoLibrary, star,
} from "@/ui/icons/symbols";
import type { NavItem } from "@/ui/m3/types";
import EmptyChats from "@/features/chatlist/EmptyChats.vue";
import type { PileActions } from "@/features/chatlist/pile";
import ConversationList from "@/features/chat/ConversationList.vue";
import MessageList from "@/features/chat/MessageList.vue";
import ThreadPanel from "@/features/chat/ThreadPanel.vue";
import ComposerBar from "@/features/chat/ComposerBar.vue";
import VoiceRecorder from "@/features/voice/VoiceRecorder.vue";
import { useVoiceNote } from "@/features/voice/useVoiceNote";
import ActionMenu from "@/features/chat/ActionMenu.vue";
import { DIRECT_MESSAGE_ACTIONS } from "@/features/chat/messageActions";
import ConversationHeader from "@/features/chat/ConversationHeader.vue";
import ChatInfo from "@/features/chat/ChatInfo.vue";
import SharedMediaSheet from "@/features/media/SharedMediaSheet.vue";
import { openSharedMedia } from "@/features/media/sharedMedia";
import MessageInfo from "@/features/chat/MessageInfo.vue";
import ForwardSheet from "@/features/forward/ForwardSheet.vue";
import DeleteForMeSnackbar from "@/features/deleteforme/DeleteForMeSnackbar.vue";
import PinnedBar from "@/features/pin/PinnedBar.vue";
import { jumpToPin } from "@/features/pin/jump";
import { infoFor } from "@/features/receipts/intent";
import { featureRegistry } from "@/features";
import ProfileLayer from "@/features/profile/ProfileLayer.vue";
import type { ProfileView } from "@/features/profile/types";
import { accentFor, NO_MESSAGE_ACTIONS, type ChatFilter, type ComposerContext, type ConversationSummary, type HeaderTrust, type MenuAction, type MessageView, type TimelineEvent, type TrayItem } from "@/features/chat/types";
import AddSomeone from "@/shell/AddSomeone.vue";
import SafetyNumberDialog from "@/shell/SafetyNumberDialog.vue";
import { RUNNING_VERSION } from "@/shell/releaseState";
import SettingsPages from "@/shell/SettingsPages.vue";
import { devices, loadDevices } from "@/features/devices/store";
import SettingsHome from "@/features/settings/SettingsHome.vue";
import type { PageId } from "@/features/settings/sections";
import type { SettingsHomeView } from "@/features/settings/types";
import { developerMode } from "@/shell/developerMode";
import ConversationSettingsDialog from "@/shell/ConversationSettingsDialog.vue";
import EditHistoryDialog from "@/shell/EditHistoryDialog.vue";
import ChannelView from "@/shell/ChannelView.vue";
import ChannelsList from "@/shell/ChannelsList.vue";
import NewChannelSheet from "@/shell/NewChannelSheet.vue";
import ListNotices from "@/shell/ListNotices.vue";
import NetworkStatus from "@/shell/NetworkStatus.vue";
import NoticeCard from "@/shell/NoticeCard.vue";
import CallPanel from "@/features/calls/CallPanel.vue";
import CallHistory from "@/features/callhist/CallHistory.vue";
import CallerPage from "@/features/callhist/CallerPage.vue";
import PeopleList from "@/features/people/PeopleList.vue";
import { friendsOf } from "@/features/people/friends";
import { callerOf } from "@/features/callhist/caller";
import { shownCall, visible } from "@/features/callhist/callLog";
import { callHistory } from "@/features/callhist/store";
import GroupConversation from "@/features/rooms/GroupConversation.vue";
import GroupPage from "@/features/rooms/GroupPage.vue";
import type { GroupSubject } from "@/features/rooms/groupPage";
import JoinGroupSheet from "@/features/rooms/JoinGroupSheet.vue";
import { hasInviteSecret, pendingInvite } from "@/shell/invite";
import { chatTint } from "@/ui/chatTint";
import { chat as chatsPlace, home as kerPlace, people as peoplePlace, settings as settingsPlace } from "@/ui/icons/symbols";
import { isGroupLink } from "@/qxp2/store/groupRules";
import type { ContactProfile } from "@/qxp2/protocol";
import { profiles } from "@/qxp2/store/profile";
import { calls } from "@/features/calls/callStore";
import AppFrame from "@/shell/AppFrame.vue";
import type { Me } from "@/shell/appFrame";
import EmptyPane from "@/shell/EmptyPane.vue";
import { paneTransition, type PaneDirection } from "@/ui/motion/paneTransition";
import { errorText } from "@/shell/errors";
import { sendQueue } from "@/shell/sendDraft";
import { session } from "@/qxp2/store/session";
import { conversations } from "@/qxp2/store/conversations";
import { groups } from "@/qxp2/store/groups";
import ChatListSheets from "@/features/chatlist/ChatListSheets.vue";
import { unreadBadge, withChatFlags, type ChatListAsk } from "@/features/chatlist/flags";
import { MUTE_HOURS, rowMenu } from "@/features/chatlist/menu";
import { chatFlags } from "@/features/chatlist/store";
import { conversationId } from "@/qxp2/decode";
import { channel } from "@/qxp2/store/channel";
import SearchJump from "@/features/search/SearchJump.vue";
import { closeFind, find, forget, openFind, reading } from "@/features/search/find";
import { markWords } from "@/features/search/marks";
import { revealMessage } from "@/features/search/search";
import SavedSheet from "@/features/saved/SavedSheet.vue";
import type { SavedEntry } from "@/features/saved/saved";
import { attachments } from "@/qxp2/store/attachments";
import { holds, records, sending } from "@/qxp2/store/unfinished";
import { fileName, pickedKind, tooLarge } from "@/features/chat/attachFiles";
import { askPermission, closeNotifications, notify } from "@/shell/notifications";
import { errorCode } from "@/qxp2/client";
import { showChat, shownAccount, shownChat } from "@/qxp2/store/shown";
import { MAX_TEXT_BYTES, type AccountId, type CallLogEntry, type ConversationId, type MessageVersion } from "@/qxp2/protocol";
import { useImportedLine } from "@/features/devices/imported";
import { draftOf, filesWaiting, sameAccount, unsentNotes, workField, workOf, type ChatWork, type PickedFile } from "@/features/chat/chatWork";

const { t, locale } = useI18n();
const router = useRouter();
const state = session.state;

const inviteOpen = ref(false);
const safetyOpen = ref(false);
const openChat = (): ConversationId | null => conversations.state.active;
const draft = workField(openChat, "draft");
const sendError = workField(openChat, "error");
const contactError = ref("");
const confirmingRemove = ref(false);
const conversationSettingsOpen = ref(false);
const channelShown = ref(false);
/** The channel on screen: `null` is the configuration's own. */
const channelId = ref<string | null>(null);
const newChannelOpen = ref(false);
/** The row the open conversation came from: its avatar and name travel to the header and back. */
const origin = ref<string | null>(null);
/** The message the composer answers or edits. */
const composing = workField(openChat, "composing");
const history = ref<{ open: boolean; versions: MessageVersion[]; error: string }>({ open: false, versions: [], error: "" });
const threadRoot = ref<string | null>(null);
const threadMessages = ref<MessageView[]>([]);
const threadError = ref("");
/** A refused send, kept by thread: it may come back after the thread was closed. */
const threadSendError = workField(() => threadRoot.value, "error");
/** Kept by thread, as the text of a chat is. */
const threadDraft = workField(() => threadRoot.value, "draft");
let threadRead = 0;
const unclean = workField(() => conversations.state.active, "unclean");
const unsent = workField(() => conversations.state.active, "unsent");
const attaching = ref(false);

/** This device's notification switch, as last read or set here. */
const notificationsOn = ref(false);

async function readNotificationSwitch(): Promise<void> {
  try {
    notificationsOn.value = (await session.settings.get()).device.notificationsEnabled;
  } catch (err) {
    // Read again when the settings close; until then no prompt is offered wrongly.
    notificationsOn.value = true;
    console.warn("settings not read", errorCode(err));
  }
}

async function turnOnNotifications(): Promise<void> {
  const account = shownAccount();
  if (!(await askPermission())) return;
  try {
    const { device } = await session.settings.get(account);
    notificationsOn.value = (await session.settings.setDevice({ ...device, notificationsEnabled: true }, account)).device.notificationsEnabled;
  } catch (err) {
    sendError.value = errorText(t, errorCode(err));
  }
}

let stopNotifier: (() => void) | null = null;
let stopClosing: (() => void) | null = null;
onMounted(() => {
  void readNotificationSwitch();
  void readStatus();
  stopClosing = session.onClosing(closeNotifications);
  stopNotifier = session.onEvents((events) =>
    notify(events, {
      t,
      active: () => conversations.state.active,
      enabled: () => notificationsOn.value,
      // Clicked as the vault closes: there is no chat to open.
      open: (id) => void (state.snapshot.loggedIn && select(id))
    })
  );
});
onBeforeUnmount(() => {
  stopNotifier?.();
  stopClosing?.();
});

/** The message waiting for the "Delete for everyone" confirmation. */
const deleting = ref<string | null>(null);
/** The search and a hit being read in the open conversation, on a window with one pane. */
const jumping = computed(() => find.at !== null && !twoPane.value);
watch(reading, async (to) => {
  markWords(null);
  if (!to) return;
  const { hit, quiet } = to;
  const words = find.used.text;
  if (hit.conversation !== conversations.state.active || channelShown.value) await select(hit.conversation, true);
  if (reading.value !== to) return;
  await revealMessage(hit.id, quiet);
  // The list draws the message, then its text gets its marks.
  await nextTick();
  await nextTick();
  if (reading.value === to) markWords(hit.id, words);
});
/** The page of the search, on a window with one pane. */
const searchFront = computed(() => find.open && find.at === null && !twoPane.value && destination.value === "chats");
// Another chat was opened meanwhile: no hit is being read.
watch(
  () => conversations.state.active,
  (id) => void (find.at !== null && find.hits[find.at]?.conversation !== id && (find.at = null))
);
onBeforeUnmount(forget);

// the sheet over every conversation, opened from the chat list.
const savedOpen = ref(false);
async function openSaved(entry: SavedEntry): Promise<void> {
  if (entry.conversation !== conversations.state.active) await select(entry.conversation);
  await revealMessage(entry.id);
}
const deleteBusy = ref(false);

async function confirmDelete(): Promise<void> {
  const id = deleting.value;
  if (!id || deleteBusy.value) return;
  deleteBusy.value = true;
  sendError.value = "";
  try {
    await conversations.deleteForEveryone(id);
    if (composing.value?.messageId === id) cancelComposing();
  } catch (err) {
    const code = errorCode(err);
    sendError.value = code === "notEditable" ? t("shell.deleteForEveryone.notAllowed") : errorText(t, code);
  } finally {
    deleteBusy.value = false;
    deleting.value = null;
  }
}

const active = conversations.activeContact;
const activeName = computed(() => (active.value && chatFlags.of(active.value.conversation).nickname) || active.value?.displayName || t("qxp2.unnamed"));
/** Badges the open conversation's contact proved in it. */
const peerBadges = ref<string[]>([]);
/** A key alarm about the open conversation, until its safety numbers are compared again. */
const keyAlarm = computed(() => {
  const contact = active.value;
  if (!contact || contact.verified) return null;
  return state.keyAlarms.find((a) => a.conversation === contact.conversation)?.kind ?? null;
});

watch(
  [() => active.value?.conversation, () => state.revision] as const,
  async ([id]) => {
    if (!id || !v1Scope.accountBadges) {
      peerBadges.value = [];
      return;
    }
    try {
      const badges = await conversations.badges(id);
      if (active.value?.conversation === id) peerBadges.value = badges?.peer ?? [];
    } catch (err) {
      // Badges only add to a conversation: without them it still works.
      console.warn("badges not read", errorCode(err));
      peerBadges.value = [];
    }
  },
  { immediate: true }
);
const me = computed(() => state.snapshot.login ?? "");
const keyChange = computed(() => state.keyChanges.find((c) => c.conversation === active.value?.conversation) ?? null);

const createGroupOpen = ref(false);
const NewGroup = defineAsyncComponent(() => import("@/features/rooms/NewGroup.vue"));
async function closeNewGroup(): Promise<void> {
  createGroupOpen.value = false;
  await nextTick();
  [...document.querySelectorAll<HTMLElement>(".app-frame__new, .place-rail__new")].find((el) => el.checkVisibility())?.focus();
}
const joinGroupOpen = ref(false);
// An invitation link opened in this tab: offer it right away.
watch(
  pendingInvite,
  (link) => {
    if (link && isGroupLink(link)) joinGroupOpen.value = true;
    else if (link) inviteOpen.value = true;
  },
  { immediate: true }
);

const activeGroup = conversations.activeGroup;
/** The group's page over its conversation, and what it opened at. */
const groupPage = ref<{ at: GroupSubject | null } | null>(null);
const groupPageView = useTemplateRef<InstanceType<typeof GroupPage>>("groupPageView");
async function closeGroupPage(): Promise<void> {
  groupPage.value = null;
  await nextTick();
  document.querySelector<HTMLElement>(".conversation-header__info")?.focus();
}

/** The link the join sheet opens with: pasted in the invitation sheet, or opened in this tab. */
const groupLink = ref("");
watch(pendingInvite, (link) => {
  if (link && isGroupLink(link)) groupLink.value = link;
}, { immediate: true });
function openJoinGroup(link: string): void {
  inviteOpen.value = false;
  groupLink.value = link;
  joinGroupOpen.value = true;
}

function closeJoinGroup(): void {
  joinGroupOpen.value = false;
  if (pendingInvite.value) {
    pendingInvite.value = "";
    void router.replace("/");
  }
}

function closeInvite(): void {
  inviteOpen.value = false;
  if (pendingInvite.value) {
    pendingInvite.value = "";
    void router.replace("/");
  }
}

function onJoined(): void {
  closeInvite();
}

function resetConversationState(): void {
  profileOpen.value = false;
  infoOpen.value = false;
  infoFor.value = null;
  contactError.value = "";
  confirmingRemove.value = false;
  deleting.value = null;
  safetyOpen.value = false;
  conversationSettingsOpen.value = false;
  history.value.open = false;
  groupPage.value = null;
  closeThread();
}

// Every way to another chat (a row, a notification, an invitation accepted, a contact removed) passes here, before
// anything can be pressed: a question asked about one chat is never answered in the next.
watch(
  openChat,
  (_open, left) => {
    if (left) Object.assign(workOf(left), { error: "", moderating: null });
    resetConversationState();
  },
  { flush: "sync" }
);

// What a send names as the chat on screen: the one whose pane is drawn, whatever was asked for since.
watch(openChat, showChat, { immediate: true, flush: "post" });
onBeforeUnmount(() => showChat(null));

let latestMove = 0;
/**
 * Puts another chat, a channel or none in the detail pane. Where a chat may be
 * left with its field on screen, at the press itself: no key, paste, file or
 * press after it can reach the chat being left, and nothing waits for the
 * worker. Only a phone's list, which has no field, crosses with what replaces it.
 */
async function move(change: () => void, direction: PaneDirection): Promise<void> {
  const mine = ++latestMove;
  const swap = (): void => {
    if (mine === latestMove) change();
  };
  if (twoPane.value || (direction === "forward" && (openChat() !== null || channelShown.value))) swap();
  else await paneTransition(swap, direction);
}

/** The next keys go to the chat just opened. On a touch screen the field waits for a tap: its keyboard would cover the chat. */
function focusField(): void {
  if (typeof matchMedia !== "function" || matchMedia("(pointer: coarse)").matches) return;
  document.querySelector<HTMLElement>('.chat__detail textarea[name="message"]')?.focus({ preventScroll: true });
}

/** `browsing`: the list keeps the focus. Resolves once the messages are read; the chat and its field are there before. */
async function select(id: string, browsing = false): Promise<void> {
  const account = shownAccount();
  if (chatFlags.of(id).markedUnread) void chatFlags.change(conversationId(id), { markedUnread: false }).catch(() => undefined);
  resetConversationState();
  origin.value = id;
  let read: Promise<void> = Promise.resolve();
  await move(() => {
    createGroupOpen.value = false;
    channelShown.value = false;
    read = conversations.open(id, account);
  }, "forward");
  await nextTick();
  if (!browsing) focusField();
  await read;
}

async function showChannel(id: string | null = null): Promise<void> {
  resetConversationState();
  await move(() => {
    createGroupOpen.value = false;
    void conversations.open(null);
    channelId.value = id;
    channelShown.value = true;
  }, "forward");
}

/** A channel was followed or created from the sheet: it opens. */
async function onChannelOpened(id: string): Promise<void> {
  newChannelOpen.value = false;
  destination.value = "channels";
  await showChannel(id);
}

async function backToList(): Promise<void> {
  if (jumping.value) {
    // From a hit to the hits, over the chat the search was opened in.
    find.at = null;
    markWords(null);
    if (find.from !== null) {
      if (find.from !== conversations.state.active) await select(find.from, true);
      return;
    }
  }
  if (groupPageView.value) {
    await groupPageView.value.back();
    return;
  }
  if (destination.value === "settings") {
    settingsPage.value = null;
    return;
  }
  if (destination.value === "calls") {
    await move(() => (callChosen.value = null), "back");
    return;
  }
  if (destination.value === "people") {
    await move(() => (personChosen.value = null), "back");
    return;
  }
  await move(() => {
    channelShown.value = false;
    void conversations.open(null);
  }, "back");
}

function messageById(id: string) {
  return conversations.activeMessages.value.find((m) => m.id === id) ?? null;
}

const composerContext = computed<ComposerContext | null>(() => {
  const target = composing.value ? messageById(composing.value.messageId) : null;
  if (!composing.value || !target) return null;
  const text = target.body.kind === "text" ? target.body.text : t("shell.message.unsupported");
  return composing.value.kind === "edit" ? { kind: "edit", text } : { kind: "reply", author: target.author.displayName || t("qxp2.unnamed"), text };
});

async function readThread(): Promise<void> {
  const root = threadRoot.value;
  if (!root) return;
  const reading = ++threadRead;
  try {
    const messages = await conversations.thread(root);
    if (reading !== threadRead) return;
    threadMessages.value = messages;
    threadError.value = "";
  } catch (err) {
    if (reading === threadRead) threadError.value = errorText(t, errorCode(err));
  }
}

function openThread(id: string): void {
  threadRoot.value = id;
  threadMessages.value = [];
  threadError.value = "";
  void readThread();
}

function closeThread(): void {
  threadRead++;
  threadRoot.value = null;
  threadMessages.value = [];
  threadError.value = "";
}

watch(conversations.activeMessages, () => {
  if (threadRoot.value) void readThread();
});

function startReply(id: string): void {
  if (composing.value?.kind === "edit") draft.value = "";
  composing.value = { kind: "reply", messageId: id };
}

function startEdit(id: string): void {
  const target = messageById(id);
  if (!target || target.body.kind !== "text") return;
  composing.value = { kind: "edit", messageId: id };
  draft.value = target.body.text;
}

function cancelComposing(): void {
  if (composing.value?.kind === "edit") draft.value = "";
  composing.value = null;
}

async function react(id: string, emoji: string): Promise<void> {
  sendError.value = "";
  try {
    await conversations.toggleReaction(id, emoji);
  } catch (err) {
    sendError.value = errorText(t, errorCode(err));
  }
}

async function showHistory(id: string): Promise<void> {
  history.value = { open: true, versions: [], error: "" };
  try {
    history.value.versions = await conversations.editHistory(id);
  } catch (err) {
    history.value.error = errorText(t, errorCode(err));
  }
}

/** Runs a contact action on the open conversation; failures are shown, not thrown. */
async function contactAction(action: "block" | "unblock" | "remove"): Promise<void> {
  const contact = active.value?.conversation;
  if (!contact) return;
  contactError.value = "";
  try {
    await conversations[action](contact);
    confirmingRemove.value = false;
  } catch (err) {
    contactError.value = errorText(t, errorCode(err));
  }
}

async function sendFile(account: AccountId | null, shown: ConversationId | null, to: ConversationId, file: File, kind: "image" | "file", stillHere: () => void): Promise<void> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  stillHere();
  await conversations.sendAttachment(to, { kind, mime: file.type, name: kind === "file" ? fileName(file.name) : null, bytes }, account, shown);
}

/**
 * Images go at once, cleaned by the worker; an image the browser cannot
 * decode and every other file wait for the notice. One at a time, in the
 * order picked, all to `to`, the conversation open when the picker opened.
 * Answers whether each went out, or was refused or asked about there.
 */
async function attach(to: ConversationId, files: File[], shown: ConversationId | null): Promise<boolean> {
  const account = shownAccount();
  const work = workOf(to);
  work.error = "";
  if (files.some((f) => tooLarge(f.size))) {
    work.error = t("shell.attachment.tooLarge");
    return true;
  }
  const images = files.filter((file) => pickedKind(file.type) !== "file");
  work.unclean = [...work.unclean, ...files.filter((file) => !images.includes(file))];
  return sendFiles(to, images.map((file) => ({ file, kind: "image" })), shown, account);
}

/**
 * Sends files in order; the one refused and those behind it wait, in `unsent`
 * or, for files sent anyway, where they were asked about. Answers whether all went.
 */
async function sendFiles(to: ConversationId, files: readonly PickedFile[], shown = shownChat(), account = shownAccount()): Promise<boolean> {
  if (!files.length) return true;
  const work = workOf(to);
  const stillHere = sameAccount();
  attaching.value = true;
  try {
    for (const [i, { file, kind }] of files.entries()) {
      try {
        await sendFile(account, shown, to, file, kind, stillHere);
      } catch (err) {
        if (kind === "image" && errorCode(err) === "notAnImage") {
          work.unclean = [...work.unclean, file];
          continue;
        }
        if (kind === "file") work.unclean = [...files.slice(i).map((picked) => picked.file), ...work.unclean];
        else work.unsent = [...work.unsent, ...files.slice(i)];
        work.error = errorText(t, errorCode(err));
        return false;
      }
    }
    return true;
  } finally {
    attaching.value = false;
  }
}

function dropUnsent(): void {
  unsent.value = [];
}

async function sendUnsent(): Promise<boolean> {
  const files = unsent.value;
  const to = conversations.state.active;
  if (!to || !files.length) return true;
  dropUnsent();
  workOf(to).error = "";
  return sendFiles(to, files);
}

const attachTo = (to: ConversationId) => (files: File[], shown: ConversationId | null) => void sending(attach(to, files, shown));

function dropUnclean(): void {
  unclean.value = [];
}

async function sendUnclean(): Promise<boolean> {
  const files = unclean.value;
  const to = conversations.state.active;
  if (!to || !files.length) return true;
  dropUnclean();
  return sendFiles(to, files.map((file) => ({ file, kind: "file" })));
}

function onDrop(event: DragEvent): void {
  const files = [...(event.dataTransfer?.files ?? [])];
  if (files.length && active.value && !active.value.blocked && !channelShown.value) attachTo(active.value.conversation)(files, shownChat());
}

/** Runs a transfer action of a message; failures are shown, not thrown. */
async function transfer(action: () => Promise<void>): Promise<void> {
  sendError.value = "";
  try {
    await action();
  } catch (err) {
    sendError.value = errorText(t, errorCode(err));
  }
}

function saveFile(id: string): void {
  const target = messageById(id);
  const name = target?.body.kind === "attachment" ? (target.body.attachment.name ?? t(`shell.attachment.kind.${target.body.attachment.kind}`)) : t("shell.attachment.kind.file");
  void transfer(() => attachments.save(id, name));
}

const missedCalls = computed(() => (active.value ? calls.missedFor(active.value.conversation) : []));
const callTime = dateFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const canCall = computed(() => active.value?.state === "active" && !active.value.blocked);

const sends = sendQueue<ChatWork>((err, work) => (work.error = errorText(t, errorCode(err))));
const threadSends = sendQueue<ChatWork>((err, work) => (work.error = errorText(t, errorCode(err))));

function sendThread(text: string): void {
  const root = threadRoot.value;
  const to = conversations.state.active;
  if (!root || !to) return;
  const account = shownAccount();
  const shown = shownChat();
  threadSendError.value = "";
  if (threadSends.push(workOf(root), text, () => conversations.send(to, text, root, [], false, false, account, shown))) threadDraft.value = "";
}

/** Queues the text typed (and its reply or edit context); the field is free again at once. */
function send(text: string): void {
  sendError.value = "";
  const target = composing.value;
  const to = active.value?.conversation;
  if (!to) return;
  const account = shownAccount();
  const shown = shownChat();
  const work = workOf(to);
  const queued = sends.push(
    work,
    text,
    () => (target?.kind === "edit" ? conversations.edit(to, target.messageId, text, account, shown) : conversations.send(to, text, target?.messageId ?? null, [], false, false, account, shown)),
    (alone) => {
      if (alone) work.composing = target;
    }
  );
  if (!queued) return;
  draft.value = "";
  composing.value = null;
}
const infoOpen = ref(false);
/** From 1200 px the info is the third pane; below, a sheet. */
const wideInfo = ref(false);
/** From 840 px list and detail sit side by side: Settings then opens on Appearance, as in the prototype. */
const twoPane = ref(false);
let wideQuery: MediaQueryList | null = null;
let paneQuery: MediaQueryList | null = null;
const onWide = (): void => {
  wideInfo.value = wideQuery?.matches ?? false;
  // The panel does not come back as a sheet over a dialog that is open: it closes.
  if (!wideInfo.value) infoOpen.value = false;
  twoPane.value = paneQuery?.matches ?? false;
};
onMounted(() => {
  if (typeof matchMedia !== "function") return;
  wideQuery = matchMedia("(width >= 1200px)");
  paneQuery = matchMedia("(width >= 840px)");
  onWide();
  wideQuery.addEventListener("change", onWide);
  paneQuery.addEventListener("change", onWide);
});
onBeforeUnmount(() => {
  wideQuery?.removeEventListener("change", onWide);
  paneQuery?.removeEventListener("change", onWide);
});

const trust = computed<HeaderTrust>(() => {
  const contact = active.value;
  if (!contact) return "unverified";
  if (contact.blocked) return "blocked";
  if (contact.verified) return "verified";
  if (contact.checkFailed) return "checkFailed";
  if (keyChange.value) return "keyChanged";
  return contact.state === "awaitingPeer" ? "awaiting" : "unverified";
});
/** The contact's key changed, or the check failed: the page says so until it is checked again. */
const keyAsks = computed(() => trust.value === "checkFailed" || (trust.value === "keyChanged" && keyChange.value?.by === "peer"));
/** Who can read this chat: "only you two" is true once the key is checked, not before. */
const intro = computed(() => (trust.value === "verified" ? t("conversation.intro", { name: activeName.value }) : trust.value === "unverified" ? t("conversation.introServer") : ""));
const firstPage = computed(() => conversations.activeLoaded.value && !conversations.activeMessages.value.length && !timelineEvents.value.length);
/** The disappearing timer last set here, as the header's mode. */
const mode = computed(() => {
  const set = conversations.activeMessages.value.findLast((m) => m.body.kind === "timer");
  const timer = set?.body.kind === "timer" ? set.body.timer : "off";
  return timer === "off" ? "" : t(`shell.privacy.timer.${timer}`);
});
// one line after the messages copied from another device.
const importedLine = useImportedLine(() => active.value?.conversation, () => conversations.activeMessages.value.length, t);
const timelineEvents = computed<TimelineEvent[]>(() => {
  const change = keyChange.value;
  if (!change || active.value?.checkFailed) return importedLine.value;
  const key = change.by === "peer" ? "conversation.keyChangedEvent" : "conversation.myKeyChangedEvent";
  return [...importedLine.value, { id: "key", atMs: change.atMs, text: t(key, { name: activeName.value }), tone: "warning" }];
});

const profileOpen = ref(false);
/** What the open conversation's contact shared, read when the profile opens. */
const shared = ref<ContactProfile | null>(null);
/** `blob:` URL of the banner the contact shared, revoked when the card closes. */
const sharedBanner = ref("");
watch(
  [() => profileOpen.value, () => active.value?.conversation] as const,
  async ([open, id]) => {
    shared.value = null;
    if (sharedBanner.value) URL.revokeObjectURL(sharedBanner.value);
    sharedBanner.value = "";
    if (!open || !id) return;
    const account = shownAccount();
    try {
      const read = await profiles.of(id, account);
      if (active.value?.conversation === id) shared.value = read;
      const banner = read.banner ? await profiles.contactBanner(id, account) : null;
      if (banner && active.value?.conversation === id) sharedBanner.value = avatarUrl(banner);
    } catch (err) {
      // The card still shows the name and keys without what was shared.
      console.warn("contact profile not read", errorCode(err));
    }
  }
);
const activeProfile = computed<ProfileView | null>(() => {
  const contact = active.value;
  if (!contact) return null;
  const status = shared.value?.status;
  return {
    displayName: activeName.value, pronouns: shared.value?.pronouns ?? "", description: shared.value?.bio ?? "", customStatus: status?.text ?? "", ...(status ? { status: status.kind } : {}), links: linksOf(shared.value?.blocks).map((l) => ({ label: l.name ?? "", url: l.url })), bannerSrc: sharedBanner.value, activity: null,
    avatarSrc: avatars.of(contact.conversation), accent: accentFor(contact.conversation), badges: peerBadges.value, verified: contact.verified,
    ...(trust.value === "keyChanged" || trust.value === "checkFailed" ? { alarm: trust.value } : {}),
    ...(shared.value?.accent === undefined ? {} : { colour: shared.value.accent }),
  };
});

const chatInfoProps = computed(() => ({
  name: activeName.value,
  avatarSrc: active.value ? avatars.of(active.value.conversation) : "",
  accent: accentFor(active.value?.conversation ?? ""),
  trust: trust.value,
  badges: peerBadges.value,
}));
/** Below 1200 px the info is a sheet: it makes way for the dialog it opens. */
function fromInfo(open: () => void): void {
  if (!wideInfo.value) infoOpen.value = false;
  open();
}
const chatInfoEvents = {
  safety: () => fromInfo(() => (safetyOpen.value = true)),
  settings: () => fromInfo(() => (conversationSettingsOpen.value = true)),
  media: () => fromInfo(() => active.value && openSharedMedia(active.value.conversation)),
  block: () => void contactAction("block"),
  unblock: () => void contactAction("unblock"),
  remove: () => {
    infoOpen.value = false;
    confirmingRemove.value = true;
  },
};

/** This screen is one account's (AppShell keys it): a note recorded here leaves from it, whenever its encoding ends. */
const noteAccount = shownAccount();
// the composer's microphone records a note for the open conversation; switching away while it records drops it.
const voiceNote = useVoiceNote<ConversationId>({
  chat: openChat,
  bitrate: async () => (await session.settings.get(noteAccount)).account.voiceBitrate,
  now: () => performance.now(),
  cue: (cue) => {
    if (cue === "start" && "vibrate" in navigator) navigator.vibrate(15);
  },
  start: async (bitrate, tick) => {
    const { startRecorder } = await import("@/features/voice/recorder");
    return startRecorder(bitrate, tick);
  },
  send: (to, note, shown) => conversations.sendAttachment(to, note, noteAccount, shown),
  waiting: unsentNotes(),
  stillHere: sameAccount()
});
const recordState = computed(() => {
  const phase = voiceNote.state.phase;
  return phase === "idle" ? "off" : phase === "held" || phase === "locked" ? phase : "message";
});
watch(() => voiceNote.state.tooShort, (short) => {
  if (short) sendError.value = t("voice.tooShort");
});
watch(openChat, () => voiceNote.switched());
onBeforeUnmount(() => voiceNote.closed());
// None goes out by itself.
onBeforeUnmount(holds(() => filesWaiting() || voiceNote.waiting()));
onBeforeUnmount(records(voiceNote.recording));

// TODO(core): polls and the whiteboard need AttachmentDraft kinds the core does not send yet.
const trayItems = computed<TrayItem[]>(() => [
  { id: "photo", label: t("composer.tray.photo"), icon: photoLibrary, group: "media" },
  { id: "camera", label: t("composer.tray.camera"), icon: photoCamera, group: "media" },
  { id: "file", label: t("composer.tray.file"), icon: description, group: "files" },
]);

// Queue the text marked silent; reply/edit context is not used for silent sends.
function sendSilently(text: string): void {
  sendError.value = "";
  const to = active.value?.conversation;
  if (!to || !text.trim()) return;
  const body = text.trim();
  const account = shownAccount();
  const shown = shownChat();
  if (sends.push(workOf(to), body, () => conversations.send(to, body, null, [], false, true, account, shown))) draft.value = "";
}

// forward, pin, try now and delete for me come from the feature registry.
const featureContext = (message: MessageView) => ({ conversationId: active.value?.conversation ?? "", group: null, message });
function extraActions(message: MessageView): MenuAction[] {
  return featureRegistry.messageActions.filter((a) => a.available(featureContext(message))).map((a) => ({ id: a.id, label: t(a.labelKey), icon: a.icon }));
}
const messageList = ref<InstanceType<typeof MessageList> | null>(null);
async function jumpToPinned(id: string): Promise<void> {
  if (!(await jumpToPin(messageList.value, id, conversations.loadOlder))) sendError.value = t("pins.gone");
}

async function onMessageAction(id: string, action: string): Promise<void> {
  const target = messageById(id);
  if (action === "copy" && target?.body.kind === "text") {
    await navigator.clipboard.writeText(target.body.text).catch((err: unknown) => console.warn("copy refused", err));
  } else if (action === "edit") startEdit(id);
  else if (action === "delete") deleting.value = id;
  else if (action === "info") infoFor.value = id;
  else if (target) {
    try {
      await featureRegistry.messageActions.find((a) => a.id === action)?.run(featureContext(target));
    } catch (err) {
      sendError.value = errorText(t, errorCode(err));
    }
  }
}

type Destination = "chats" | "channels" | "calls" | "people" | "settings";
const destination = ref<Destination>("chats");
const DESTINATIONS: readonly string[] = ["chats", "channels", "calls", "people", "settings"];
const isDestination = (id: string): id is Destination => DESTINATIONS.includes(id);

const navItems = computed<NavItem[]>(() => [
  { id: "chats", label: t("shell.nav.chats"), icon: chatsPlace, ...(unreadBadge(chatRows.value) > 0 ? { badge: unreadBadge(chatRows.value) } : {}) },
  { id: "channels", label: t("shell.nav.channels"), icon: kerPlace },
  { id: "calls", label: t("shell.nav.calls"), icon: call },
  { id: "people", label: t("shell.nav.people"), icon: peoplePlace },
  { id: "settings", label: t("shell.settings.title"), icon: settingsPlace, end: true },
]);
const barItems = computed(() => navItems.value.filter((item) => item.id !== "people"));
const frameText = computed(() => ({
  nav: t("shell.nav.main"),
  newChat: t("shell.nav.newChat"),
  newChannel: t("shell.channel.new"),
}));
const chatList = ref<InstanceType<typeof ConversationList> | null>(null);
const chatFilter = ref<ChatFilter>("all");
const chatRows = computed<ConversationSummary[]>(() =>
  withChatFlags(
    conversations.summaries.value.map((c) => ({
      ...c,
      draft: c.id === conversations.state.active ? "" : draftOf(c.id),
      keyChanged: state.keyChanges.some((k) => k.conversation === c.id),
      checkFailed: state.snapshot.contacts.some((k) => k.conversation === c.id && k.checkFailed),
    })),
    state.snapshot.chatFlags
  )
);
/** My picture in the shell, with the status I chose (none chosen: available). */
const myStatus = ref<Me["status"]>("online");
async function readStatus(): Promise<void> {
  try {
    const { status } = await profiles.own();
    myStatus.value = status && (status.expiresAtMs === undefined || status.expiresAtMs > Date.now()) ? status.kind : "online";
  } catch (err) {
    console.warn("own status not read", errorCode(err));
  }
}
const meShown = computed<Me>(() => ({ name: me.value, src: avatars.state.own, accent: accentFor(me.value), status: myStatus.value }));

/** No chat at all, archived ones included: the pile of ways to meet someone. A group we were taken out of stays while it is read. */
const nobody = computed(() => destination.value === "chats" && !conversations.summaries.value.length && state.feed !== "connecting" && !createGroupOpen.value && !showsGroup.value);
// the core has no current_invite(): one link per session, dropped once a chat exists (it may have been used).
let kept: { account: AccountId | null; link: Promise<string>; until: number } | null = null;
const INVITE_LIFE_MS = 7 * 24 * 3_600_000;
watch(() => conversations.summaries.value.length > 0, (some) => some && (kept = null));
function myInvite(): Promise<string> {
  const account = shownAccount();
  if (kept?.account === account && kept.until > Date.now()) return kept.link;
  const link = conversations.createInvite(account);
  const mine = { account, link, until: Date.now() + INVITE_LIFE_MS };
  kept = mine;
  link.catch(() => kept === mine && (kept = null));
  return link;
}
const pileActions: PileActions = {
  invite: myInvite,
  makeCode: () => conversations.createInviteCode(),
  useCode: async (code) => void (await conversations.acceptInviteCode(code)),
  join: async (text) => {
    const account = shownAccount();
    let link = text;
    if (!isGroupLink(link) && !hasInviteSecret(link)) {
      const content = await conversations.decodeQr(text).catch(() => null);
      if (!content) return "notALink";
      if (content.kind === "safetyNumber") return "safetyCode";
      link = content.link;
    }
    if (isGroupLink(link)) openJoinGroup(link);
    else await conversations.acceptInvite(link, account);
    return "done";
  },
};
/** "Add someone" over chats that exist: a new link each time, one shown before may have been used. */
const addActions: PileActions = { ...pileActions, invite: () => conversations.createInvite() };
/** The call whose person is on the page: beside the list the newest one, until another is chosen. */
const callChosen = ref<Pick<CallLogEntry, "id" | "conversation"> | null>(null);
const callShown = computed(() => (destination.value === "calls" ? shownCall(visible(callHistory.state.list, Date.now()), callChosen.value, twoPane.value) : null));
const nobodyListed = computed(() => (destination.value === "calls" ? callHistory.state.loaded && !visible(callHistory.state.list, Date.now()).length : destination.value === "people" && !friends.value.length));
const openCaller = (entry: CallLogEntry): Promise<void> => move(() => (callChosen.value = entry), "forward");
/** The person on the page of People: beside the list the first one, until another is chosen. */
const personChosen = ref<string | null>(null);
const friends = computed(() => (destination.value === "people" ? friendsOf(chatRows.value, "", locale.value) : []));
const personShown = computed(() => (friends.value.find((c) => c.id === personChosen.value) ?? (twoPane.value ? friends.value[0] : undefined))?.id ?? null);
const openPerson = (id: string): Promise<void> => move(() => (personChosen.value = id), "forward");
/** Whose page (CallerPage) is on screen, from Calls or from People. */
const callerShown = computed(() => callShown.value?.conversation ?? (personShown.value ? conversationId(personShown.value) : null));
async function messageTo(id: ConversationId): Promise<void> {
  destination.value = "chats";
  await select(id);
}

/** What the page stands on: its chat's colour, or what the reader must know first. */
const pageState = computed(() => (!showsConversation.value ? "chat" : trust.value === "blocked" ? "blocked" : keyAsks.value ? "alarm" : "chat"));
/** The page takes the colour of the open chat. */
const pageTint = computed(() => {
  if (callerShown.value) {
    const caller = callerOf(callerShown.value);
    return chatTint(caller.src, caller.accent);
  }
  const row = showsConversation.value || showsGroup.value ? chatRows.value.find((c) => c.id === conversations.state.active) : undefined;
  return row ? chatTint(row.avatarSrc, row.accent) : null;
});
const network = computed(() => (state.feed === "connected" ? "online" : state.feed === "offline" ? "waiting" : "reconnecting"));

const isMute = (id: string): id is keyof typeof MUTE_HOURS => Object.hasOwn(MUTE_HOURS, id);
function rowActionsFor(id: string): MenuAction[] {
  const row = chatRows.value.find((c) => c.id === id);
  return row ? rowMenu(row, t) : [];
}

/** What a row's menu asks before it acts (a bottom sheet). */
const chatAsk = ref<ChatListAsk | null>(null);
const chatAskBusy = ref(false);
const chatAskError = ref("");
async function onChatAsk(ask: ChatListAsk, nickname: string): Promise<void> {
  chatAskBusy.value = true;
  chatAskError.value = "";
  try {
    if (ask.kind === "rename") await chatFlags.change(ask.id, { nickname });
    else if (ask.kind === "clear") await chatFlags.clearHistory(ask.id);
    else if (ask.kind === "leave") await groups.change(ask.id, { kind: "leave" });
    else await conversations.remove(ask.id);
    chatAsk.value = null;
  } catch (err) {
    chatAskError.value = errorText(t, errorCode(err));
  } finally {
    chatAskBusy.value = false;
  }
}

async function onRowAction(id: string, action: string): Promise<void> {
  const row = chatRows.value.find((c) => c.id === id);
  if (!row) return;
  const conversation = conversationId(id);
  const account = shownAccount();
  try {
    if (action === "pin" || action === "unpin") await chatFlags.change(conversation, { pinned: action === "pin" });
    else if (action === "archive" || action === "unarchive") await chatFlags.change(conversation, { archived: action === "archive" });
    else if (action === "unread") await chatFlags.change(conversation, { markedUnread: true });
    else if (action === "read") await chatFlags.markRead(conversation);
    else if (action === "rename" || action === "clear" || action === "delete" || action === "leave") {
      chatAskError.value = "";
      chatAsk.value = { kind: action, id: conversation, name: row.title || t("qxp2.unnamed"), nickname: chatFlags.of(id).nickname ?? "" };
    } else if (isMute(action)) {
      const prefs = await conversations.settingsOf(conversation, account);
      await conversations.setSettings(conversation, { ...prefs, mutedUntilMs: Date.now() + MUTE_HOURS[action] * 3_600_000 }, account);
    }
  } catch (err) {
    sendError.value = errorText(t, errorCode(err));
  }
}

const newChatOpen = ref(false);
/** "Add someone" first, then the groups, each its own entry. */
const newChatActions = computed(() => [
  { id: "add", label: t("shell.add.title"), icon: personAdd },
  { id: "newGroup", label: t("groups.create.title"), icon: groupAdd },
  { id: "joinGroup", label: t("groups.join.title"), icon: group },
] satisfies MenuAction[]);

function onNewChat(id: string): void {
  if (id === "newGroup") {
    destination.value = "chats";
    createGroupOpen.value = true;
  } else if (id === "joinGroup") joinGroupOpen.value = true;
  else inviteOpen.value = true;
}

/** Ctrl+K: the search of the chats list. */
function openSwitcher(): void {
  destination.value = "chats";
  openFind();
}
/** Ctrl+F, or the header's glass: the same page, with this chat already in the sentence. */
function findHere(): void {
  openFind(conversations.state.active);
}

const listLabel = computed(() => navItems.value.find((item) => item.id === destination.value)?.label ?? "");

const frameDestination = computed({
  get: () => destination.value,
  set: (id: string) => {
    if (isDestination(id)) destination.value = id;
    if (id !== "chats") closeFind();
    if (id !== "settings") {
      void readNotificationSwitch();
      void readStatus();
    }
  },
});

/** Settings: the open page (none on a phone until a row is chosen), the subject a search hit opens. */
const settingsPage = ref<PageId | null>(null);
const settingsSubject = ref<string | undefined>(undefined);
const logoutAsked = ref(false);
/** The last words of the last chat, theirs and ours, for two blocks of the settings. */
const lastWords = computed(() => {
  const chat = destination.value === "settings" ? conversations.summaries.value[0] : undefined;
  const list = chat ? conversations.preview(chat.id) : [];
  const say = (own: boolean): string => {
    const body = list.findLast((m) => m.own === own)?.body;
    return body?.kind === "text" ? body.text : "";
  };
  return { theirs: say(false), ours: say(true) };
});
const settingsHome = computed<SettingsHomeView>(() => ({
  name: me.value,
  handle: "",
  avatar: avatars.state.own || null,
  connected: state.feed === "connected",
  badges: state.snapshot.badges,
  devices: devices.list.length,
  tint: chatTint(avatars.state.own, "blue"),
  ...lastWords.value,
  notify: notificationsOn.value,
  deviceNames: devices.list.map((d) => d.name),
  version: RUNNING_VERSION,
  // TODO(checkup): the security checkup needs one summary of lock, backup, verification, devices and notifications state.
  checkup: null,
  developer: developerMode.value,
  // Server admin: with the developer options, for the operator to give the key.
  admin: developerMode.value ? 0 : null,
}));
watch(destination, (now) => {
  if (now === "settings") void loadDevices().catch(() => undefined);
});
function openSettingsPage(page: PageId, subject?: string): void {
  settingsPage.value = page;
  settingsSubject.value = subject;
}
function openSettings(page: PageId = "profile"): void {
  destination.value = "settings";
  openSettingsPage(page);
}

const showsChannel = computed(() => channelShown.value && destination.value === "channels");
const showsConversation = computed(() => !showsChannel.value && destination.value === "chats" && active.value !== null);
const showsGroup = computed(() => !showsChannel.value && destination.value === "chats" && activeGroup.value !== null);
const threadDisabled = computed(() => {
  if (active.value?.blocked) return t("shell.contact.blockedNotice", { name: activeName.value });
  const group = activeGroup.value;
  if (group?.removed) return t("groups.composer.removed");
  if (group?.locked && !group.ownRole) return t("groups.composer.locked");
  return "";
});
const detailLabel = computed(() => {
  if (showsConversation.value) return t("shell.conversation.with", { name: activeName.value });
  if (showsGroup.value) return t("shell.conversation.with", { name: activeGroup.value?.name ?? "" });
  return t("shell.nav.detail");
});

/** Alt+Up / Alt+Down: the previous or next conversation of the list. */
function step(by: 1 | -1): void {
  const list = conversations.summaries.value;
  if (list.length === 0) return;
  const at = list.findIndex((c) => c.id === conversations.state.active);
  const next = list[at < 0 ? (by === 1 ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, at + by))];
  if (next && next.id !== conversations.state.active) {
    destination.value = "chats";
    void select(next.id);
  }
}

/** From the call to its conversation; the call goes on in its layer. */
async function showCallChat(id: string): Promise<void> {
  destination.value = "chats";
  await select(id);
}
</script>

<template>
  <AppFrame
    v-model="frameDestination"
    :items="navItems"
    :bar-items="barItems"
    :text="frameText"
    :list-label="listLabel"
    :detail-label="detailLabel"
    :detail-open="!searchFront && (showsChannel || showsConversation || showsGroup || (createGroupOpen && destination === 'chats') || callerShown !== null || (destination === 'settings' && settingsPage !== null))"
    :searchable="showsConversation || showsGroup"
    :searching="searchFront"
    :alone="nobodyListed"
    :me="meShown"
    :tint="pageTint"
    :state="pageState"
    :ground="nobody ? (channel.status.value ? 'blue' : 'slate') : ''"
    @new-chat="inviteOpen = true"
    @new-chat-menu="newChatOpen = true"
    @new-channel="newChannelOpen = true"
    @switcher="openSwitcher"
    @find="findHere"
    @step="step"
    @back="backToList"
    @me="openSettings()"
    @again="chatList?.again()"
  >
    <template v-if="destination === 'chats'" #list>
      <EmptyChats
        v-if="nobody"
        :title="t('shell.nav.chats')"
        :actions="pileActions"
        :online="state.feed === 'connected'"
        :me="meShown"
        :channel="channel.status.value ? channel.status.value.name || t('shell.channel.defaultName') : ''"
        @saved="savedOpen = true"
        @me="openSettings()"
        @channel="destination = 'channels'; showChannel(null)"
      >
        <template #notices><ListNotices hide-network :notifications-on="notificationsOn" @turn-on="turnOnNotifications" /></template>
      </EmptyChats>
      <ConversationList
        v-else
        ref="chatList"
        v-model:filter="chatFilter"
        :conversations="chatRows"
        :active-id="conversations.state.active"
        :origin="origin"
        :title="t('shell.nav.chats')"
        :label="t('shell.conversations')"
        :network="network"
        :loading="state.feed === 'connecting' && !conversations.summaries.value.length"
        :row-actions="rowActionsFor"
        :me="meShown"
        @select="select"
        @qr="inviteOpen = true"
        @me="openSettings()"
        @row-action="onRowAction"
      >
        <template #notices>
          <ListNotices :notifications-on="notificationsOn" @turn-on="turnOnNotifications" />
        </template>
        <template #foot><Button variant="text" :icon="star" data-saved-entry @click="savedOpen = true">{{ t("saved.title") }}</Button></template>
      </ConversationList>
    </template>
    <template v-else-if="destination === 'channels'" #list>
      <h2 class="chat__heading">{{ t("shell.nav.channels") }}</h2>
      <ChannelsList :shown="channelShown ? channelId : undefined" @open="showChannel" />
    </template>
    <template v-else-if="destination === 'calls'" #list>
      <CallHistory :active="callShown?.id ?? null" @start="destination = 'chats'" @open="openCaller" />
    </template>
    <template v-else-if="destination === 'settings'" #list>
      <SettingsHome :view="settingsHome" :active="settingsPage ?? (twoPane ? 'appearance' : null)" @open="openSettingsPage" />
    </template>
    <template v-else #list>
      <PeopleList :rows="chatRows" :active="personShown" :loading="state.feed === 'connecting'" @open="openPerson" @add="inviteOpen = true" />
    </template>

    <template v-if="wideInfo && threadRoot !== null && (showsConversation || showsGroup)" #info>
      <ThreadPanel v-model="threadDraft" :root="threadRoot" :messages="threadMessages" :authors="showsGroup" :style="pageTint ?? undefined" :error="threadSendError || threadError" :disabled-reason="threadDisabled" @close="closeThread" @send="sendThread" />
    </template>
    <template v-else-if="wideInfo && infoOpen && showsConversation && active" #info>
      <ChatInfo v-bind="chatInfoProps" v-on="chatInfoEvents" />
    </template>
    <template v-if="groupPage && showsGroup && activeGroup" #cover>
      <GroupPage ref="groupPageView" :key="activeGroup.conversation" :group="activeGroup.conversation" :at="groupPage.at" @close="closeGroupPage" @left="groupPage = null; backToList()" />
    </template>
    <template #detail>
      <div class="chat__detail" data-drop-zone @dragover.prevent @drop.prevent="onDrop">
        <SettingsPages
          v-if="destination === 'settings'"
          :page="settingsPage ?? 'appearance'"
          :subject="settingsSubject"
          :logout-asked="logoutAsked"
          @back="backToList"
          @invite="inviteOpen = true"
          @badges="openSettingsPage('badges')"
          @ask-logout="logoutAsked = true"
          @cancel-logout="logoutAsked = false"
          @closed="logoutAsked = false; destination = 'chats'"
        />
        <NewGroup v-else-if="createGroupOpen && destination === 'chats'" @close="closeNewGroup" @created="select" />
        <CallerPage v-else-if="callerShown" :key="callerShown" :conversation="callerShown" @back="backToList" @message="messageTo(callerShown)" />
        <ChannelView v-else-if="showsChannel && (channelId !== null || channel.status.value)" :key="channelId ?? 'default'" :channel-id="channelId" @close="backToList" />
        <GroupConversation v-else-if="showsGroup" :key="conversations.state.active ?? ''" :info-open="groupPage !== null" :jumping="jumping" @page="(at) => (groupPage = { at })" @back="backToList" @open-thread="openThread" />
        <template v-else-if="showsConversation && active">
          <ConversationHeader
            :name="activeName"
            :avatar-src="avatars.of(active.conversation)"
            :accent="accentFor(active.conversation)"
            :trust="trust"
            :mode="mode"
            :badges="peerBadges"
            :calls="canCall"
            :info-open="infoOpen"
            searchable
            :bare="firstPage"
            :checkable="trust === 'keyChanged' && !keyAsks"
            :data-key-changed="keyChange?.by"
            @search="findHere"
            @back="backToList"
            @profile="profileOpen = true"
            @voice="calls.request(active.conversation, false)"
            @video="calls.request(active.conversation, true)"
            @info="infoOpen = !infoOpen"
            @check="safetyOpen = true"
          />
          <div class="conversation-notices">
            <!-- Stays until the contact is verified again, "continue anyway" included. -->
            <NoticeCard v-if="keyAsks" class="page-word" tone="alarm" role="alert" :title="t(trust === 'checkFailed' ? 'conversation.keyGate.failed' : 'conversation.keyGate.title', { name: activeName })" data-key-banner>
              <p>{{ t("conversation.keyGate.recheck", { name: activeName }) }}</p>
              <template #actions><Button variant="tonal" data-key-verify @click="safetyOpen = true">{{ t("conversation.keyGate.verify") }}</Button></template>
            </NoticeCard>
            <NoticeCard v-if="confirmingRemove" tone="alarm" role="group" :aria-label="t('shell.contact.removeConfirm', { name: activeName })">
              <p>{{ t("shell.contact.removeConfirm", { name: activeName }) }}</p>
              <template #actions>
                <Button variant="text" @click="confirmingRemove = false">{{ t("shell.cancel") }}</Button>
                <Button variant="filled" class="conversation-notices__danger" @click="contactAction('remove')">{{ t("shell.contact.removeYes") }}</Button>
              </template>
            </NoticeCard>
            <NoticeCard v-if="contactError" tone="alarm" role="alert">{{ contactError }}</NoticeCard>
            <NoticeCard v-for="m in missedCalls" :key="m.atMs" role="status" data-call-missed>
              {{ t(m.video ? "call.missed.video" : "call.missed.voice", { time: callTime.format(m.atMs) }) }}
            </NoticeCard>
            <NoticeCard v-if="keyAlarm" :title="t('shell.keyCheck.title')" role="status" :data-key-alarm="keyAlarm">
              <p>{{ t(`shell.keyCheck.${keyAlarm}`, { name: activeName }) }}</p>
              <template #actions><Button variant="tonal" @click="safetyOpen = true">{{ t("shell.keyCheck.compare") }}</Button></template>
            </NoticeCard>
          </div>
          <PinnedBar :conversation="active.conversation" @jump="jumpToPinned" />
          <MessageList
            ref="messageList"
            :key="active.conversation"
            :messages="conversations.activeMessages.value"
            :loaded="conversations.activeLoaded.value"
            :label="t('shell.conversation.with', { name: activeName })"
            :load-older="conversations.activeHasOlder.value ? conversations.loadOlder : null"
            :actions="active.blocked ? NO_MESSAGE_ACTIONS : DIRECT_MESSAGE_ACTIONS"
            :authors="false"
            :extra-actions="extraActions"
            :intro="intro"
            :face="{ name: activeName, src: avatars.of(active.conversation), accent: accentFor(active.conversation), square: false }"
            :check-label="trust === 'unverified' ? t('shell.safety.title', { name: activeName }) : ''"
            @check="safetyOpen = true"
            :typing="conversations.state.typing === active.conversation ? t('conversation.typing', { name: activeName }) : ''"
            :events="timelineEvents"
            :unread="conversations.summaries.value.find((c) => c.id === active?.conversation)?.unread ?? 0"
            @reply="startReply"
            @open-thread="openThread"
            @react="react"
            @history="showHistory"
            @action="onMessageAction"
            @seen-by="infoFor = $event"
            @download="(id, part) => transfer(() => attachments.fetch(id, part))"
            @cancel-transfer="(id) => transfer(() => attachments.cancel(id))"
            @save="saveFile"
          />
          <NoticeCard v-if="unsent.length" class="conversation-notices" :title="t('shell.attachment.unsentTitle')" role="group" data-unsent-files>
            <ul>
              <li v-for="({ file }, index) in unsent" :key="index">{{ file.name }}</li>
            </ul>
            <template #actions>
              <Button variant="text" @click="dropUnsent">{{ t("shell.attachment.discard") }}</Button>
              <Button variant="filled" :disabled="attaching" data-unsent-send @click="sending(sendUnsent())">{{ t("shell.attachment.retry") }}</Button>
            </template>
          </NoticeCard>
          <NoticeCard v-if="unclean.length" class="conversation-notices" :title="t('shell.attachment.uncleanTitle')" role="group" data-unclean-notice>
            <ul>
              <li v-for="(file, index) in unclean" :key="index">{{ file.name }}</li>
            </ul>
            <template #actions>
              <Button variant="text" @click="dropUnclean">{{ t("shell.cancel") }}</Button>
              <Button variant="filled" :disabled="attaching" data-unclean-send @click="sending(sendUnclean())">{{ t("shell.attachment.sendAnyway") }}</Button>
            </template>
          </NoticeCard>
          <NoticeCard v-if="sendError" class="conversation-notices" tone="alarm" role="alert">{{ sendError }}</NoticeCard>
          <NetworkStatus v-if="!active.blocked" line />
          <SearchJump v-if="jumping" />
          <NoticeCard v-else-if="active.blocked" class="page-word page-word--foot" role="status">
            <p>{{ t("shell.contact.blockedNotice", { name: activeName }) }}</p>
            <template #actions><Button variant="tonal" @click="contactAction('unblock')">{{ t("shell.contact.unblock") }}</Button></template>
          </NoticeCard>
          <!-- One field per chat: its caret, an unfinished accent and its undo history never pass to the next. -->
          <ComposerBar
            v-else
            :key="`composer-${active.conversation}`"
            v-model="draft"
            @update:model-value="conversations.typing()"
            :max-bytes="MAX_TEXT_BYTES"
            :busy="attaching"
            :attachments="true"
            :take-files="attachTo(active.conversation)"
            :label="t('shell.conversation.composer', { name: activeName })"
            :placeholder="t('conversation.placeholderShort')"
            :context="composerContext"
            :tray="trayItems"
            voice
            silent
            :record-state="recordState"
            @send="send"
            @send-silently="sendSilently"
            @cancel-context="cancelComposing"
            @record="voiceNote.toggle()"
            @record-press="voiceNote.press"
            @record-move="voiceNote.move"
            @record-release="voiceNote.release()"
          >
            <template #recorder><VoiceRecorder :note="voiceNote" /></template>
          </ComposerBar>
          <Sheet :open="deleting !== null" :title="t('shell.deleteForEveryone.title')" role="alertdialog" @close="deleting = null">
            <p data-delete-confirm>{{ t("shell.deleteForEveryone.body") }}</p>
            <div class="conversation-delete__actions">
              <Button variant="text" :disabled="deleteBusy" @click="deleting = null">{{ t("shell.cancel") }}</Button>
              <Button variant="filled" class="conversation-notices__danger" :disabled="deleteBusy" data-delete-confirm-yes @click="confirmDelete">{{ t("shell.deleteForEveryone.confirm") }}</Button>
            </div>
          </Sheet>
          <ProfileLayer
            :profile="profileOpen ? activeProfile : null"
            :calls="canCall"
            @close="profileOpen = false"
            @message="profileOpen = false"
            @call="profileOpen = false; calls.request(active.conversation, false)"
            @video="profileOpen = false; calls.request(active.conversation, true)"
            @safety="profileOpen = false; safetyOpen = true"
          />
          <MessageInfo :message="infoFor ? messageById(infoFor) : null" :conversation="active.conversation" @close="infoFor = null" />
          <Sheet v-if="!wideInfo" :open="infoOpen" :title="t('conversation.info')" detent="half" @close="infoOpen = false">
            <ChatInfo v-bind="chatInfoProps" v-on="chatInfoEvents" />
          </Sheet>
          <SafetyNumberDialog :key="`safety-${active.conversation}`" :open="safetyOpen" :contact="active" @close="safetyOpen = false" />
          <ConversationSettingsDialog :key="`settings-${active.conversation}`" :open="conversationSettingsOpen" :contact="active" @close="conversationSettingsOpen = false" />
          <EditHistoryDialog :open="history.open" :versions="history.versions" :error="history.error" @close="history.open = false" />
        </template>
        <EmptyPane v-else-if="destination === 'chats'" :icon="forum" :title="conversations.summaries.value.length ? t('qxp2.pick') : t('shell.conversation.none')" />
        <EmptyPane v-else :icon="navItems.find((item) => item.id === destination)?.icon ?? forum" />
      </div>
    </template>
  </AppFrame>

  <Sheet :open="!wideInfo && threadRoot !== null && (showsConversation || showsGroup)" :title="t('shell.thread.title')" detent="full" @close="closeThread">
    <ThreadPanel v-if="threadRoot !== null" v-model="threadDraft" :root="threadRoot" :messages="threadMessages" :authors="showsGroup" :style="pageTint ?? undefined" :error="threadSendError || threadError" :disabled-reason="threadDisabled" :header="false" @send="sendThread" />
  </Sheet>
  <ActionMenu v-model:open="newChatOpen" sheet :actions="newChatActions" :label="t('shell.nav.newChat')" @select="onNewChat" />
  <AddSomeone v-if="inviteOpen" :actions="addActions" :initial-link="pendingInvite" :online="state.feed === 'connected'" @close="closeInvite" @joined="onJoined" @new-group="(closeInvite(), onNewChat('newGroup'))" @join-group="(closeInvite(), onNewChat('joinGroup'))" />
  <ChatListSheets :ask="chatAsk" :busy="chatAskBusy" :error="chatAskError" @close="chatAsk = null" @confirm="onChatAsk" />
  <JoinGroupSheet :open="joinGroupOpen" :initial-link="groupLink" @close="closeJoinGroup" />
  <NewChannelSheet :open="newChannelOpen" @close="newChannelOpen = false" @opened="onChannelOpened" />
  <Snackbar :open="channel.state.note !== ''" :message="channel.state.note" data-channel-note @update:open="(open: boolean) => !open && channel.clearNote()" />
  <SharedMediaSheet />
  <SavedSheet :open="savedOpen" @close="savedOpen = false" @open="openSaved" />
  <ForwardSheet />
  <DeleteForMeSnackbar />
  <CallPanel @chat="showCallChat" />
</template>

<style>
@layer components {
  .chat__heading {
    margin: var(--s-4) var(--s-16) var(--s-12);
    font: var(--t-headline-small);
    font-weight: var(--t-title-medium-weight);
  }

  .chat__detail {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
  }

  .conversation-delete__actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--s-4);
    margin-block-start: var(--s-12);
  }

  .conversation-notices {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
    margin-inline: var(--s-12);
  }

  .conversation-notices:not(:empty) {
    margin-block: var(--s-4);
  }

  .conversation-notices__danger {
    --_bg: var(--c-error);
    --_fg: var(--c-on-error);
  }
}
</style>
