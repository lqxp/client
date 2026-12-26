/**
 * Conversations slice: 1:1 conversations (one per contact), their messages,
 * invitations and safety numbers. Builds the view models of
 * `features/chat/types.ts` from the core's typed data.
 */

import { computed, reactive, readonly } from "vue";
import { accentFor, type AttachmentKind, type ConversationSummary, type MemberView, type MessageView } from "@/features/chat/types";
import { SELF, keepUnchanged, memberOf, messageView, type PeerOf } from "./views";
import { avatars } from "./avatars";
import { call, errorCode } from "../client";
import { conversationId as parseConversationId, isEmoji, messageId as parseMessageId } from "../decode";
import { MESSAGE_PAGE_LIMIT, TYPING_SHOW_MS, type AccountId, type AttachmentDraft, type ContactBadges, type ContactKeyId, type ContactView, type ConversationId, type ConversationPrefs, type InviteCode, type InviteLink, type MessageId, type MessageVersion, type MessageView as CoreMessage, type GroupView, type MemberRef, type OutgoingContent, type QrContent, type QrVerification, type SafetyNumber, type SafetyView } from "../protocol";
import { session } from "./session";
import { shownAccount, shownChat } from "./shown";
import { attachments } from "./attachments";
import { groups } from "./groups";
import { reloadTargets } from "./reloadTargets";
import { pending } from "@/features/deleteforme/store";
import { parseMarkdown, usesMarkdown } from "@/features/markdown/parser";

interface ConversationsState {
  active: ConversationId | null;
  /** The loaded window of each conversation: its newest messages, older pages added on scroll. */
  messages: Map<ConversationId, CoreMessage[]>;
  /** The oldest message of the conversation is loaded. */
  complete: Map<ConversationId, boolean>;
  /** The open conversation's contact is typing (memory only, cleared by a timer). */
  typing: ConversationId | null;
}

const state = reactive<ConversationsState>({
  active: null,
  messages: new Map(),
  complete: new Map(),
  typing: null
});

let typingTimer: ReturnType<typeof setTimeout> | undefined;
/** Groups where a message named us since they were last opened (this tab only). */
const mentioned = reactive(new Set<ConversationId>());

function setTyping(id: ConversationId | null): void {
  clearTimeout(typingTimer);
  state.typing = id;
  if (id) typingTimer = setTimeout(() => (state.typing = null), TYPING_SHOW_MS);
}

/** The core follows typing only in the conversation on screen. */
function followTyping(id: ConversationId | null, account = shownAccount()): void {
  setTyping(null);
  call("conversations.setOpen", { account, contact: id }).catch((error: unknown) => {
    // The worker is gone or logged out: there is no indicator to follow.
    console.warn("open conversation not set", errorCode(error));
  });
}

/** A conversation holds at most 1 000 messages: five full pages, plus one call that finds no more. */
const MAX_PAGE_CALLS = 6;

function contacts(): readonly ContactView[] {
  return session.state.snapshot.contacts;
}

function groupList(): readonly GroupView[] {
  return session.state.snapshot.groups;
}

function contactById(id: ConversationId | null): ContactView | null {
  if (!id) return null;
  return contacts().find((c) => c.conversation === id) ?? null;
}

/** The core's count (`unreadCounts`), carried by every snapshot. */
function unreadOf(id: ConversationId): number {
  return session.state.snapshot.unread.find((u) => u.conversation === id)?.unread ?? 0;
}

/**
 * The open conversation is on screen: its newest message of the contact is
 * seen. Only while the page is visible (the count is what the user has not
 * read, and read receipts follow it when they are on).
 */
/** The message last passed to `markRead` in each conversation: each is marked once. */
const marked = new Map<ConversationId, MessageId>();
/** Views of the open conversation as last shown, by message id (see keepUnchanged). */
let lastViews: ReadonlyMap<string, MessageView> = new Map();

function markSeen(id: ConversationId, account = shownAccount()): void {
  if (state.active !== id || document.visibilityState !== "visible" || unreadOf(id) === 0) return;
  const last = [...(state.messages.get(id) ?? [])].reverse().find((m) => m.author !== "me");
  // Marking the same message again would reload the conversation for nothing, and again after that.
  if (!last || marked.get(id) === last.id) return;
  marked.set(id, last.id);
  call("conversations.markRead", { account, contact: id, upTo: last.id }).then(session.setSnapshot, (error: unknown) => {
    marked.delete(id);
    // Not marked: the count stays, and the next message or visibility change tries again.
    console.warn("markRead refused", error);
  });
}

function trackAttachments(list: readonly CoreMessage[], account: AccountId | null): void {
  attachments.track(list.filter((m) => m.content.type === "attachment").map((m) => m.id), false, account);
}

/** Tallies of the polls on screen, read once each (`pollUpdated` reads one again). */
function trackPolls(id: ConversationId, list: readonly CoreMessage[], account: AccountId | null): void {
  for (const m of list) {
    if (m.content.type === "pollCreate" && !groups.state.polls[m.id]) groups.loadPoll(id, m.id, account).catch((error: unknown) => console.warn("poll not read", errorCode(error)));
  }
}

/**
 * Reloads the newest messages, back to the oldest one already loaded: the
 * window keeps its size, and statuses and messages that arrived meanwhile
 * are fresh. A window that was full stays at its oldest message even when
 * more than a page arrived since.
 */
async function loadMessages(id: ConversationId, account = shownAccount()): Promise<void> {
  const oldest = state.messages.get(id)?.[0]?.id;
  let list: CoreMessage[] = [];
  let complete = false;
  try {
    for (let calls = 0; calls < MAX_PAGE_CALLS; calls++) {
      const page = await call("conversations.page", { account, contact: id, before: list[0]?.id ?? null, limit: MESSAGE_PAGE_LIMIT });
      list = [...page, ...list];
      complete = page.length < MESSAGE_PAGE_LIMIT;
      if (complete || oldest === undefined || page.some((m) => m.id === oldest)) break;
    }
  } catch {
    // Kept as it was; the next event reloads it.
    return;
  }
  // Older pages added while this reload was running stay, unless the reload
  // reached the first message: then a message before it was removed (a
  // moderator's delete) and must not come back.
  const current = state.messages.get(id) ?? [];
  const joint = list[0] ? current.findIndex((m) => m.id === list[0]?.id) : -1;
  if (joint > 0 && !complete) {
    list = [...current.slice(0, joint), ...list];
    complete = state.complete.get(id) ?? complete;
  }
  state.messages.set(id, list);
  state.complete.set(id, complete);
  if (state.active === id) {
    trackAttachments(list, account);
    trackPolls(id, list, account);
    markSeen(id, account);
  }
}

/** Adds the page before the oldest loaded message; false when there is none. */
async function loadOlder(id: ConversationId, account = shownAccount()): Promise<boolean> {
  const list = state.messages.get(id) ?? [];
  const oldest = list[0];
  if (!oldest || state.complete.get(id)) return false;
  let page: CoreMessage[];
  try {
    page = await call("conversations.page", { account, contact: id, before: oldest.id, limit: MESSAGE_PAGE_LIMIT });
  } catch {
    // `notFound`: the oldest loaded message left the conversation's
    // 1 000-message bound meanwhile; the reload starts from the newest.
    await loadMessages(id, account);
    return false;
  }
  const current = state.messages.get(id) ?? [];
  if (current[0]?.id !== oldest.id) return false;
  state.messages.set(id, [...page, ...current]);
  state.complete.set(id, page.length < MESSAGE_PAGE_LIMIT);
  trackAttachments(page, account);
  return page.length > 0;
}

/** The loaded conversation that holds `message`, if any. */
function holderOf(message: MessageId): ConversationId | undefined {
  for (const [id, list] of state.messages) if (list.some((m) => m.id === message)) return id;
  return undefined;
}

/** Shows the conversation an invitation just made, in the account that accepted it only. */
async function opened(id: ConversationId, account: AccountId | null): Promise<void> {
  await session.refresh();
  if (account !== shownAccount()) return;
  state.active = id;
  followTyping(id, account);
  await loadMessages(id, account);
}

/** Reloads every conversation (small numbers of contacts at tier 1). */
async function reloadAll(): Promise<void> {
  await Promise.all([...contacts().map((c) => c.conversation), ...groupList().map((g) => g.conversation)].map((id) => loadMessages(id)));
}

let wired = false;
function wire(): void {
  if (wired) return;
  wired = true;
  session.onEvents((events) => {
    for (const e of events) {
      if (e.type === "typingChanged" && e.conversation === state.active) setTyping(e.typing ? e.conversation : null);
      if (e.type === "mentioned" && e.conversation !== state.active) mentioned.add(e.conversation);
    }
    // A transfer step changes one file's state, not the conversation.
    const files = events.flatMap((e) => (e.type === "attachment" ? [e.message] : []));
    if (files.length) attachments.track(files, true);
    // The channel has its own slice, notifications are the page's and typing changes no message.
    // Only the conversations the batch names: a call signal or a status reloads no other one.
    const targets = reloadTargets(events, holderOf);
    if (targets === "all") void reloadAll();
    else for (const id of targets) void loadMessages(id);
  });
  document.addEventListener("visibilitychange", () => {
    if (state.active) markSeen(state.active);
  });
}

interface Preview {
  text: string;
  unsupported: boolean;
  attachment: AttachmentKind | null;
}

function previewOf(message: CoreMessage): Preview {
  switch (message.content.type) {
    case "text":
      return { text: message.content.body, unsupported: false, attachment: null };
    case "attachment":
      return { text: "", unsupported: false, attachment: message.content.kind === "avatar" ? "file" : message.content.kind };
    case "expiryChange":
    case "deleted":
      return { text: "", unsupported: false, attachment: null };
    case "pollCreate":
      return { text: message.content.question, unsupported: false, attachment: null };
    default:
      return { text: "", unsupported: true, attachment: null };
  }
}

function lastOf(id: ConversationId): { preview: Preview; atMs: number | undefined } {
  const list = state.messages.get(id) ?? [];
  const last = list[list.length - 1];
  return { preview: last ? previewOf(last) : { text: "", unsupported: false, attachment: null }, atMs: last?.sentAtMs };
}

const groupSummaries = computed<ConversationSummary[]>(() =>
  groupList()
    .filter((g) => !g.removed)
    .map((g): ConversationSummary => {
      const { preview, atMs } = lastOf(g.conversation);
      return {
        id: g.conversation,
        title: g.name,
        avatarSrc: groups.imageOf(g.conversation),
        accent: accentFor(g.conversation),
        state: "active",
        verified: false,
        lastText: preview.text,
        lastUnsupported: preview.unsupported,
        lastAttachment: preview.attachment,
        lastAtMs: atMs ?? 0,
        unread: unreadOf(g.conversation),
        kind: "group",
        mention: mentioned.has(g.conversation)
      };
    })
);

const summaries = computed<ConversationSummary[]>(() =>
  [...contacts()
    .map((c): ConversationSummary => {
      const list = state.messages.get(c.conversation) ?? [];
      const last = list[list.length - 1];
      const preview: Preview = last ? previewOf(last) : { text: "", unsupported: false, attachment: null };
      return {
        id: c.conversation,
        title: c.displayName,
        avatarSrc: avatars.of(c.conversation),
        accent: accentFor(c.conversation),
        state: c.state === "active" ? "active" : "awaiting",
        verified: c.verified,
        lastText: preview.text,
        lastUnsupported: preview.unsupported,
        lastAttachment: preview.attachment,
        lastAtMs: last?.sentAtMs ?? c.createdMs,
        unread: unreadOf(c.conversation)
      };
    }), ...groupSummaries.value]
    .sort((a, b) => b.lastAtMs - a.lastAtMs)
);

function toViews(id: ConversationId, list: readonly CoreMessage[]): MessageView[] {
  const contact = contactById(id);
  if (!contact && !groups.groupOf(id)) return [];
  const peer: PeerOf = contact ? memberOf(contact, "", avatars.of(contact.conversation)) : (key) => ({ id: key, displayName: groups.nameOf(id, key) ?? "", avatarSrc: "", accent: accentFor(key) });
  const self: MemberView = { ...SELF, displayName: session.state.snapshot.login ?? "", avatarSrc: avatars.state.own };
  const lookup = { ...attachments.lookup, polls: (m: MessageId) => groups.state.polls[m] };
  return list.map((m) => messageView(m, peer, self, Date.now(), lookup));
}

export const conversations = {
  state: readonly(state),
  summaries,
  activeContact: computed(() => contactById(state.active)),
  activeGroup: computed(() => (state.active ? (groupList().find((g) => g.conversation === state.active) ?? null) : null)),
  activeMessages: computed<MessageView[]>(() => {
    const id = state.active;
    if (!id) return [];
    // messages deleted for me hide at once, before the core call that waits for the undo.
    const views = keepUnchanged(lastViews, toViews(id, (state.messages.get(id) ?? []).filter((m) => !pending.hidden.has(m.id))));
    lastViews = new Map(views.map((v) => [v.id, v]));
    return views;
  }),
  /** What a picture of a chat may show: its last plain words read here; nothing with a timer, a file, an answer, gone or hidden. */
  preview: (id: string): MessageView[] => {
    const known = summaries.value.find((c) => c.id === id);
    if (!known) return [];
    const contact = parseConversationId(id);
    const list = (state.messages.get(contact) ?? []).filter((m) => m.content.type === "text" && m.expiresAtMs === undefined && !pending.hidden.has(m.id));
    return toViews(contact, list.slice(-12)).map((m) => ({ ...m, replyTo: null, threadReplies: 0, reactions: [] }));
  },
  /** The open conversation's messages have been read once (its first message after that arrives with motion). */
  activeLoaded: computed(() => state.active !== null && state.complete.has(state.active)),
  /** False once the oldest message of the open conversation is shown. */
  activeHasOlder: computed(() => state.active !== null && state.complete.get(state.active) === false),
  /** Reads a conversation again (after a change the core reports no event for here). */
  reload: (id: ConversationId, account = shownAccount()): Promise<void> => loadMessages(id, account),
  /** Loads the page before the oldest shown message of the open conversation. */
  loadOlder: async (): Promise<boolean> => (state.active ? loadOlder(state.active) : false),
  /** Reads a thread of the open conversation, with the same member and media views. */
  thread: async (root: string, account = shownAccount()): Promise<MessageView[]> => {
    const contact = state.active;
    if (!contact) return [];
    const list = await call("conversations.thread", { account, contact, root: parseMessageId(root) });
    trackAttachments(list, account);
    trackPolls(contact, list, account);
    return toViews(contact, list);
  },
  start: async () => {
    wire();
    groups.start();
    await reloadAll();
  },
  /** Opens a conversation; `id` comes from a view (validated here). */
  open: async (id: string | null, account = shownAccount()) => {
    if (id === null) {
      state.active = null;
      followTyping(null, account);
      return;
    }
    const contact = parseConversationId(id);
    if (state.active !== contact) attachments.reset();
    state.active = contact;
    mentioned.delete(contact);
    followTyping(contact, account);
    if (groups.groupOf(contact)) await groups.load(contact, account);
    await loadMessages(contact, account);
  },
  /** Sends a file to `contact`, the conversation it was picked in; it shows at once and uploads in the background. */
  sendAttachment: async (contact: ConversationId, draft: AttachmentDraft, account = shownAccount(), shown = shownChat()) => {
    await attachments.send(contact, draft, account, shown);
    await loadMessages(contact, account);
  },
  /**
   * Sends to `contact`, the conversation the text was typed in (never the
   * one open when the send leaves the queue). `replyTo`: a message id from
   * a view (validated here); mentions only in a group.
   */
  send: async (contact: ConversationId, text: string, replyTo: string | null = null, mentions: readonly MemberRef[] = [], everyone = false, silent = false, account = shownAccount(), shown = shownChat()) => {
    const content: Extract<OutgoingContent, { type: "text" }> = { type: "text", body: text };
    // text that uses Markdown travels marked as such; plain text keeps its bytes.
    if (usesMarkdown(parseMarkdown(text))) content.format = "markdown";
    if (replyTo !== null) content.replyTo = parseMessageId(replyTo);
    if (mentions.length) content.mentions = [...mentions];
    if (everyone) content.everyone = true;
    await call("conversations.send", { account, onScreen: shown, contact, content, ...(silent ? { silent: true } : {}) });
    await loadMessages(contact, account);
  },
  /** A new text for one of our own messages; `notEditable` past 24 hours or 10 edits. */
  edit: async (contact: ConversationId, target: string, text: string, account = shownAccount(), shown = shownChat()) => {
    await call("conversations.send", { account, onScreen: shown, contact, content: { type: "edit", target: parseMessageId(target), body: text } });
    await loadMessages(contact, account);
  },
  /** Adds our reaction, or removes it when we have it; false for an emoji outside the allow-list. */
  toggleReaction: async (target: string, emoji: string, account = shownAccount()): Promise<boolean> => {
    const contact = state.active;
    if (!contact || !isEmoji(emoji)) return false;
    const mine = await call("conversations.toggleReaction", { account, contact, target: parseMessageId(target), emoji });
    await loadMessages(contact, account);
    return mine;
  },
  editHistory: (message: string, account = shownAccount()): Promise<MessageVersion[]> => {
    const contact = state.active;
    if (!contact) return Promise.resolve([]);
    return call("conversations.editHistory", { account, contact, message: parseMessageId(message) });
  },
  settingsOf: (id: ConversationId, account = shownAccount()): Promise<ConversationPrefs> => call("settings.conversation", { account, contact: id }),
  setSettings: (id: ConversationId, settings: ConversationPrefs, account = shownAccount()): Promise<ConversationPrefs> =>
    call("settings.setConversation", { account, contact: id, settings }),
  createInvite: (account = shownAccount()): Promise<InviteLink> => call("invites.create", { account }),
  acceptInvite: async (link: string, account = shownAccount()): Promise<ConversationId> => {
    const id = await call("invites.accept", { account, link });
    await opened(id, account);
    return id;
  },
  /** A short code: read aloud or typed, once, for 10 minutes. */
  createInviteCode: (account = shownAccount()): Promise<InviteCode> => call("invites.createCode", { account }),
  acceptInviteCode: async (code: string, account = shownAccount()): Promise<ConversationId> => {
    const id = await call("invites.acceptCode", { account, code });
    await opened(id, account);
    return id;
  },
  /** Deletes one of our messages on every device; `notEditable` past 24 hours by checkpoint time. */
  deleteForEveryone: async (target: string, account = shownAccount()) => {
    const contact = state.active;
    if (!contact) return;
    session.setSnapshot(await call("conversations.deleteForEveryone", { account, contact, target: parseMessageId(target) }));
    await loadMessages(contact, account);
  },
  safetyNumber: (id: ConversationId, account = shownAccount()): Promise<SafetyNumber> => call("contacts.safetyNumber", { account, contact: id }),
  /** What to compare with a contact; its `key` goes back with the answer. */
  safety: (id: ConversationId, account = shownAccount()): Promise<SafetyView> => call("contacts.safety", { account, contact: id }),
  /** `key`: the one of what was compared (`conflict` when it changed since), or `null`: not verified. */
  setVerified: async (id: ConversationId, key: ContactKeyId | null, account = shownAccount()) => {
    session.setSnapshot(await call("contacts.setVerified", { account, contact: id, key }));
    if (key !== null) {
      session.clearKeyAlarm(id);
      session.clearKeyChange(id);
    }
  },
  /** The number of `key` does not match: the contact shows as one whose key changed until a check succeeds. */
  checkFailed: async (id: ConversationId, key: ContactKeyId, account = shownAccount()) => {
    session.setSnapshot(await call("contacts.checkFailed", { account, contact: id, key }));
  },
  /** Draws a new contact key for us here; the contact sees it changed and compares safety numbers again. */
  rotateKey: async (id: ConversationId, account = shownAccount()) => {
    session.setSnapshot(await call("contacts.rotateKey", { account, contact: id }));
    session.noteKeyChange(id, "me");
  },
  /** Compares a scanned code with this conversation's keys; a match marks it verified, a mismatch is a failed check. */
  verifyQr: async (id: ConversationId, scanned: string, account = shownAccount()): Promise<QrVerification> => {
    const { verification, snapshot } = await call("contacts.verifyQr", { account, contact: id, scanned });
    session.setSnapshot(snapshot);
    if (contactById(id)?.verified) session.clearKeyAlarm(id);
    if (verification === "match") session.clearKeyChange(id);
    return verification;
  },
  /** Tells the contact we type (the core sends at most one signal every 3 s, none in the Maximum profile). */
  typing: (account = shownAccount()) => {
    const contact = state.active;
    if (!contact) return;
    call("conversations.typing", { account, contact }).catch((error: unknown) => {
      // Best effort by design: a lost signal only hides the indicator sooner.
      console.warn("typing signal not sent", errorCode(error));
    });
  },
  /** `null` while the core has no badge proofs (`unsupported`): there is nothing to show or offer. */
  badges: (id: ConversationId, account = shownAccount()): Promise<ContactBadges | null> =>
    call("contacts.badges", { account, contact: id }).catch((error: unknown) => {
      if (errorCode(error) === "unsupported") return null;
      throw error;
    }),
  /** Shows a badge of this account to the contact, or stops showing it. */
  setBadge: (id: ConversationId, badge: string, shown: boolean, account = shownAccount()): Promise<ContactBadges> => call("contacts.setBadge", { account, contact: id, badge, shown }),
  /** What a scanned code is (invitation or safety number). */
  decodeQr: (text: string): Promise<QrContent> => call("contacts.decodeQr", { text }),
  /** Blocked on this device: its messages are dropped unseen, nothing is sent to it. */
  block: async (id: ConversationId, account = shownAccount()) => {
    session.setSnapshot(await call("contacts.block", { account, contact: id }));
  },
  unblock: async (id: ConversationId, account = shownAccount()) => {
    session.setSnapshot(await call("contacts.unblock", { account, contact: id }));
    await loadMessages(id, account);
  },
  /** Removes the contact and its conversation from this device. */
  remove: async (id: ConversationId, account = shownAccount()) => {
    session.setSnapshot(await call("contacts.remove", { account, contact: id }));
    state.messages.delete(id);
    state.complete.delete(id);
    if (state.active === id) {
      state.active = null;
      followTyping(null, account);
    }
  },
  reset: () => {
    state.active = null;
    setTyping(null);
    state.messages.clear();
    state.complete.clear();
    marked.clear();
    mentioned.clear();
    groups.reset();
    attachments.reset();
  }
};
