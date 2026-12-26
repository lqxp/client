import type { ExpiryTimer } from "@/qxp2/protocol";
import type { SymbolPaths } from "@/ui/icons/symbols";

/**
 * View models of the chat components. Components receive these as props and
 * report what the user does as events; they never reach a store or the
 * worker themselves. `src/qxp2/store/conversations.ts` builds them from the
 * qxp.2 core; features the core does not carry yet (polls, deletes) have
 * their view model here so their components keep a
 * typed contract until the corresponding capability lands.
 */

/** Accent palette of avatars without an image (classes `avatar--<accent>` in styles.css). */
export const ACCENTS = ["amber", "blue", "green", "olive", "rose", "slate", "teal", "copper"] as const;
export type Accent = (typeof ACCENTS)[number];

/** A deterministic accent for a name (no server data involved). */
export function accentFor(name: string): Accent {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return ACCENTS[hash % ACCENTS.length] ?? "slate";
}

export interface MemberView {
  /** Opaque, local identifier (never a server identifier). */
  id: string;
  displayName: string;
  /** A local `blob:` URL, or "" for initials. */
  avatarSrc: string;
  accent: Accent;
  /** Shown after the name in a group; a bot always carries "bot". */
  badges?: readonly string[];
}

/**
 * Queued (encrypted, not acknowledged) → sent (acknowledged: a promise of
 * the server) → included (under a signed checkpoint: the only proof);
 * received for incoming messages.
 */
export type DeliveryStatus = "queued" | "sent" | "included" | "received";

export type AttachmentKind = "image" | "video" | "audio" | "voice" | "file";

/** Why a part could not be shown (the core's `MediaFailure`). */
export type TransferFailure = "corrupt" | "missing" | "refused" | "cancelled" | "serverRefused" | "groupRefused" | "interrupted" | "notSent";

/**
 * Where one part of a file stands. `url` is a local `blob:` URL of the
 * decrypted bytes, minted with the type the core chose; `null` for a file
 * that is only ever saved, never shown.
 */
export type MediaView =
  | { phase: "loading" }
  | { phase: "uploading"; percent: number; url: string | null }
  | { phase: "remote" }
  | { phase: "scheduled" }
  | { phase: "downloading"; percent: number }
  | { phase: "ready"; show: "image" | "video" | "audio" | "voice" | "save"; url: string | null }
  | { phase: "expired" }
  | { phase: "failed"; failure: TransferFailure };

export interface AttachmentView {
  kind: AttachmentKind;
  /** Only files keep a name; images and videos lose it when sent. */
  name: string | null;
  size: number;
  full: MediaView;
  /** The small image of a photo or a video, when it has one. */
  preview: MediaView | null;
  /** A voice note's length, when the sender gave it. */
  durationMs?: number;
  /** A voice note's amplitudes (0-255), drawn as its waveform; from the sender's recording. */
  waveform?: number[];
}

export interface PollOptionView {
  label: string;
  votes: number;
  mine: boolean;
  /** Who chose it: votes are signed, never anonymous. */
  voters: readonly MemberView[];
}

/** Polls are signed by the voter's leaf: never presented as anonymous. */
export interface PollView {
  question: string;
  options: readonly PollOptionView[];
  multi: boolean;
  totalVotes: number;
  voted: boolean;
  closed: boolean;
  /** Ours and still open. */
  canClose: boolean;
}

export type MessageBody =
  | { kind: "text"; text: string; format: "plain" | "markdown" }
  | { kind: "attachment"; attachment: AttachmentView }
  /** "Alice set messages to disappear after 1 hour": a centred line, not a bubble. */
  | { kind: "timer"; timer: ExpiryTimer }
  | { kind: "poll"; poll: PollView }
  | { kind: "deleted" }
  | { kind: "unsupported" };

export interface ReactionView {
  emoji: string;
  count: number;
  mine: boolean;
}

/**
 * The quoted original of a reply, rebuilt from this device's copy (only its
 * id travels with the reply). `unavailable`: never received here, past the
 * conversation's 1 000 messages, or not of this conversation.
 */
export type ReplyPreview =
  | { state: "text"; messageId: string; author: string; text: string; truncated: boolean }
  | { state: "unsupported"; messageId: string; author: string }
  | { state: "unavailable"; messageId: string };

export interface MessageView {
  id: string;
  author: MemberView;
  own: boolean;
  body: MessageBody;
  /** Sender clock, display only. */
  sentAtMs: number;
  status: DeliveryStatus;
  edited: boolean;
  /** Our own text, young enough by our clock; the core has the last word (checkpoint times). */
  editable: boolean;
  /** Ours, not deleted, young enough by our clock to delete for everyone; the core has the last word. */
  deletable: boolean;
  reactions: readonly ReactionView[];
  replyTo: ReplyPreview | null;
  threadReplies: number;
  /** Delivered, read and who read it, once the core reports receipts (receipts.ts). */
  receipt?: Receipt;
  /** What of it the other person will never read: the message, our last edit or our delete. */
  notSent?: "message" | "edit" | "delete" | "maybeMessage" | "unknown";
  /** Carries the "Forwarded" mark (`content.flags.forwarded`); never says from whom. */
  forwarded?: boolean;
  /** Pinned in its conversation (the pinned bar lists it). */
  pinned?: boolean;
  /** Starred on this device (the "Saved messages" list has it); nobody else sees it. */
  saved?: boolean;
}

/** A pill in the timeline that is not a message: a key verified or changed, a member joined. */
export interface TimelineEvent {
  id: string;
  atMs: number;
  text: string;
  tone: "neutral" | "success" | "warning";
  /** In place of the security icon of its tone. */
  icon?: SymbolPaths;
}

export type Tick = "sending" | "sent" | "delivered" | "read";

export interface Receipt {
  tick: Tick;
  /** Group members who read it; null in a direct chat or when read receipts are off. */
  seenBy: readonly MemberView[] | null;
}

export type ConversationState = "awaiting" | "active";

export interface ConversationSummary {
  id: string;
  title: string;
  avatarSrc: string;
  accent: Accent;
  state: ConversationState;
  verified: boolean;
  lastText: string;
  /** The last message needs a newer version to be read. */
  lastUnsupported: boolean;
  /** The last message is a file of this kind. */
  lastAttachment: AttachmentKind | null;
  lastAtMs: number;
  unread: number;
  /** Groups and channels get a rounded-square avatar. Only direct chats exist in the core today. */
  kind?: "direct" | "group" | "channel";
  /** An unread message names me: the @ badge replaces the counter. */
  mention?: boolean;
  muted?: boolean;
  pinned?: boolean;
  /** Left out of the list until "Archived" is opened. */
  archived?: boolean;
  /** Text typed here and not sent, kept per chat on this device. */
  draft?: string;
  /** The contact's key changed after I verified it. */
  keyChanged?: boolean;
  /** Marked because the numbers did not match, not because the key changed. */
  checkFailed?: boolean;
  /** Badges the contact proved here, at most 2 shown. */
  badges?: readonly string[];
}

/** How sure we are of the contact's key, as the conversation header and info say it. */
export type HeaderTrust = "verified" | "keyChanged" | "checkFailed" | "unverified" | "awaiting" | "blocked";

/** Filter chips above the chats list. */
export type ChatFilter = "all" | "unread" | "groups";

/**
 * One entry of a long-press or right-click menu (a menu from medium windows,
 * an action sheet on phones). Entries with `children` open them in place.
 */
export interface MenuAction {
  id: string;
  label: string;
  icon?: SymbolPaths;
  danger?: boolean;
  /** Drawn after a divider: the destructive end of a menu. */
  separated?: boolean;
  children?: readonly MenuAction[];
}

/** Actions a message offers; each component shows only what it is given. */
export interface MessageCapabilities {
  react: boolean;
  reply: boolean;
  edit: boolean;
  delete: boolean;
}

export const NO_MESSAGE_ACTIONS: MessageCapabilities = { react: false, reply: false, edit: false, delete: false };

export type TrayGroup = "media" | "files" | "interactive" | "voice";

/** One button of the composer's tray. */
export interface TrayItem {
  id: string;
  label: string;
  icon: SymbolPaths;
  group: TrayGroup;
}

/** What the next send does besides a new message: answer one, or replace the text of one of ours. */
export type ComposerContext = { kind: "reply"; author: string; text: string } | { kind: "edit"; text: string };
