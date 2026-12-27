/**
 * Decoders for everything that crosses the worker boundary without a static
 * guarantee: the requests a worker receives and the messages a page
 * receives. The core's own values are
 * typed by the generated declarations; once posted they are plain data
 * again and are checked here. Each returns a typed value or throws
 * `DecodeError`; nothing is cast.
 */

import { RGI_EMOJI } from "@/emoji/rgi";
import {
  CHANNEL_PAGE_LIMIT,
  CONFIG_REFUSALS,
  forAnyAccount,
  isSend,
  isAlarmKind,
  MAX_ATTACHMENT_BYTES,
  MAX_AVATAR_BYTES,
  MAX_GROUP_DESCRIPTION_BYTES,
  MAX_FILE_NAME_BYTES,
  MAX_FORWARD_TARGETS,
  MAX_PINS,
  MEDIA_CACHE_MB,
  MESSAGE_PAGE_LIMIT,
  SEARCH_MAX_OFFSET,
  type AttachmentDraft,
  type ReadableMessage,
  type StoreRepairs,
  type VoiceDraft,
  type AttachmentState,
  type DetectedType,
  type FileKind,
  type ForwardInfo,
  type ForwardedMessage,
  type HouseholdDeviceView,
  type ImportedHistoryView,
  type MediaFailure,
  type MediaId,
  type MediaPart,
  type MediaState,
  type MediaUsage,
  type NotificationContent,
  type RenderDecision,
  type RenderPolicy,
  type SharedMediaKind,
  type SharedMediaPage,
  type ChatFlags,
  type ConversationFlags,
  type UnreadCount,
  type AccountId,
  type AccountSummary,
  type AlarmKind,
  type AppContent,
  type CachedCopy,
  type NamedLink,
  type ProfileBlock,
  type StalledUpload,
  type VoiceHello,
  type Author,
  type AutoDownload,
  type ChannelCounts,
  type ChannelHealth,
  type ChannelModeratorView,
  type ChannelRole,
  type ChannelPage,
  type ChannelPostView,
  type ChannelRemoval,
  type ChannelStatusView,
  type AccountSettings,
  type ConversationPrefs,
  type DeviceOnlySettings,
  type Emoji,
  type EmojiPrefs,
  type ExpiryTimer,
  type MessageFlags,
  type MessageInfo,
  type MessageVersion,
  type NotifyContent,
  type NotifyDetail,
  type RecipientInfo,
  type SeenBy,
  type PrivacyProfile,
  type Quote,
  type ReactionCount,
  type SettingsView,
  type VoiceBitrate,
  type VoiceFrames,
  type BackupFreshness,
  type CallCounts,
  type CallEnd,
  type CallHostEvent,
  type CallHostView,
  type CallLogEntry,
  type CallId,
  type CallMedia,
  type CallMediaRequest,
  type CallRefusal,
  type CallState,
  type ClientConfig,
  type ContactKeyId,
  type ContactState,
  type ContactView,
  type ConversationId,
  type CoreEvent,
  type DeliveryStatus,
  type BackupLogCounts,
  type PollCreate,
  type InviteId,
  type StatusKind,
  type Status,
  type ProfileSharing,
  type Profile,
  type PollView,
  type JoinRule,
  type GroupView,
  type GroupRole,
  type GroupPolicyView,
  type GroupPolicyChange,
  type GroupLinkPreview,
  type GroupMemberView,
  type GroupKind,
  type GroupAbout,
  type GroupDetail,
  type GroupMemberSafety,
  type MemberListFingerprint,
  type GroupChange,
  type ContactProfile,
  type AdminAction,
  type Diagnostics,
  type DiagnosticsView,
  type DropCounts,
  type KtCounts,
  type ErrorCode,
  type FeedCounts,
  type ContactBadges,
  type FeedHeadView,
  type FeedState,
  type FrameCounts,
  type InviteCode,
  type InviteLink,
  type LoopCounts,
  type MediaFlags,
  type MessageId,
  type MessageState,
  type NotSent,
  type MessageView,
  type Op,
  type OutgoingContent,
  type PeerChange,
  type QrContent,
  type QrVerification,
  type ReconnectReason,
  type RecoveryChallenge,
  type RecoveryChange,
  type RelayMessage,
  type ReleaseLogStatus,
  type RestoredBackupView,
  type RestoredContact,
  type SafetyNumber,
  type SafetyQr,
  type SafetyView,
  type Snapshot,
  type StreamChange,
  type StreamKind,
  type CallView,
  type CallPeerView,
  type CallSelfView,
  type UnlockResult,
  type Unreadable,
  type VaultView,
  type WebAuthnParams,
  type WorkerMessage,
  type UnnamedRequest,
  type WorkerRequest,
  errorOf,
  type HeldKey,
  type QxpError
} from "./protocol";
import type { Unlock } from "./keyslot";
import { SCREEN_TIERS } from "@/features/calls/screen";
import { VIDEO_TIERS } from "@/features/calls/tiers";
import { MAX_SLOTS } from "@/features/calls/transform";

export class DecodeError extends Error {
  constructor(readonly path: string) {
    super(`decode: ${path}`);
    this.name = "DecodeError";
  }
}

type Fields = { readonly [key: string]: unknown };

function isFields(value: unknown): value is Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fields(value: unknown, path: string): Fields {
  if (!isFields(value)) throw new DecodeError(path);
  return value;
}

function str(o: Fields, key: string, path: string, max = 64 * 1024): string {
  const v = o[key];
  if (typeof v !== "string" || v.length > max) throw new DecodeError(`${path}.${key}`);
  return v;
}

function num(o: Fields, key: string, path: string): number {
  const v = o[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new DecodeError(`${path}.${key}`);
  return v;
}

function int(o: Fields, key: string, path: string): number {
  const v = num(o, key, path);
  if (!Number.isSafeInteger(v) || v < 0) throw new DecodeError(`${path}.${key}`);
  return v;
}

function bool(o: Fields, key: string, path: string): boolean {
  const v = o[key];
  if (typeof v !== "boolean") throw new DecodeError(`${path}.${key}`);
  return v;
}

function oneOf<T extends string>(o: Fields, key: string, allowed: readonly T[], path: string): T {
  const v = o[key];
  const found = allowed.find((a) => a === v);
  if (found === undefined) throw new DecodeError(`${path}.${key}`);
  return found;
}

function list(value: unknown, path: string, max = 100_000): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new DecodeError(path);
  return value;
}

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const SAFETY_RE = /^\d{60}$/;

// Type predicates mint the branded identifiers: the run-time check is the
// proof, no cast is involved.
function isConversationId(value: unknown): value is ConversationId {
  return typeof value === "string" && ID_RE.test(value);
}
function isMessageId(value: unknown): value is MessageId {
  return typeof value === "string" && ID_RE.test(value);
}
const CONTACT_KEY_RE = /^[A-Za-z0-9_-]{43}$/;
function isMediaId(value: unknown): value is MediaId {
  return typeof value === "string" && ID_RE.test(value);
}
function isContactKeyId(value: unknown): value is ContactKeyId {
  return typeof value === "string" && CONTACT_KEY_RE.test(value);
}
/** The core's allow-list: one fully-qualified RGI emoji of Unicode 18.0, nothing else. */
const RGI_SET: ReadonlySet<string> = new Set(RGI_EMOJI);
export function isEmoji(value: unknown): value is Emoji {
  return typeof value === "string" && RGI_SET.has(value);
}
function emoji(value: unknown, path: string): Emoji {
  if (!isEmoji(value)) throw new DecodeError(path);
  return value;
}
const MAX_RECENT_EMOJI = 24;
const MAX_EMOJI_TONE = 5;
function emojiTone(value: unknown, path: string): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > MAX_EMOJI_TONE) throw new DecodeError(path);
  return value;
}
function emojiPrefs(value: unknown, path: string): EmojiPrefs {
  const o = fields(value, path);
  const recent = list(o["recent"], `${path}.recent`, MAX_RECENT_EMOJI).map((e, i) => emoji(e, `${path}.recent[${i}]`));
  const tone = emojiTone(o["tone"], `${path}.tone`);
  if (tone === null) throw new DecodeError(`${path}.tone`);
  return { recent, tone };
}
function isSafetyNumber(value: unknown): value is SafetyNumber {
  return typeof value === "string" && SAFETY_RE.test(value);
}
const SAFETY_QR_RE = /^QXSN:[A-Za-z0-9_-]{1,512}$/;
function isSafetyQr(value: unknown): value is SafetyQr {
  return typeof value === "string" && SAFETY_QR_RE.test(value);
}
const INVITE_FRAGMENT_RE = /^#\/join\?invite=[A-Za-z0-9_-]{16,128}$/;
function isInviteLink(value: unknown): value is InviteLink {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.search && INVITE_FRAGMENT_RE.test(url.hash);
  } catch {
    return false;
  }
}

const ACCOUNT_RE = /^[0-9a-f]{32}$/;
function isAccountId(value: unknown): value is AccountId {
  return typeof value === "string" && ACCOUNT_RE.test(value);
}

export function accountId(value: unknown): AccountId {
  if (!isAccountId(value)) throw new DecodeError("accountId");
  return value;
}

function shownAccount(value: unknown): AccountId | null {
  return value === null ? null : accountId(value);
}

/** Bytes posted across the boundary (structured clone keeps `Uint8Array`). */
function bytes(o: Fields, key: string, path: string, min: number, max: number): Uint8Array {
  const v = o[key];
  if (!(v instanceof Uint8Array) || v.length < min || v.length > max) throw new DecodeError(`${path}.${key}`);
  return new Uint8Array(v);
}

function nullableBytes(o: Fields, key: string, path: string): Uint8Array | null {
  return o[key] === null ? null : bytes(o, key, path, 1, MAX_AVATAR_BYTES);
}

function nullableInt(o: Fields, key: string, path: string): number | null {
  return o[key] === null ? null : int(o, key, path);
}

const CALL_ID_RE = /^[A-Za-z0-9_-]{43}$/;
function isCallId(value: unknown): value is CallId {
  return typeof value === "string" && CALL_ID_RE.test(value);
}

export function callId(value: unknown): CallId {
  if (!isCallId(value)) throw new DecodeError("callId");
  return value;
}

export function conversationId(value: unknown): ConversationId {
  if (!isConversationId(value)) throw new DecodeError("conversationId");
  return value;
}

function isInviteId(value: unknown): value is InviteId {
  return typeof value === "string" && ID_RE.test(value);
}

export function inviteId(value: unknown): InviteId {
  if (!isInviteId(value)) throw new DecodeError("inviteId");
  return value;
}

export function contactKeyId(value: unknown): ContactKeyId {
  if (!isContactKeyId(value)) throw new DecodeError("contactKeyId");
  return value;
}

export function mediaId(value: unknown): MediaId {
  if (!isMediaId(value)) throw new DecodeError("mediaId");
  return value;
}

export function messageId(value: unknown): MessageId {
  if (!isMessageId(value)) throw new DecodeError("messageId");
  return value;
}

export function safetyNumber(value: unknown): SafetyNumber {
  if (!isSafetyNumber(value)) throw new DecodeError("safetyNumber");
  return value;
}

export function safetyQr(value: unknown): SafetyQr {
  if (!isSafetyQr(value)) throw new DecodeError("safetyQr");
  return value;
}

/** An invitation link of this app: http(s), secret in the `invite` fragment parameter. */
export function inviteLink(value: unknown): InviteLink {
  if (!isInviteLink(value)) throw new DecodeError("inviteLink");
  return value;
}

const CONTACT_STATES: readonly ContactState[] = ["awaitingPeer", "active"];

function contact(value: unknown, path: string): ContactView {
  const o = fields(value, path);
  return {
    conversation: conversationId(o["conversation"]),
    displayName: str(o, "displayName", path, 256),
    verified: bool(o, "verified", path),
    blocked: bool(o, "blocked", path),
    state: oneOf(o, "state", CONTACT_STATES, path),
    keyChanged: bool(o, "keyChanged", path),
    keyChangedMs: o["keyChangedMs"] === undefined || o["keyChangedMs"] === null ? undefined : int(o, "keyChangedMs", path),
    checkFailed: bool(o, "checkFailed", path),
    createdMs: int(o, "createdMs", path)
  };
}

function optionalSeq(o: Fields, path: string): number | undefined {
  const seq = o["seq"];
  if (seq === undefined || seq === null) return undefined;
  if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 0) throw new DecodeError(`${path}.seq`);
  return seq;
}

function deliveryStatus(value: unknown, path: string): DeliveryStatus {
  const o = fields(value, path);
  switch (o["state"]) {
    case "queued":
      return { state: "queued" };
    case "acked":
      return { state: "acked", seq: optionalSeq(o, path) };
    case "included":
      return { state: "included", seq: optionalSeq(o, path) };
    case "received":
      return { state: "received" };
    default:
      throw new DecodeError(`${path}.state`);
  }
}

function author(value: unknown, path: string): Author {
  if (value === "me") return "me";
  const peer = fields(fields(value, path)["peer"], `${path}.peer`);
  return { peer: { leaf: int(peer, "leaf", `${path}.peer`), contactKey: contactKeyId(peer["contactKey"]) } };
}

const TEXT_FORMATS = ["plain", "markdown"] as const;
const FILE_KINDS: readonly FileKind[] = ["file", "image", "video", "audio", "voice", "avatar"];
const TIMERS: readonly ExpiryTimer[] = ["off", "min1", "min5", "hour1", "hour8", "day1", "week1", "week4"];
/** The core keeps a file name of at most 128 UTF-8 bytes: 128 UTF-16 units at most. */
const MAX_NAME_UNITS = MAX_FILE_NAME_BYTES;

/** A message names at most 16 members (`MAX_MENTIONS` of the core). */
const MAX_MENTIONS = 16;

function mentions(value: unknown, path: string): ContactKeyId[] {
  return list(value, path, MAX_MENTIONS).map((m) => contactKeyId(m));
}

/** The core's bounds on a poll: 300 bytes of question, 2 to 10 answers of 100 bytes. */
const MAX_QUESTION_UNITS = 300;
const MAX_OPTION_UNITS = 100;
const MAX_POLL_OPTIONS = 10;

function pollCreate(o: Fields, path: string): PollCreate {
  const poll: PollCreate = {
    question: str(o, "question", path, MAX_QUESTION_UNITS),
    options: list(o["options"], `${path}.options`, MAX_POLL_OPTIONS).map((x, i) => {
      if (typeof x !== "string" || x.length > MAX_OPTION_UNITS) throw new DecodeError(`${path}.options[${i}]`);
      return x;
    }),
    multi: bool(o, "multi", path)
  };
  if (o["closesAtDay"] !== undefined && o["closesAtDay"] !== null) poll.closesAtDay = int(o, "closesAtDay", path);
  return poll;
}

function content(value: unknown, path: string): AppContent {
  const o = fields(value, path);
  switch (o["type"]) {
    case "text": {
      const text: Extract<AppContent, { type: "text" }> = { type: "text", body: str(o, "body", path) };
      if (o["format"] !== undefined) text.format = oneOf(o, "format", TEXT_FORMATS, path);
      if (o["replyTo"] !== undefined) text.replyTo = messageId(o["replyTo"]);
      if (o["threadRoot"] !== undefined) text.threadRoot = messageId(o["threadRoot"]);
      if (o["mentions"] !== undefined) text.mentions = mentions(o["mentions"], `${path}.mentions`);
      if (o["everyone"] !== undefined) text.everyone = bool(o, "everyone", path);
      if (o["flags"] !== undefined) text.flags = messageFlags(o["flags"], `${path}.flags`);
      return text;
    }
    case "deleted":
      return { type: "deleted" };
    case "pollCreate":
      return { type: "pollCreate", ...pollCreate(o, path) };
    case "profile":
      return { type: "profile", displayName: str(o, "displayName", path, 256) };
    case "attachment": {
      const size = int(o, "size", path);
      if (size > MAX_ATTACHMENT_BYTES) throw new DecodeError(`${path}.size`);
      const attachment: Extract<AppContent, { type: "attachment" }> = {
        type: "attachment",
        kind: oneOf(o, "kind", FILE_KINDS, path),
        size,
        expiresMs: int(o, "expiresMs", path),
        hasThumbnail: bool(o, "hasThumbnail", path)
      };
      if (o["name"] !== undefined && o["name"] !== null) attachment.name = str(o, "name", path, MAX_NAME_UNITS);
      if (o["flags"] !== undefined) attachment.flags = messageFlags(o["flags"], `${path}.flags`);
      // the sender's length and waveform of a note (drawn before it is fetched).
      if (o["durationMs"] !== undefined) attachment.durationMs = int(o, "durationMs", path);
      if (o["waveform"] !== undefined) attachment.waveform = waveformOf(o["waveform"], `${path}.waveform`);
      return attachment;
    }
    case "badgeGift": {
      const gift: Extract<AppContent, { type: "badgeGift" }> = { type: "badgeGift", items: list(o["items"], `${path}.items`, 64).map((x, i) => ({ badge: str(fields(x, `${path}.items[${i}]`), "badge", path, 64) })) };
      if (o["open"] !== undefined && o["open"] !== null) gift.open = bool(o, "open", path);
      return gift;
    }
    case "expiryChange":
      return { type: "expiryChange", timer: oneOf(o, "timer", TIMERS, path) };
    case "unsupported":
      return { type: "unsupported", contentType: int(o, "contentType", path), schema: int(o, "schema", path) };
    default:
      throw new DecodeError(`${path}.type`);
  }
}

function quote(value: unknown, path: string): Quote {
  const o = fields(value, path);
  const id = messageId(o["id"]);
  switch (o["type"]) {
    case "text":
      return { type: "text", id, author: author(o["author"], `${path}.author`), snippet: str(o, "snippet", path, 1024), truncated: bool(o, "truncated", path) };
    case "unsupported":
      return { type: "unsupported", id, author: author(o["author"], `${path}.author`) };
    case "unavailable":
      return { type: "unavailable", id };
    default:
      throw new DecodeError(`${path}.type`);
  }
}

/** The core keeps at most 64 distinct emoji on a message. */
const MAX_REACTIONS = 64;

function reactionCount(value: unknown, path: string): ReactionCount {
  const o = fields(value, path);
  return { emoji: emoji(o["emoji"], `${path}.emoji`), count: int(o, "count", path), mine: bool(o, "mine", path) };
}

const NOT_SENT: readonly NotSent[] = ["message", "edit", "delete", "maybeMessage", "unknown"];
const MESSAGE_STATES: readonly MessageState[] = ["sending", "sent", "delivered", "read", "received"];

function message(value: unknown, path: string): MessageView {
  const o = fields(value, path);
  const view: MessageView = {
    id: messageId(o["id"]),
    conversation: conversationId(o["conversation"]),
    author: author(o["author"], `${path}.author`),
    content: content(o["content"], `${path}.content`),
    sentAtMs: int(o, "sentAtMs", path),
    status: oneOf(o, "status", MESSAGE_STATES, path),
    delivery: deliveryStatus(o["delivery"], `${path}.delivery`),
    edited: bool(o, "edited", path),
    reactions: list(o["reactions"], `${path}.reactions`, MAX_REACTIONS).map((r, i) => reactionCount(r, `${path}.reactions[${i}]`)),
    pinned: bool(o, "pinned", path),
    saved: bool(o, "saved", path),
    threadReplies: int(o, "threadReplies", path)
  };
  if (o["quote"] !== undefined) view.quote = quote(o["quote"], `${path}.quote`);
  if (o["expiresAtMs"] !== undefined && o["expiresAtMs"] !== null) view.expiresAtMs = int(o, "expiresAtMs", path);
  if (o["notSent"] !== undefined && o["notSent"] !== null) view.notSent = oneOf(o, "notSent", NOT_SENT, path);
  if (o["seenBy"] !== undefined && o["seenBy"] !== null) view.seenBy = seenBy(o["seenBy"], `${path}.seenBy`);
  return view;
}

/** Room for 1 024 UTF-8 bytes in UTF-16 code units; the core checks the byte bound. */
const MAX_BODY_UNITS = 4096;

function outgoingContent(value: unknown, path: string): OutgoingContent {
  const o = fields(value, path);
  switch (o["type"]) {
    case "text": {
      const text: Extract<OutgoingContent, { type: "text" }> = { type: "text", body: str(o, "body", path, MAX_BODY_UNITS) };
      if (o["format"] !== undefined) text.format = oneOf(o, "format", TEXT_FORMATS, path);
      if (o["replyTo"] !== undefined) text.replyTo = messageId(o["replyTo"]);
      if (o["mentions"] !== undefined) text.mentions = mentions(o["mentions"], `${path}.mentions`);
      if (o["everyone"] !== undefined) text.everyone = bool(o, "everyone", path);
      return text;
    }
    case "edit":
      return { type: "edit", target: messageId(o["target"]), body: str(o, "body", path, MAX_BODY_UNITS) };
    case "reaction":
      return { type: "reaction", target: messageId(o["target"]), emoji: emoji(o["emoji"], `${path}.emoji`), add: bool(o, "add", path) };
    default:
      throw new DecodeError(`${path}.type`);
  }
}

/** An edit history: the original and at most 10 edits. */
const MAX_VERSIONS = 11;

function messageVersion(value: unknown, path: string): MessageVersion {
  const o = fields(value, path);
  return { body: str(o, "body", path, MAX_BODY_UNITS), sentAtMs: int(o, "sentAtMs", path) };
}

const PROFILES: readonly PrivacyProfile[] = ["standard", "maximum"];
const AUTO_DOWNLOADS: readonly AutoDownload[] = ["wifiOnly", "always", "never"];
const NOTIFY: readonly NotifyContent[] = ["newMessageOnly", "off"];
const BITRATES: readonly VoiceBitrate[] = ["kbps16", "kbps24"];

function settings(value: unknown, path: string): AccountSettings {
  const o = fields(value, path);
  return {
    profile: oneOf(o, "profile", PROFILES, path),
    typing: bool(o, "typing", path),
    readReceipts: bool(o, "readReceipts", path),
    defaultTimer: oneOf(o, "defaultTimer", TIMERS, path),
    autoDownload: oneOf(o, "autoDownload", AUTO_DOWNLOADS, path),
    notify: oneOf(o, "notify", NOTIFY, path),
    voiceBitrate: oneOf(o, "voiceBitrate", BITRATES, path)
  };
}

function deviceSettings(value: unknown, path: string): DeviceOnlySettings {
  const o = fields(value, path);
  const mediaCacheMb = int(o, "mediaCacheMb", path);
  if (mediaCacheMb < MEDIA_CACHE_MB.min || mediaCacheMb > MEDIA_CACHE_MB.max) throw new DecodeError(`${path}.mediaCacheMb`);
  const device: DeviceOnlySettings = { notificationsEnabled: bool(o, "notificationsEnabled", path), mediaCacheMb };
  if (o["doNotDisturbUntilMs"] !== undefined && o["doNotDisturbUntilMs"] !== null) device.doNotDisturbUntilMs = int(o, "doNotDisturbUntilMs", path);
  return device;
}

const DETECTED: readonly DetectedType[] = [
  "jpeg", "png", "webp", "gif", "svg", "heif", "avif", "mp4", "quickTime", "webm", "ogg", "m4a", "pdf", "html", "xml", "zip", "voiceMemo", "other"
];
const POLICIES: readonly RenderPolicy[] = ["inlineImage", "inlineVideo", "inlineAudio", "voiceMemo", "downloadOnly", "refused"];
const FAILURES: readonly MediaFailure[] = ["corrupt", "missing", "refused", "cancelled", "serverRefused", "groupRefused", "interrupted", "notSent"];
const MEDIA_PARTS: readonly MediaPart[] = ["full", "thumbnail"];
/** The core names a blob type from its own table, `type/subtype` only. */
const BLOB_TYPE_RE = /^[a-z]+\/[a-z0-9.+-]{1,64}$/;

function renderDecision(value: unknown, path: string): RenderDecision {
  const o = fields(value, path);
  const blobType = str(o, "blobType", path, 80);
  if (!BLOB_TYPE_RE.test(blobType)) throw new DecodeError(`${path}.blobType`);
  return { detected: oneOf(o, "detected", DETECTED, path), policy: oneOf(o, "policy", POLICIES, path), blobType };
}

/** `done` of `total`, both chunk counts the core bounds (a 100 MB file is a few thousand chunks). */
function progress(o: Fields, path: string): { done: number; total: number } {
  const done = int(o, "done", path);
  const total = int(o, "total", path);
  if (done > total) throw new DecodeError(`${path}.done`);
  return { done, total };
}

/** Pieces of a cached part: at most 100 MB in pieces of 15 344 bytes (the smallest segment). */
const MAX_PIECES = 6_518;

function pieceCount(o: Record<string, unknown>, path: string): number {
  const n = int(o, "pieces", path);
  if (n < 1 || n > MAX_PIECES) throw new DecodeError(`${path}.pieces`);
  return n;
}

function mediaState(value: unknown, path: string): MediaState {
  const o = fields(value, path);
  switch (o["state"]) {
    case "uploading": {
      const uploading: Extract<MediaState, { state: "uploading" }> = { state: "uploading", ...progress(o, path) };
      if (o["media"] !== undefined && o["media"] !== null) uploading.media = mediaId(o["media"]);
      return uploading;
    }
    case "remote":
      return { state: "remote" };
    case "scheduled":
      return { state: "scheduled" };
    case "downloading":
      return { state: "downloading", ...progress(o, path) };
    case "checking":
      return { state: "checking", media: mediaId(o["media"]), pieces: pieceCount(o, path) };
    case "ready":
      return { state: "ready", media: mediaId(o["media"]), pieces: pieceCount(o, path), render: renderDecision(o["render"], `${path}.render`) };
    case "expired":
      return { state: "expired" };
    case "failed":
      return { state: "failed", failure: oneOf(o, "failure", FAILURES, path) };
    default:
      throw new DecodeError(`${path}.state`);
  }
}

export function attachmentState(value: unknown, path = "attachmentState"): AttachmentState {
  const o = fields(value, path);
  const state: AttachmentState = { full: mediaState(o["full"], `${path}.full`) };
  if (o["thumbnail"] !== undefined && o["thumbnail"] !== null) state.thumbnail = mediaState(o["thumbnail"], `${path}.thumbnail`);
  return state;
}

export function mediaUsage(value: unknown, path = "mediaUsage"): MediaUsage {
  const o = fields(value, path);
  return { bytes: int(o, "bytes", path), items: int(o, "items", path) };
}

function unreadCount(value: unknown, path: string): UnreadCount {
  const o = fields(value, path);
  return { conversation: conversationId(o["conversation"]), unread: int(o, "unread", path) };
}

/** A nickname holds at most 64 bytes. */
const MAX_NICKNAME_UNITS = 64;

export function chatFlags(value: unknown, path = "chatFlags"): ChatFlags {
  const o = fields(value, path);
  const flags: ChatFlags = { pinned: bool(o, "pinned", path), archived: bool(o, "archived", path), markedUnread: bool(o, "markedUnread", path) };
  if (o["nickname"] !== undefined && o["nickname"] !== null) flags.nickname = str(o, "nickname", path, MAX_NICKNAME_UNITS);
  return flags;
}

function conversationFlags(value: unknown, path: string): ConversationFlags {
  const o = fields(value, path);
  return { conversation: conversationId(o["conversation"]), flags: chatFlags(o["flags"], `${path}.flags`) };
}

/** The first line of a text, at most 120 characters (the core cuts it). */
const MAX_NOTIFICATION_UNITS = 480;

function notificationContent(value: unknown, path: string): NotificationContent {
  const o = fields(value, path);
  switch (o["type"]) {
    case "newMessage":
      return { type: "newMessage" };
    case "sender":
      return { type: "sender", name: str(o, "name", path, 256) };
    case "senderAndText":
      return { type: "senderAndText", name: str(o, "name", path, 256), text: str(o, "text", path, MAX_NOTIFICATION_UNITS) };
    default:
      throw new DecodeError(`${path}.type`);
  }
}

/** What the composer sends: an image it can clean, a file, or a recorded voice note. */
const SENT_KINDS = ["image", "file", "voice"] as const;

/** An Opus frame of a note is at most the constant bitrate allows: 40 bytes at 16 kbit/s, 60 at 24. */
const FRAME_MAX: Readonly<Record<VoiceBitrate, number>> = { kbps16: 40, kbps24: 60 };
const MAX_VOICE_FRAMES = 45_000;

/** 1 to 64 amplitudes, 0-255. */
function waveformOf(value: unknown, path: string): number[] {
  const items = list(value, path, 64);
  if (items.length === 0) throw new DecodeError(path);
  return items.map((v, i) => {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 255) throw new DecodeError(`${path}[${i}]`);
    return v;
  });
}

function voiceDraft(o: Fields, path: string): VoiceDraft {
  if (o["name"] !== null && o["name"] !== undefined) throw new DecodeError(`${path}.name`);
  const bitrate = oneOf(o, "bitrate", BITRATES, path);
  const lengths = bytes(o, "lengths", path, 1, MAX_VOICE_FRAMES);
  const frames = bytes(o, "frames", path, 1, MAX_VOICE_FRAMES * FRAME_MAX[bitrate]);
  let total = 0;
  for (const n of lengths) {
    if (n === 0 || n > FRAME_MAX[bitrate]) throw new DecodeError(`${path}.lengths`);
    total += n;
  }
  if (total !== frames.length) throw new DecodeError(`${path}.lengths`);
  return { kind: "voice", bitrate, frames, lengths, waveform: waveformOf(o["waveform"], `${path}.waveform`) };
}

/** A picked file as the page hands it to the worker. */
function attachmentDraft(value: unknown, path: string): AttachmentDraft {
  const o = fields(value, path);
  const kind = oneOf(o, "kind", SENT_KINDS, path);
  if (kind === "voice") return voiceDraft(o, path);
  const name = o["name"] === null ? null : str(o, "name", path, MAX_NAME_UNITS);
  if (name !== null && kind !== "file") throw new DecodeError(`${path}.name`);
  return {
    kind,
    mime: str(o, "mime", path, 127),
    name,
    bytes: bytes(o, "bytes", path, 1, MAX_ATTACHMENT_BYTES)
  };
}

/** A received note's frames, as the core split them. */
function voiceFrames(value: unknown, path: string): VoiceFrames {
  const o = fields(value, path);
  return {
    bitrate: oneOf(o, "bitrate", BITRATES, path),
    sampleRate: int(o, "sampleRate", path),
    frameUs: int(o, "frameUs", path),
    durationMs: int(o, "durationMs", path),
    lengths: bytes(o, "lengths", path, 1, MAX_VOICE_FRAMES),
    frames: bytes(o, "frames", path, 1, MAX_VOICE_FRAMES * 60)
  };
}

export function settingsView(value: unknown, path = "settings"): SettingsView {
  const o = fields(value, path);
  return { account: settings(o["account"], `${path}.account`), device: deviceSettings(o["device"], `${path}.device`) };
}

const SHARING: readonly ProfileSharing[] = ["full", "nameOnly"];
const NOTIFY_DETAILS: readonly NotifyDetail[] = ["hidden", "sender", "senderAndText"];

export function conversationSettings(value: unknown, path = "conversationSettings"): ConversationPrefs {
  const o = fields(value, path);
  const prefs: ConversationPrefs = { typing: bool(o, "typing", path) };
  if (o["mutedUntilMs"] !== undefined && o["mutedUntilMs"] !== null) prefs.mutedUntilMs = int(o, "mutedUntilMs", path);
  if (o["profile"] !== undefined && o["profile"] !== null) prefs.profile = oneOf(o, "profile", SHARING, path);
  if (o["notifyDetail"] !== undefined && o["notifyDetail"] !== null) prefs.notifyDetail = oneOf(o, "notifyDetail", NOTIFY_DETAILS, path);
  return prefs;
}

const GROUP_KINDS: readonly GroupKind[] = ["classic", "community"];
const GROUP_ROLES: readonly GroupRole[] = ["owner", "admin", "moderator"];
const JOIN_RULES: readonly JoinRule[] = ["inviteOnly", "approval", "open"];
/** Groups hold at most 1 000 people; a log and the bans are bounded by them. */
const MAX_MEMBERS = 1000;
const MAX_LOG = 10_000;
/** Room for a display name of 64 characters. */
const MAX_DISPLAY_UNITS = 256;

function optionalRole(o: Fields, path: string): GroupRole | undefined {
  return optional(o, "role", (f, k) => oneOf(f, k, GROUP_ROLES, path));
}

function groupView(value: unknown, path: string): GroupView {
  const o = fields(value, path);
  const view: GroupView = {
    conversation: conversationId(o["conversation"]),
    name: str(o, "name", path, MAX_DISPLAY_UNITS),
    kind: oneOf(o, "kind", GROUP_KINDS, path),
    timer: oneOf(o, "timer", TIMERS, path),
    members: int(o, "members", path),
    devices: int(o, "devices", path),
    epoch: int(o, "epoch", path),
    removed: bool(o, "removed", path),
    locked: bool(o, "locked", path),
    slowModeS: int(o, "slowModeS", path)
  };
  const behind = optional(o, "behind", (f, k) => bool(f, k, path));
  if (behind !== undefined) view.behind = behind;
  const needsUpdate = optional(o, "needsUpdate", (f, k) => bool(f, k, path));
  if (needsUpdate !== undefined) view.needsUpdate = needsUpdate;
  const role = o["ownRole"] === undefined || o["ownRole"] === null ? undefined : oneOf(o, "ownRole", GROUP_ROLES, path);
  if (role) view.ownRole = role;
  return view;
}

function groupMember(value: unknown, path: string): GroupMemberView {
  const o = fields(value, path);
  const member: GroupMemberView = {
    member: contactKeyId(o["member"]),
    devices: int(o, "devices", path),
    leaves: list(o["leaves"], `${path}.leaves`, MAX_MEMBERS).map((leaf, i) => {
      if (typeof leaf !== "number" || !Number.isInteger(leaf) || leaf < 0 || leaf > 0xffff_ffff) throw new DecodeError(`${path}.leaves[${i}]`);
      return leaf;
    }),
    me: bool(o, "me", path),
    verified: bool(o, "verified", path)
  };
  const name = optional(o, "displayName", (f, k) => str(f, k, path, MAX_DISPLAY_UNITS));
  if (name !== undefined) member.displayName = name;
  const role = optionalRole(o, path);
  if (role) member.role = role;
  const muted = optional(o, "mutedUntilMs", (f, k) => int(f, k, path));
  if (muted !== undefined) member.mutedUntilMs = muted;
  return member;
}

function groupPolicy(value: unknown, path: string): GroupPolicyView {
  const o = fields(value, path);
  return {
    kind: oneOf(o, "kind", GROUP_KINDS, path),
    join: oneOf(o, "join", JOIN_RULES, path),
    locked: bool(o, "locked", path),
    slowModeSeconds: int(o, "slowModeSeconds", path),
    memberCap: int(o, "memberCap", path),
    timer: oneOf(o, "timer", TIMERS, path),
    bans: int(o, "bans", path),
    callsEnabled: bool(o, "callsEnabled", path),
    callsAdminsOnly: bool(o, "callsAdminsOnly", path)
  };
}

function groupLinkPreview(value: unknown, path: string): GroupLinkPreview {
  const o = fields(value, path);
  return {
    title: str(o, "title", path, MAX_DISPLAY_UNITS),
    kind: oneOf(o, "kind", GROUP_KINDS, path),
    approval: bool(o, "approval", path),
    uses: int(o, "uses", path),
    expiresDay: int(o, "expiresDay", path)
  };
}

function adminAction(value: unknown, path: string): AdminAction {
  if (value === "settingsChanged") return "settingsChanged";
  const o = fields(value, path);
  const [tag, ...rest] = Object.keys(o);
  if (tag === undefined || rest.length) throw new DecodeError(path);
  const body = fields(o[tag], `${path}.${tag}`);
  const member = () => contactKeyId(body["member"]);
  switch (tag) {
    case "added":
      return { added: { member: member() } };
    case "removed":
      return { removed: { member: member() } };
    case "banned":
      return { banned: { member: member() } };
    case "unbanned":
      return { unbanned: { member: member() } };
    case "unmuted":
      return { unmuted: { member: member() } };
    case "roleChanged":
      return { roleChanged: { member: member(), role: optionalRole(body, path) } };
    case "muted":
      return { muted: { member: member(), untilMs: int(body, "untilMs", path) } };
    case "messagesDeleted":
      return { messagesDeleted: { count: int(body, "count", path) } };
    default:
      throw new DecodeError(`${path}.${tag}`);
  }
}

function groupAbout(value: unknown, path: string): GroupAbout {
  const o = fields(value, path);
  const description = o["description"] === undefined || o["description"] === null ? null : str(o, "description", path, MAX_GROUP_DESCRIPTION_BYTES);
  return { description, image: o["image"] === undefined ? null : nullableBytes(o, "image", path), hasImage: bool(o, "hasImage", path), mayEdit: bool(o, "mayEdit", path) };
}

export function groupDetail(value: unknown, path = "groupDetail"): GroupDetail {
  const o = fields(value, path);
  return {
    members: list(o["members"], `${path}.members`, MAX_MEMBERS).map((m, i) => groupMember(m, `${path}.members[${i}]`)),
    policy: groupPolicy(o["policy"], `${path}.policy`),
    requests: list(o["requests"], `${path}.requests`, MAX_MEMBERS).map((r, i) => {
      const f = fields(r, `${path}.requests[${i}]`);
      return { request: str(f, "request", path, 64), displayName: str(f, "displayName", path, MAX_DISPLAY_UNITS), invite: inviteId(f["invite"]) };
    }),
    // MAX_INVITES in the core (group/invite.rs).
    links: list(o["links"], `${path}.links`, 16).map((l, i) => {
      const f = fields(l, `${path}.links[${i}]`);
      return { invite: inviteId(f["invite"]), uses: int(f, "uses", path), used: int(f, "used", path), approval: bool(f, "approval", path), expiresDay: int(f, "expiresDay", path) };
    }),
    about: groupAbout(o["about"], `${path}.about`),
    bans: list(o["bans"], `${path}.bans`, MAX_LOG).map((b) => contactKeyId(b)),
    log: list(o["log"], `${path}.log`, MAX_LOG).map((e, i) => {
      const f = fields(e, `${path}.log[${i}]`);
      return { atMs: int(f, "atMs", path), actor: contactKeyId(f["actor"]), action: adminAction(f["action"], `${path}.log[${i}].action`) };
    }),
    names: list(o["names"], `${path}.names`, 2 * MAX_LOG + MAX_MEMBERS).map((n, i) => {
      const pair = list(n, `${path}.names[${i}]`, 2);
      const name = pair[1];
      if (pair.length !== 2 || typeof name !== "string" || name.length > MAX_DISPLAY_UNITS) throw new DecodeError(`${path}.names[${i}]`);
      return [contactKeyId(pair[0]), name];
    }),
    badges: list(o["badges"], `${path}.badges`, MAX_MEMBERS).map((n, i) => {
      const pair = list(n, `${path}.badges[${i}]`, 2);
      if (pair.length !== 2) throw new DecodeError(`${path}.badges[${i}]`);
      return [contactKeyId(pair[0]), badges(pair[1], `${path}.badges[${i}][1]`, MAX_SHOWN_BADGES)];
    }),
    fingerprint: memberListFingerprint(o["fingerprint"], `${path}.fingerprint`)
  };
}

/** Exactly 6 words of the EFF list (none is longer than 9 letters) and the epoch. */
function memberListFingerprint(value: unknown, path: string): MemberListFingerprint {
  const o = fields(value, path);
  const words = list(o["words"], `${path}.words`, 6).map((w, i) => {
    if (typeof w !== "string" || w.length === 0 || w.length > 16) throw new DecodeError(`${path}.words[${i}]`);
    return w;
  });
  if (words.length !== 6) throw new DecodeError(`${path}.words`);
  return { words, epoch: int(o, "epoch", path) };
}

function groupMemberSafety(value: unknown, path: string): GroupMemberSafety {
  const o = fields(value, path);
  const words = list(o["words"], `${path}.words`, 8).map((w, i) => {
    if (typeof w !== "string" || w.length > 16) throw new DecodeError(`${path}.words[${i}]`);
    return w;
  });
  if (words.length !== 8) throw new DecodeError(`${path}.words`);
  return { digits: safetyNumber(o["digits"]), words };
}

export function safetyView(value: unknown, path: string): SafetyView {
  const o = fields(value, path);
  return { ...groupMemberSafety(value, path), key: contactKeyId(o["key"]), qr: safetyQr(o["qr"]) };
}

function pollTally(value: unknown, path: string): PollView {
  const o = fields(value, path);
  const view: PollView = {
    poll: messageId(o["poll"]),
    question: str(o, "question", path, MAX_QUESTION_UNITS),
    options: list(o["options"], `${path}.options`, MAX_POLL_OPTIONS).map((x, i) => {
      const f = fields(x, `${path}.options[${i}]`);
      return { text: str(f, "text", path, MAX_OPTION_UNITS), voters: list(f["voters"], `${path}.voters`, MAX_MEMBERS).map((v) => contactKeyId(v)) };
    }),
    multi: bool(o, "multi", path),
    closed: bool(o, "closed", path),
    voters: int(o, "voters", path),
    ownChoices: int(o, "ownChoices", path),
    canClose: bool(o, "canClose", path)
  };
  const day = optional(o, "closesAtDay", (f, k) => int(f, k, path));
  if (day !== undefined) view.closesAtDay = day;
  return view;
}

const STATUS_KINDS: readonly StatusKind[] = ["online", "idle", "doNotDisturb", "invisible", "busy", "away"];
const MAX_BIO_UNITS = 190;
const MAX_PRONOUN_UNITS = 32;
const MAX_STATUS_UNITS = 64;
const MAX_LINKS_CARRIED = 16;
const MAX_LINK_UNITS_CARRIED = 512;

function status(value: unknown, path: string): Status {
  const o = fields(value, path);
  const s: Status = { kind: oneOf(o, "kind", STATUS_KINDS, path) };
  const text = optional(o, "text", (f, k) => str(f, k, path, MAX_STATUS_UNITS));
  if (text !== undefined) s.text = text;
  const expires = optional(o, "expiresAtMs", (f, k) => int(f, k, path));
  if (expires !== undefined) s.expiresAtMs = expires;
  return s;
}

/** The fields a profile and a contact's shared profile have in common. */
function profileFields(o: Fields, path: string): Profile {
  const profile: Profile = { displayName: str(o, "displayName", path, MAX_DISPLAY_UNITS) };
  const bio = optional(o, "bio", (f, k) => str(f, k, path, MAX_BIO_UNITS));
  if (bio !== undefined) profile.bio = bio;
  const pronouns = optional(o, "pronouns", (f, k) => str(f, k, path, MAX_PRONOUN_UNITS));
  if (pronouns !== undefined) profile.pronouns = pronouns;
  const accent = optional(o, "accent", (f, k) => int(f, k, path));
  if (accent !== undefined) {
    if (accent > 0xffffff) throw new DecodeError(`${path}.accent`);
    profile.accent = accent;
  }
  if (o["status"] !== undefined && o["status"] !== null) profile.status = status(o["status"], `${path}.status`);
  if (o["blocks"] !== undefined && o["blocks"] !== null) profile.blocks = list(o["blocks"], `${path}.blocks`, MAX_BLOCKS).map((b, i) => profileBlock(b, `${path}.blocks[${i}]`));
  const layout = optional(o, "layout", (f, k) => int(f, k, path));
  if (layout !== undefined) profile.layout = layout;
  const shape = optional(o, "pictureShape", (f, k) => int(f, k, path));
  if (shape !== undefined) profile.pictureShape = shape;
  return profile;
}

/** The core keeps at most 32 blocks; a later version's block is carried back untouched. */
const MAX_BLOCKS = 32;
const MAX_UNKNOWN_BLOCK_BYTES = 65_536;

// Only size bounds against abuse of the channel: the core refuses a fifth link, a link that is not plain https, an oversized one.
function profileBlock(value: unknown, path: string): ProfileBlock {
  const o = fields(value, path);
  switch (o["kind"]) {
    case "links":
      return {
        kind: "links",
        links: list(o["links"], `${path}.links`, MAX_LINKS_CARRIED).map((l, i) => {
          const at = `${path}.links[${i}]`;
          const f = fields(l, at);
          const link: NamedLink = { url: str(f, "url", at, MAX_LINK_UNITS_CARRIED) };
          const name = optional(f, "name", (g, k) => str(g, k, at, 256));
          if (name !== undefined) link.name = name;
          return link;
        })
      };
    case "voice": {
      if (o["hello"] === undefined || o["hello"] === null) return { kind: "voice" };
      const at = `${path}.hello`;
      const f = fields(o["hello"], at);
      const hello: VoiceHello = { durationMs: int(f, "durationMs", at), waveform: waveformOf(f["waveform"], `${at}.waveform`) };
      if (f["media"] !== undefined && f["media"] !== null) hello.media = mediaId(f["media"]);
      return { kind: "voice", hello };
    }
    case "timeZone":
      return { kind: "timeZone", zone: str(o, "zone", path, 128) };
    case "friends":
    case "kers":
    case "badges":
      return { kind: o["kind"] };
    case "unknown":
      return { kind: "unknown", code: int(o, "code", path), data: list(o["data"], `${path}.data`, MAX_UNKNOWN_BLOCK_BYTES).map((x) => int({ x }, "x", path)) };
    default:
      throw new DecodeError(`${path}.kind`);
  }
}

/** A sent file the core takes up again after a reload. */
export function stalledUpload(value: unknown, path = "upload"): StalledUpload {
  const o = fields(value, path);
  const copy = (v: unknown, at: string): CachedCopy => {
    const f = fields(v, at);
    const pieces = int(f, "pieces", at);
    // A 100 MB file is a few thousand pieces.
    if (pieces > 65_536) throw new DecodeError(`${at}.pieces`);
    return { media: mediaId(f["media"]), pieces };
  };
  const upload: StalledUpload = { message: messageId(o["message"]), full: copy(o["full"], `${path}.full`) };
  if (o["thumbnail"] !== undefined && o["thumbnail"] !== null) upload.thumbnail = copy(o["thumbnail"], `${path}.thumbnail`);
  return upload;
}

export function profile(value: unknown, path = "profile"): Profile {
  return profileFields(fields(value, path), path);
}

function contactProfile(value: unknown, path: string): ContactProfile {
  const o = fields(value, path);
  const shared: ContactProfile = profileFields(o, path);
  if (o["avatar"] !== undefined && o["avatar"] !== null) shared.avatar = mediaId(o["avatar"]);
  if (o["banner"] !== undefined && o["banner"] !== null) shared.banner = mediaId(o["banner"]);
  return shared;
}

function groupChange(value: unknown, path: string): GroupChange {
  const o = fields(value, path);
  const member = () => contactKeyId(o["member"]);
  switch (o["kind"]) {
    case "remove":
    case "ban":
    case "unban":
      return { kind: o["kind"], member: member() };
    case "role":
      return { kind: "role", member: member(), role: o["role"] === null ? null : oneOf(o, "role", GROUP_ROLES, path) };
    case "mute":
      return { kind: "mute", member: member(), untilMs: nullableInt(o, "untilMs", path) };
    case "decide":
      return { kind: "decide", request: str(o, "request", path, 64), accept: bool(o, "accept", path) };
    case "policy": {
      const c = fields(o["change"], `${path}.change`);
      const change: GroupPolicyChange = {};
      if (c["join"] !== undefined) change.join = oneOf(c, "join", JOIN_RULES, path);
      if (c["locked"] !== undefined) change.locked = bool(c, "locked", path);
      if (c["slowModeSeconds"] !== undefined) change.slowModeSeconds = int(c, "slowModeSeconds", path);
      if (c["memberCap"] !== undefined) change.memberCap = int(c, "memberCap", path);
      if (c["callsEnabled"] !== undefined) change.callsEnabled = bool(c, "callsEnabled", path);
      if (c["callsAdminsOnly"] !== undefined) change.callsAdminsOnly = bool(c, "callsAdminsOnly", path);
      return { kind: "policy", change };
    }
    case "timer":
      return { kind: "timer", timer: oneOf(o, "timer", TIMERS, path) };
    case "delete":
      return { kind: "delete", targets: list(o["targets"], `${path}.targets`, 16).map((t) => messageId(t)) };
    case "leave":
      return { kind: "leave" };
    case "revokeLink":
      return { kind: "revokeLink", invite: inviteId(o["invite"]) };
    case "description":
      return { kind: "description", description: str(o, "description", path, MAX_GROUP_DESCRIPTION_BYTES) };
    case "image":
      return { kind: "image", image: nullableBytes(o, "image", path) };
    default:
      throw new DecodeError(`${path}.kind`);
  }
}

const CHANNEL_HEALTH: readonly ChannelHealth[] = ["ok", "splitView", "withheld", "awaitingWitnesses", "notWitnessed", "stale"];
const REMOVALS: readonly ChannelRemoval[] = ["moderator", "owner"];
/** A channel post holds at most a few KiB of text; names are short. */
const MAX_POST_UNITS = 16 * 1024;

/** An optional field of a core view: `undefined` (or `null` once posted) when absent. */
function optional<T>(o: Fields, key: string, read: (o: Fields, key: string) => T): T | undefined {
  return o[key] === undefined || o[key] === null ? undefined : read(o, key);
}

export function channelStatus(value: unknown, path = "channel"): ChannelStatusView {
  const o = fields(value, path);
  return {
    channel: str(o, "channel", path, 128),
    name: optional(o, "name", (f, k) => str(f, k, path, 256)),
    description: optional(o, "description", (f, k) => str(f, k, path, MAX_POST_UNITS)),
    open: bool(o, "open", path),
    health: oneOf(o, "health", CHANNEL_HEALTH, path),
    treeSize: int(o, "treeSize", path),
    headTimeMs: optional(o, "headTimeMs", (f, k) => int(f, k, path)),
    posts: int(o, "posts", path)
  };
}

function channelPost(value: unknown, path: string): ChannelPostView {
  const o = fields(value, path);
  return {
    index: int(o, "index", path),
    author: str(o, "author", path, 256),
    moderator: str(o, "moderator", path, 128),
    mine: bool(o, "mine", path),
    day: int(o, "day", path),
    replyTo: optional(o, "replyTo", (f, k) => int(f, k, path)),
    text: str(o, "text", path, MAX_POST_UNITS),
    removed: o["removed"] === undefined || o["removed"] === null ? undefined : oneOf(o, "removed", REMOVALS, path)
  };
}

export function channelPage(value: unknown, path = "channelPage"): ChannelPage {
  const o = fields(value, path);
  return {
    posts: list(o["posts"], `${path}.posts`, CHANNEL_PAGE_LIMIT).map((p, i) => channelPost(p, `${path}.posts[${i}]`)),
    before: optional(o, "before", (f, k) => int(f, k, path))
  };
}

/** A channel id (base64url of 32 bytes) or `null` for the default channel. */
function channelRef(o: Fields, key: string, path: string): string | null {
  return o[key] === null || o[key] === undefined ? null : channelId(o, key, path);
}

function channelId(o: Fields, key: string, path: string): string {
  const id = str(o, key, path, 64);
  if (!CHANNEL_ID_RE.test(id)) throw new DecodeError(`${path}.${key}`);
  return id;
}

const CHANNEL_ID_RE = /^[A-Za-z0-9_-]{43}$/;
const CHANNEL_ROLES: readonly ChannelRole[] = ["owner", "moderator"];
/** Most moderators one channel shows (the core bounds its certificates). */
const MAX_CHANNEL_MODERATORS = 1000;
/** Largest root key file the core seals. */
const MAX_KEY_FILE_BYTES = 4096;
/** The core follows at most 64 channels. */
const MAX_FOLLOWED = 64;

function channelModerator(value: unknown, path: string): ChannelModeratorView {
  const o = fields(value, path);
  return { moderator: str(o, "moderator", path, 128), name: str(o, "name", path, 256), revoked: bool(o, "revoked", path) };
}

function channelLimit(o: Fields, path: string): number {
  const limit = int(o, "limit", path);
  if (limit < 1 || limit > CHANNEL_PAGE_LIMIT) throw new DecodeError(`${path}.limit`);
  return limit;
}

const SHARED_MEDIA_KINDS: readonly SharedMediaKind[] = ["media", "files", "links", "voice"];
/** The core's bounds: messages a page, links a message, bytes a link. */
const SHARED_MEDIA_PAGE = 100;
const SHARED_MEDIA_LINKS = 16;
const SHARED_MEDIA_LINK_BYTES = 512;

function sharedMediaLimit(o: Fields, path: string): number {
  const limit = int(o, "limit", path);
  if (limit < 1 || limit > SHARED_MEDIA_PAGE) throw new DecodeError(`${path}.limit`);
  return limit;
}

function pageLimit(o: Fields, path: string): number {
  const limit = int(o, "limit", path);
  if (limit < 1 || limit > MESSAGE_PAGE_LIMIT) throw new DecodeError(`${path}.limit`);
  return limit;
}

const BADGE_RE = /^[a-z0-9_-]{1,32}$/;
/** As the core bounds them (`badgeList()`: at most 17). */
const MAX_BADGES = 17;

function badgeName(value: unknown, path: string): string {
  if (typeof value !== "string" || !BADGE_RE.test(value)) throw new DecodeError(path);
  return value;
}

function badges(value: unknown, path: string, max = MAX_BADGES): string[] {
  return list(value, path, max).map((b, i) => badgeName(b, `${path}[${i}]`));
}

/** As the core bounds them: two shown per conversation and sender. */
const MAX_SHOWN_BADGES = 2;

function contactBadges(value: unknown, path: string): ContactBadges {
  const o = fields(value, path);
  return { shown: badges(o["shown"], `${path}.shown`, MAX_SHOWN_BADGES), peer: badges(o["peer"], `${path}.peer`, MAX_SHOWN_BADGES) };
}

function feedHead(value: unknown, path: string): FeedHeadView {
  const o = fields(value, path);
  return {
    initialized: bool(o, "initialized", path),
    epoch: int(o, "epoch", path),
    firstSeq: int(o, "firstSeq", path),
    treeSize: int(o, "treeSize", path)
  };
}

function alarmKind(value: unknown): AlarmKind {
  return isAlarmKind(value) ? value : "unknown";
}

function callMedia(value: unknown, path: string): CallMedia {
  const o = fields(value, path);
  return { audio: bool(o, "audio", path), video: bool(o, "video", path), screen: bool(o, "screen", path) };
}

function callMediaRequest(value: unknown, path: string): CallMediaRequest {
  const o = fields(value, path);
  return { audio: bool(o, "audio", path), video: bool(o, "video", path) };
}

export function mediaFlags(value: unknown, path: string): MediaFlags {
  const o = fields(value, path);
  return {
    microphone: bool(o, "microphone", path),
    camera: bool(o, "camera", path),
    screen: bool(o, "screen", path),
    deafened: bool(o, "deafened", path)
  };
}

const CALL_REFUSALS: readonly CallRefusal[] = ["capacityFull", "tokenInvalid", "sessionFull", "expired", "closed"];
const CALL_END_REASONS: readonly Exclude<CallEnd["reason"], "refused">[] = [
  "hungUp", "remoteHungUp", "declined", "cancelled", "missed", "noAnswer", "answeredElsewhere", "connectionLost", "unreachable", "roomChanged", "removed"
];
const LIVE_CALL_STATES: readonly Exclude<CallState["state"], "ended">[] = ["ringing", "calling", "connecting", "active"];
const PEER_CHANGES: readonly PeerChange[] = ["joined", "left", "verified", "refused"];

function callEnd(value: unknown, path: string): CallEnd {
  const o = fields(value, path);
  if (o["reason"] === "refused") return { reason: "refused", refusal: oneOf(o, "refusal", CALL_REFUSALS, path) };
  return { reason: oneOf(o, "reason", CALL_END_REASONS, path) };
}

/** Entries the core keeps (`maxCallLog`). */
const MAX_CALL_LOG = 200;
const CALL_DIRECTIONS: readonly CallLogEntry["direction"][] = ["outgoing", "incoming"];

export function callLogEntry(value: unknown, path: string): CallLogEntry {
  const o = fields(value, path);
  const expiresMs = optional(o, "expiresMs", (f, k) => int(f, k, path));
  return {
    id: callId(o["id"]),
    conversation: conversationId(o["conversation"]),
    direction: oneOf(o, "direction", CALL_DIRECTIONS, path),
    media: callMedia(o["media"], `${path}.media`),
    end: callEnd(o["end"], `${path}.end`),
    startedMs: int(o, "startedMs", path),
    answered: bool(o, "answered", path),
    durationMs: int(o, "durationMs", path),
    missed: bool(o, "missed", path),
    ...(expiresMs === undefined ? {} : { expiresMs })
  };
}

function callState(value: unknown, path: string): CallState {
  const o = fields(value, path);
  if (o["state"] === "ended") return { state: "ended", end: callEnd(o["end"], `${path}.end`) };
  return { state: oneOf(o, "state", LIVE_CALL_STATES, path) };
}

/** Bounds of the relay's TURN grant and stream lines (qxp-wire `TurnGrant`, `StreamLines`). */
const MAX_TURN_FIELD = 128;
const MAX_TURN_URLS = 16;
const MAX_STREAM_CHANGES = 256;
const TURN_URL_RE = /^turns?:[\x21-\x7e]{1,1022}$/;
const STREAM_KINDS: readonly StreamKind[] = ["audio", "video", "screen"];

function streamChange(value: unknown, path: string): StreamChange {
  const o = fields(value, path);
  const stream = int(o, "stream", path);
  if (o["change"] === "removed") return { change: "removed", stream };
  if (o["change"] !== "added") throw new DecodeError(`${path}.change`);
  return { change: "added", stream, owner: int(o, "owner", path), kind: oneOf(o, "kind", STREAM_KINDS, path), slot: str(o, "slot", path, 16) };
}

function relayMessage(value: unknown, path: string): RelayMessage {
  const o = fields(value, path);
  switch (o["kind"]) {
    case "turn":
      return {
        kind: "turn",
        expires: int(o, "expires", path),
        username: str(o, "username", path, MAX_TURN_FIELD),
        password: str(o, "password", path, MAX_TURN_FIELD),
        urls: list(o["urls"], `${path}.urls`, MAX_TURN_URLS).map((u, i) => {
          if (typeof u !== "string" || !TURN_URL_RE.test(u)) throw new DecodeError(`${path}.urls[${i}]`);
          return u;
        })
      };
    case "answer":
      return { kind: "answer", sdp: str(o, "sdp", path, 16_384) };
    case "streams":
      return { kind: "streams", changes: list(o["changes"], `${path}.changes`, MAX_STREAM_CHANGES).map((c, i) => streamChange(c, `${path}.changes[${i}]`)) };
    case "screen":
      return { kind: "screen", admitted: bool(o, "admitted", path) };
    default:
      throw new DecodeError(`${path}.kind`);
  }
}

function callPeerView(value: unknown, path: string): CallPeerView {
  const o = fields(value, path);
  const peer: CallPeerView = { peer: int(o, "peer", path), verified: bool(o, "verified", path) };
  if (o["leaf"] !== undefined && o["leaf"] !== null) peer.leaf = int(o, "leaf", path);
  if (o["media"] !== undefined && o["media"] !== null) peer.media = mediaFlags(o["media"], `${path}.media`);
  if (o["name"] !== undefined && o["name"] !== null) peer.name = str(o, "name", path, 64);
  return peer;
}

/** Members tracked in one call (the core's `MAX_CALL_PEERS`). */
const MAX_CALL_PEERS = 1000;

function callView(value: unknown, path: string): CallView {
  const o = fields(value, path);
  const view: CallView = {
    call: callId(o["call"]),
    conversation: conversationId(o["conversation"]),
    direction: oneOf(o, "direction", CALL_DIRECTIONS, path),
    state: callState(o["state"], `${path}.state`),
    media: callMedia(o["media"], `${path}.media`),
    createdMs: int(o, "createdMs", path),
    room: bool(o, "room", path),
    group: bool(o, "group", path),
    peers: list(o["peers"], `${path}.peers`, MAX_CALL_PEERS).map((p, i) => callPeerView(p, `${path}.peers[${i}]`))
  };
  if (o["peer"] !== undefined && o["peer"] !== null) view.peer = int(o, "peer", path);
  return view;
}

const SELF_VIEW_CORNERS = ["topStart", "topEnd", "bottomStart", "bottomEnd"] as const;

function callSelfView(value: unknown, path: string): CallSelfView {
  const o = fields(value, path);
  return { hidden: bool(o, "hidden", path), corner: oneOf(o, "corner", SELF_VIEW_CORNERS, path) };
}

const HOST_EVENT_KINDS: readonly CallHostEvent["kind"][] = ["waitingChanged", "admitted", "denied", "removed", "muteRequested", "moved", "keyStalled"];

function callHostEvent(value: unknown, path: string): CallHostEvent {
  const o = fields(value, path);
  const kind = oneOf(o, "kind", HOST_EVENT_KINDS, path);
  return kind === "muteRequested" ? { kind, by: contactKeyId(o["by"]) } : { kind };
}

function callHostView(value: unknown, path: string): CallHostView {
  const o = fields(value, path);
  return {
    waitingRoom: bool(o, "waitingRoom", path),
    host: bool(o, "host", path),
    canJoin: bool(o, "canJoin", path),
    mustAsk: bool(o, "mustAsk", path),
    waitingSelf: bool(o, "waitingSelf", path),
    waiting: list(o["waiting"], `${path}.waiting`, MAX_MEMBERS).map((member) => contactKeyId(member)),
    removed: list(o["removed"], `${path}.removed`, MAX_MEMBERS).map((member) => contactKeyId(member))
  };
}

export function frameCounts(value: unknown, path: string): FrameCounts {
  const o = fields(value, path);
  return {
    encrypted: int(o, "encrypted", path),
    decrypted: int(o, "decrypted", path),
    malformed: int(o, "malformed", path),
    unknownKey: int(o, "unknownKey", path),
    replayed: int(o, "replayed", path),
    authFailed: int(o, "authFailed", path),
    badPadding: int(o, "badPadding", path),
    wrongSender: int(o, "wrongSender", path),
    unverified: int(o, "unverified", path),
    statements: int(o, "statements", path),
    statementsDropped: int(o, "statementsDropped", path),
    statementsRefused: int(o, "statementsRefused", path),
    statementsMissing: int(o, "statementsMissing", path),
    manifests: int(o, "manifests", path),
    manifestsRefused: int(o, "manifestsRefused", path),
    manifestsMissing: int(o, "manifestsMissing", path),
    liveUnverified: int(o, "liveUnverified", path)
  };
}

function coreEvent(value: unknown, path: string): CoreEvent {
  const o = fields(value, path);
  switch (o["type"]) {
    case "conversationAdded":
      return { type: "conversationAdded", conversation: conversationId(o["conversation"]) };
    case "message":
      return { type: "message", conversation: conversationId(o["conversation"]), message: messageId(o["message"]) };
    case "messageChanged":
      return { type: "messageChanged", conversation: conversationId(o["conversation"]), message: messageId(o["message"]) };
    case "channelUpdated":
      return { type: "channelUpdated" };
    case "messagesRead":
      return { type: "messagesRead", conversation: conversationId(o["conversation"]), upTo: messageId(o["upTo"]) };
    case "messagesDelivered":
      return { type: "messagesDelivered", conversation: conversationId(o["conversation"]), upTo: messageId(o["upTo"]) };
    case "messageExpired":
      return { type: "messageExpired", conversation: conversationId(o["conversation"]), message: messageId(o["message"]) };
    case "attachment":
      return { type: "attachment", message: messageId(o["message"]) };
    case "notification":
      return {
        type: "notification",
        conversation: conversationId(o["conversation"]),
        message: messageId(o["message"]),
        unread: int(o, "unread", path),
        content: notificationContent(o["content"], `${path}.content`),
        silent: o["silent"] === undefined ? false : bool(o, "silent", path)
      };
    case "messageStatus":
      return { type: "messageStatus", message: messageId(o["message"]), status: deliveryStatus(o["status"], `${path}.status`) };
    case "alarm": {
      const alarm = alarmKind(o["alarm"]);
      return o["conversation"] === undefined ? { type: "alarm", alarm } : { type: "alarm", alarm, conversation: conversationId(o["conversation"]) };
    }
    case "messagesLost":
      return { type: "messagesLost", fromSlot: int(o, "fromSlot", path), toSlot: int(o, "toSlot", path) };
    case "callIncoming":
      return { type: "callIncoming", call: callId(o["call"]), conversation: conversationId(o["conversation"]), media: callMedia(o["media"], `${path}.media`) };
    case "callMissed":
      return { type: "callMissed", conversation: conversationId(o["conversation"]), media: callMedia(o["media"], `${path}.media`) };
    case "callState":
      return { type: "callState", call: callId(o["call"]), state: callState(o["state"], `${path}.state`) };
    case "callPeer":
      return { type: "callPeer", call: callId(o["call"]), peer: int(o, "peer", path), change: oneOf(o, "change", PEER_CHANGES, path) };
    case "callMediaState":
      return { type: "callMediaState", call: callId(o["call"]), peer: int(o, "peer", path), media: mediaFlags(o["media"], `${path}.media`) };
    case "callRelay":
      return { type: "callRelay", call: callId(o["call"]), message: relayMessage(o["message"], `${path}.message`) };
    case "callHost":
      return { type: "callHost", call: callId(o["call"]), event: callHostEvent(o["event"], `${path}.event`) };
    case "typingChanged":
      return { type: "typingChanged", conversation: conversationId(o["conversation"]), typing: bool(o, "typing", path) };
    case "ownProfileChanged":
      return { type: "ownProfileChanged" };
    case "groupChangeLost": {
      const lost: Extract<CoreEvent, { type: "groupChangeLost" }> = { type: "groupChangeLost", conversation: conversationId(o["conversation"]) };
      if (o["message"] !== undefined && o["message"] !== null) lost.message = messageId(o["message"]);
      return lost;
    }
    case "updateNeeded":
    case "profileChanged":
    case "groupChanged":
    case "joinRequested":
      return { type: o["type"], conversation: conversationId(o["conversation"]) };
    case "mentioned":
      return { type: "mentioned", conversation: conversationId(o["conversation"]), message: messageId(o["message"]) };
    case "pollUpdated":
      return { type: "pollUpdated", conversation: conversationId(o["conversation"]), poll: messageId(o["poll"]) };
    case "groupChangeRefused":
      return { type: "groupChangeRefused", conversation: conversationId(o["conversation"]), by: contactKeyId(o["by"]) };
    case "contactRestored":
      return { type: "contactRestored", contactKey: contactKeyId(o["contactKey"]) };
    case "devicesChanged":
      return { type: "devicesChanged" };
    default:
      throw new DecodeError(`${path}.type`);
  }
}

function feedCounts(value: unknown, path: string): FeedCounts {
  const o = fields(value, path);
  return {
    frames: int(o, "frames", path),
    items: int(o, "items", path),
    checkpoints: int(o, "checkpoints", path),
    verified: int(o, "verified", path),
    rejected: int(o, "rejected", path),
    watchRefused: int(o, "watchRefused", path),
    foreign: int(o, "foreign", path),
    stalls: int(o, "stalls", path),
    repeated: int(o, "repeated", path),
    catchUps: int(o, "catchUps", path),
    epochGaps: int(o, "epochGaps", path),
    epochsUnchecked: int(o, "epochsUnchecked", path),
    checkClockSkews: int(o, "checkClockSkews", path)
  };
}

/** Counters of the core: each named field a non-negative integer. */
function counts<K extends string>(o: Fields, keys: readonly K[], path: string): Record<K, number> {
  const out: Partial<Record<K, number>> = {};
  for (const key of keys) out[key] = int(o, key, path);
  return out as Record<K, number>;
}

/** The same, for counters a core may leave out. */
function someCounts<K extends string>(o: Fields, keys: readonly K[], path: string): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const key of keys) if (o[key] !== undefined) out[key] = int(o, key, path);
  return out;
}

const DROPS = [
  "wrongKey", "mlsRefused", "duplicates", "blocked", "wrongSlot", "counterGapsDropped", "epochKeysExpired", "proofMissing", "tooOld",
  "pendingOverflow", "ownUnprovable", "unsupported", "malformed", "sideUnknown", "badgeProofsRefused", "unknownTarget", "rejectedNotAuthor", "editWindowClosed",
  "overLimit", "attachmentChunksRefused", "attachmentChunksMissing", "parcelsOverflow", "signalsRefused", "signalsUnsent",
  "receiptsIgnored", "receiptsRefused", "receiptsUnsent", "receiptsExpired", "expiredOnArrival", "attachmentsRefused", "mediaJobsDropped", "attachmentsUnassigned",
  "transfersHeldForReserve"
] as const satisfies readonly (keyof DropCounts)[];
const GROUP_DROPS = [
  "groupItemsOverflow", "groupRefused", "groupPolicyRejected", "mentionEveryoneRefused", "pollRefused", "pollVotesAfterClose", "groupHidden",
  "groupOffersDropped", "attachmentResumesDropped", "groupChangesLost", "profileExtrasOrphaned", "itemsDropped"
] as const satisfies readonly (keyof DropCounts)[];

function dropCounts(value: unknown, path: string): DropCounts {
  const o = fields(value, path);
  return { ...counts(o, DROPS, path), ...someCounts(o, GROUP_DROPS, path) };
}

const CHANNEL_COUNTS = [
  "refusedUpdates", "rejectedEntries", "withdrawn", "splitViews", "items", "ignoredItems", "unwitnessed", "witnessTimeouts", "reconnectsDeferred", "postsEvicted", "stale"
] as const satisfies readonly (keyof ChannelCounts)[];

function channelCounts(value: unknown, path: string): ChannelCounts {
  return counts(fields(value, path), CHANNEL_COUNTS, path);
}

const BACKUP_LOG_COUNTS = ["logged", "logFailures", "forgedEntries", "rollbacksRefused", "digestMismatches", "unlogged"] as const satisfies readonly (keyof BackupLogCounts)[];

function callCounts(value: unknown, path: string): CallCounts {
  const o = fields(value, path);
  return {
    forged: int(o, "forged", path),
    replayed: int(o, "replayed", path),
    misdirected: int(o, "misdirected", path),
    malformed: int(o, "malformed", path),
    announcementsRefused: int(o, "announcementsRefused", path),
    messagesDropped: int(o, "messagesDropped", path),
    studioErrors: int(o, "studioErrors", path),
    staleInvites: int(o, "staleInvites", path),
    replayedInvites: int(o, "replayedInvites", path),
    wrongParty: int(o, "wrongParty", path),
    superseded: int(o, "superseded", path),
    elsewhere: int(o, "elsewhere", path),
    crossed: int(o, "crossed", path),
    reinvites: int(o, "reinvites", path)
  };
}

const KT_COUNTS = [
  "logged", "logFailures", "proven", "peerAbsent", "mismatches", "conflicts", "staleEpochs", "withheld", "peerAhead", "rotations", "rotationsLost",
  "peerRotations", "siblingRotations", "restoresAsked", "restoresAccepted", "restoresRefused", "restoresJoined", "restoresDelayed", "restoresFollowed",
  "devicesLogged", "devicesUnknown", "revoked", "revocationsLogged", "revocationFailures", "devicesCertified", "peerDevicesLogged", "peerDevicesUnlogged"
] as const satisfies readonly (keyof KtCounts)[];

/** The core's counters; `lastError` is one of its static error texts. */
function coreDiagnostics(value: unknown, path: string): Diagnostics {
  const o = fields(value, path);
  const lastError = o["lastError"];
  if (lastError !== undefined && lastError !== null && (typeof lastError !== "string" || lastError.length > 256)) throw new DecodeError(`${path}.lastError`);
  return {
    openInvites: int(o, "openInvites", path),
    liveEpochs: int(o, "liveEpochs", path),
    watchEntries: int(o, "watchEntries", path),
    watchLeftOut: int(o, "watchLeftOut", path),
    counterGaps: int(o, "counterGaps", path),
    retryItems: int(o, "retryItems", path),
    pendingDeposits: int(o, "pendingDeposits", path),
    tokens: int(o, "tokens", path),
    feedInitialized: bool(o, "feedInitialized", path),
    feedEpoch: int(o, "feedEpoch", path),
    feedSize: int(o, "feedSize", path),
    unverifiedItems: int(o, "unverifiedItems", path),
    loginRefillFailures: int(o, "loginRefillFailures", path),
    witnessWaits: int(o, "witnessWaits", path),
    staleTokensDropped: int(o, "staleTokensDropped", path),
    staleLogHeads: int(o, "staleLogHeads", path),
    receiptsSent: int(o, "receiptsSent", path),
    receiptsCarried: int(o, "receiptsCarried", path),
    lastError: typeof lastError === "string" ? lastError : undefined,
    feedCounts: feedCounts(o["feedCounts"], `${path}.feedCounts`),
    drops: dropCounts(o["drops"], `${path}.drops`),
    channel: channelCounts(o["channel"], `${path}.channel`),
    ...(o["calls"] === undefined ? {} : { calls: callCounts(o["calls"], `${path}.calls`) }),
    backupLog: counts(fields(o["backupLog"], `${path}.backupLog`), BACKUP_LOG_COUNTS, `${path}.backupLog`),
    kt: counts(fields(o["kt"], `${path}.kt`), KT_COUNTS, `${path}.kt`)
  };
}

function loopCounts(value: unknown, path: string): LoopCounts {
  const o = fields(value, path);
  return {
    connects: int(o, "connects", path),
    syncs: int(o, "syncs", path),
    reconnects: int(o, "reconnects", path),
    connectErrors: int(o, "connectErrors", path),
    quotaRefusals: int(o, "quotaRefusals", path),
    idleReconnects: int(o, "idleReconnects", path),
    pageReconnects: int(o, "pageReconnects", path),
    maintenance: int(o, "maintenance", path),
    maintenanceErrors: int(o, "maintenanceErrors", path),
    channelConnectErrors: int(o, "channelConnectErrors", path),
    channelReconnects: int(o, "channelReconnects", path),
    eventsUnused: int(o, "eventsUnused", path),
    framesDropped: int(o, "framesDropped", path)
  };
}

export function diagnosticsView(value: unknown, path = "diagnostics"): DiagnosticsView {
  const o = fields(value, path);
  return { core: o["core"] === null ? null : coreDiagnostics(o["core"], `${path}.core`), loop: loopCounts(o["loop"], `${path}.loop`) };
}

/** 24 words of the English BIP-39 list (lower-case, 3-8 letters). */
const RECOVERY_WORDS = 24;
const WORD_RE = /^[a-z]{3,8}$/;

/** A recovery challenge as the core drew it: 24 words, 3 ascending positions to type back. */
export function recoveryChallenge(value: unknown, path = "challenge"): RecoveryChallenge {
  const o = fields(value, path);
  const words = list(o["words"], `${path}.words`, RECOVERY_WORDS).map((w, i) => {
    if (typeof w !== "string" || !WORD_RE.test(w)) throw new DecodeError(`${path}.words[${i}]`);
    return w;
  });
  if (words.length !== RECOVERY_WORDS) throw new DecodeError(`${path}.words`);
  const confirm = list(o["confirm"], `${path}.confirm`, 3).map((c, i) => {
    if (typeof c !== "number" || !Number.isSafeInteger(c) || c < 0 || c >= RECOVERY_WORDS) throw new DecodeError(`${path}.confirm[${i}]`);
    return c;
  });
  if (confirm.length !== 3 || confirm.some((c, i) => i > 0 && c <= (confirm[i - 1] ?? -1))) throw new DecodeError(`${path}.confirm`);
  return { words, confirm };
}

/** What a scanned code holds, as `qrDecode` routes it. */
export function qrContent(value: unknown, path = "qr"): QrContent {
  const o = fields(value, path);
  switch (o["kind"]) {
    case "invite":
      return { kind: "invite", link: inviteLink(o["link"]) };
    case "safetyNumber":
      return { kind: "safetyNumber", version: int(o, "version", path) };
    default:
      throw new DecodeError(`${path}.kind`);
  }
}

const QR_VERIFICATIONS: readonly QrVerification[] = ["match", "mismatch"];
const RELEASE_LOG_STATUSES: readonly ReleaseLogStatus[] = ["logged", "notLogged", "belowMinimum"];

export function releaseLogStatus(value: unknown): ReleaseLogStatus {
  const found = RELEASE_LOG_STATUSES.find((s) => s === value);
  if (found === undefined) throw new DecodeError("releaseStatus");
  return found;
}

/** `XXXX-XXXX` over the core's alphabet, Crockford base32 (no I L O U). */
const INVITE_CODE_RE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
/** Expiry of a code: about 10 minutes ahead, never more than a day. */
const MAX_CODE_EXPIRY_MS = 86_400_000;

/** A short invite code as the core made it. */
export function inviteCode(value: unknown, path = "inviteCode", nowMs = Date.now()): InviteCode {
  const o = fields(value, path);
  const code = str(o, "code", path, 9);
  if (!INVITE_CODE_RE.test(code)) throw new DecodeError(`${path}.code`);
  const expiresAtMs = int(o, "expiresAtMs", path);
  if (expiresAtMs > nowMs + MAX_CODE_EXPIRY_MS) throw new DecodeError(`${path}.expiresAtMs`);
  return { code, expiresAtMs };
}

const FRESHNESS: readonly BackupFreshness[] = ["verified", "logged", "unverifiable"];
/** Contacts of a restored address book (the core bounds a backup to a few hundred KiB). */
const MAX_RESTORED_CONTACTS = 10_000;

function restoredContact(value: unknown, path: string): RestoredContact {
  const o = fields(value, path);
  return { displayName: str(o, "displayName", path, 256), verified: bool(o, "verified", path) };
}

/** What `restoreBackup` brought back. */
export function restoredBackup(value: unknown, path = "restored"): RestoredBackupView {
  const o = fields(value, path);
  return {
    version: int(o, "version", path),
    writtenDay: int(o, "writtenDay", path),
    displayName: str(o, "displayName", path, 256),
    contacts: list(o["contacts"], `${path}.contacts`, MAX_RESTORED_CONTACTS).map((c, i) => restoredContact(c, `${path}.contacts[${i}]`)),
    identityRestored: bool(o, "identityRestored", path),
    wordsValid: bool(o, "wordsValid", path),
    freshness: oneOf(o, "freshness", FRESHNESS, path)
  };
}

function clientConfig(value: unknown): ClientConfig {
  const p = "config";
  const o = fields(value, p);
  return {
    guichetUrl: str(o, "guichetUrl", p, 2048),
    posteRpcUrl: str(o, "posteRpcUrl", p, 2048),
    posteFeedUrl: str(o, "posteFeedUrl", p, 2048),
    vitrineUrl: str(o, "vitrineUrl", p, 2048),
    guichetStatic: str(o, "guichetStatic", p, 4096),
    posteStatic: str(o, "posteStatic", p, 4096),
    checkpointKey: str(o, "checkpointKey", p, 4096),
    logKey: str(o, "logKey", p, 4096),
    issuer: str(o, "issuer", p, 253),
    origin: str(o, "origin", p, 253),
    feedId: int(o, "feedId", p),
    inviteBase: str(o, "inviteBase", p, 2048),
    witnesses: list(o["witnesses"], `${p}.witnesses`, MAX_WITNESSES).map((w, i) => {
      if (typeof w !== "string" || w.length > 4096) throw new DecodeError(`${p}.witnesses[${i}]`);
      return w;
    }),
    witnessThreshold: int(o, "witnessThreshold", p),
    // Absent: the core's default applies.
    ...(o["decoyLabels"] === undefined ? {} : { decoyLabels: int(o, "decoyLabels", p) }),
    ...(o["gapAlarmMs"] === undefined ? {} : { gapAlarmMs: int(o, "gapAlarmMs", p) }),
    ...(o["maxWatchLabels"] === undefined ? {} : { maxWatchLabels: int(o, "maxWatchLabels", p) })
  };
}

const MAX_CREDENTIAL = 1024;
/** Bound of a signed configuration file (the server's is a few KiB). */
const MAX_SIGNED_CONFIG = 64 * 1024;
const HEX64_RE = /^[0-9a-f]{64}$/;
/** As the server bounds them (qxp-web `MAX_WITNESSES`). */
const MAX_WITNESSES = 16;

const RECONNECT_REASONS: readonly ReconnectReason[] = ["online", "offline", "visibility"];
/** The relay's limit for one offer (qxp-pons `MAX_SDP_LEN`). */
const MAX_OFFER_SDP = 12_000;
/** A data-channel message: the sender's peer number, then a statement of at most 4 096 bytes. */
const MAX_STATEMENT_MESSAGE = 4 + 4_096;
/** Statements pushed at once (the core keeps at most 8 between takes). */
const MAX_STATEMENTS_PUSHED = 8;
const MAX_PEER = 0xffff_ffff;

/** A request as the page sent it, or `null` when it is not one. */
// acts
/** The core keeps at most 10 pins per conversation (`QxpClient.maxPins()`). */
const MAX_PIN_LIST = MAX_PINS;
/** A boundary guard only: the core lists every starred message it keeps. */
const MAX_SAVED_LIST = 10_000;
/** A group of more than 32 devices exchanges no receipts; the list is bounded by the members. */
const MAX_RECIPIENTS = 1000;
/** A conversation holds at most 1 000 messages. */
const MAX_CONVERSATION_MESSAGES = 1000;

function messageFlags(value: unknown, path: string): MessageFlags {
  const o = fields(value, path);
  const flags: MessageFlags = {};
  for (const key of ["silent", "forwarded", "viewOnce"] as const) if (o[key] !== undefined) flags[key] = bool(o, key, path);
  return flags;
}

function seenBy(value: unknown, path: string): SeenBy {
  const o = fields(value, path);
  return { count: int(o, "count", path), members: list(o["members"], `${path}.members`, MAX_RECIPIENTS).map((m) => contactKeyId(m)) };
}

function optionalMs(o: Fields, key: string, path: string): number | undefined {
  return o[key] === undefined || o[key] === null ? undefined : int(o, key, path);
}

function recipientInfo(value: unknown, path: string): RecipientInfo {
  const o = fields(value, path);
  const info: RecipientInfo = { delivered: bool(o, "delivered", path), read: bool(o, "read", path) };
  if (o["member"] !== undefined && o["member"] !== null) info.member = contactKeyId(o["member"]);
  const deliveredAtMs = optionalMs(o, "deliveredAtMs", path);
  if (deliveredAtMs !== undefined) info.deliveredAtMs = deliveredAtMs;
  const readAtMs = optionalMs(o, "readAtMs", path);
  if (readAtMs !== undefined) info.readAtMs = readAtMs;
  return info;
}

function messageInfo(value: unknown, path: string): MessageInfo {
  const o = fields(value, path);
  return {
    message: messageId(o["message"]),
    status: oneOf(o, "status", MESSAGE_STATES, path),
    sentAtMs: int(o, "sentAtMs", path),
    recipients: list(o["recipients"], `${path}.recipients`, MAX_RECIPIENTS).map((r, i) => recipientInfo(r, `${path}.recipients[${i}]`))
  };
}

/** Longest device name, in bytes (the core's `MAX_DEVICE_NAME_LEN`). */
export const MAX_DEVICE_NAME_BYTES = 64;
/** Most devices the core lists. */
const MAX_HOUSEHOLD_DEVICES = 1024;

function householdDevice(value: unknown, path: string): HouseholdDeviceView {
  const o = fields(value, path);
  return { id: str(o, "id", path, 64), name: str(o, "name", path, 256), addedDay: int(o, "addedDay", path), thisDevice: bool(o, "thisDevice", path) };
}

function importedHistory(value: unknown, path: string): ImportedHistoryView {
  const o = fields(value, path);
  return { source: str(o, "source", path, 256), count: int(o, "count", path), untilMs: int(o, "untilMs", path) };
}

function shortText(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length > 64) throw new DecodeError(path);
  return value;
}

function forwardInfo(value: unknown, path: string): ForwardInfo {
  const o = fields(value, path);
  return { file: bool(o, "file", path), thumbnail: bool(o, "thumbnail", path) };
}

function forwarded(value: unknown, path: string): ForwardedMessage {
  const o = fields(value, path);
  return { source: messageId(o["source"]), conversation: conversationId(o["conversation"]), message: messageId(o["message"]) };
}

function distinctTargets(value: unknown, path: string): ConversationId[] {
  const targets = list(value, path, MAX_FORWARD_TARGETS).map((c) => conversationId(c));
  if (targets.length === 0 || new Set(targets).size !== targets.length) throw new DecodeError(path);
  return targets;
}

function messageIds(value: unknown, path: string): MessageId[] {
  const ids = list(value, path, MAX_CONVERSATION_MESSAGES).map((m) => messageId(m));
  if (ids.length === 0) throw new DecodeError(path);
  return ids;
}

export function decodeRequest(value: unknown): WorkerRequest | null {
  if (!isFields(value)) return null;
  const req = unnamedRequest(value);
  if (!req || forAnyAccount(req)) return req;
  try {
    const account = shownAccount(value["account"]);
    if (!isSend(req)) return { ...req, account };
    return { ...req, account, onScreen: value["onScreen"] === null ? null : conversationId(value["onScreen"]) };
  } catch {
    return null;
  }
}

/** The request without the account and the chat shown it names, which `decodeRequest` reads for all of them. */
function unnamedRequest(value: Fields): UnnamedRequest | null {
  const id = value["id"];
  if (typeof id !== "number" || !Number.isSafeInteger(id)) return null;
  const p = "request";
  try {
    switch (value["op"]) {
      case "init":
        return {
          id,
          op: "init",
          config: clientConfig(value["config"]),
          signedConfig: value["signedConfig"] === null ? null : bytes(value, "signedConfig", p, 1, MAX_SIGNED_CONFIG)
        };
      case "snapshot":
        return { id, op: "snapshot" };
      case "account.register":
        return {
          id,
          op: "account.register",
          login: str(value, "login", p, 256),
          password: str(value, "password", p, MAX_CREDENTIAL),
          displayName: str(value, "displayName", p, 256),
          invite: value["invite"] === null ? null : bytes(value, "invite", p, 32, 32)
        };
      case "account.login":
        return { id, op: "account.login", login: str(value, "login", p, 256), password: str(value, "password", p, MAX_CREDENTIAL) };
      case "account.logout":
        return { id, op: "account.logout" };
      case "account.changePassword":
        return { id, op: "account.changePassword", current: str(value, "current", p, MAX_CREDENTIAL), next: str(value, "next", p, MAX_CREDENTIAL) };
      case "account.delete":
        return { id, op: "account.delete", password: str(value, "password", p, MAX_CREDENTIAL) };
      case "recovery.generate":
        return { id, op: "recovery.generate" };
      case "recovery.replace":
        return { id, op: "recovery.replace" };
      case "recovery.changeSeen":
        return { id, op: "recovery.changeSeen" };
      case "recovery.confirm":
        return {
          id,
          op: "recovery.confirm",
          password: str(value, "password", p, MAX_CREDENTIAL),
          answers: list(value["answers"], `${p}.answers`, 3).map((a, i) => {
            if (typeof a !== "string" || a.length > 32) throw new DecodeError(`${p}.answers[${i}]`);
            return a;
          })
        };
      case "recovery.check":
        return { id, op: "recovery.check", words: str(value, "words", p, 1024) };
      case "recovery.login":
        return {
          id,
          op: "recovery.login",
          login: str(value, "login", p, 256),
          words: str(value, "words", p, 1024),
          newPassword: str(value, "newPassword", p, MAX_CREDENTIAL)
        };
      case "invites.create":
        return { id, op: "invites.create" };
      case "invites.accept":
        return { id, op: "invites.accept", link: str(value, "link", p, 4096) };
      case "invites.createCode":
        return { id, op: "invites.createCode" };
      case "invites.acceptCode":
        return { id, op: "invites.acceptCode", code: str(value, "code", p, 64) };
      case "backup.now":
        return { id, op: "backup.now" };
      case "backup.restore":
        return { id, op: "backup.restore", words: str(value, "words", p, 1024) };
      case "conversations.page":
        return {
          id,
          op: "conversations.page",
          contact: conversationId(value["contact"]),
          before: value["before"] === null ? null : messageId(value["before"]),
          limit: pageLimit(value, p)
        };
      case "conversations.thread":
        return { id, op: "conversations.thread", contact: conversationId(value["contact"]), root: messageId(value["root"]) };
      case "conversations.send":
        return {
          id,
          op: "conversations.send",
          contact: conversationId(value["contact"]),
          content: outgoingContent(value["content"], `${p}.content`),
          ...(value["silent"] === undefined ? {} : { silent: bool(value, "silent", p) })
        };
      case "conversations.toggleReaction":
        return {
          id,
          op: "conversations.toggleReaction",
          contact: conversationId(value["contact"]),
          target: messageId(value["target"]),
          emoji: emoji(value["emoji"], `${p}.emoji`)
        };
      case "conversations.editHistory":
        return { id, op: "conversations.editHistory", contact: conversationId(value["contact"]), message: messageId(value["message"]) };
      case "conversations.selfUpdate":
        return { id, op: "conversations.selfUpdate", contact: conversationId(value["contact"]) };
      case "conversations.markRead":
        return { id, op: "conversations.markRead", contact: conversationId(value["contact"]), upTo: messageId(value["upTo"]) };
      case "emoji.prefs":
        return { id, op: "emoji.prefs", use: value["use"] === null ? null : emoji(value["use"], `${p}.use`), tone: emojiTone(value["tone"], `${p}.tone`), clear: bool(value, "clear", p) };
      case "chatFlags.set":
        return { id, op: "chatFlags.set", contact: conversationId(value["contact"]), flags: chatFlags(value["flags"], `${p}.flags`) };
      case "chatFlags.markRead":
        return { id, op: "chatFlags.markRead", contact: conversationId(value["contact"]) };
      case "chatFlags.clearHistory":
        return { id, op: "chatFlags.clearHistory", contact: conversationId(value["contact"]) };
      case "attachments.send":
        return { id, op: "attachments.send", contact: conversationId(value["contact"]), draft: attachmentDraft(value["draft"], `${p}.draft`) };
      case "attachments.state":
        return { id, op: "attachments.state", message: messageId(value["message"]) };
      case "attachments.fetch":
        return { id, op: "attachments.fetch", message: messageId(value["message"]), part: oneOf(value, "part", MEDIA_PARTS, p) };
      case "attachments.cancel":
        return { id, op: "attachments.cancel", message: messageId(value["message"]) };
      case "groups.prepare":
        return { id, op: "groups.prepare" };
      case "admin.connect":
        return { id, op: "admin.connect", url: str(value, "url", p, 256), key: str(value, "key", p, 64) };
      case "admin.accountBadges":
        return { id, op: "admin.accountBadges", login: str(value, "login", p, 256) };
      case "admin.grant":
        return { id, op: "admin.grant", login: str(value, "login", p, 256), badge: str(value, "badge", p, 32) };
      case "admin.revoke":
        return { id, op: "admin.revoke", login: str(value, "login", p, 256), badge: str(value, "badge", p, 32) };
      case "groups.create":
        return { id, op: "groups.create", name: str(value, "name", p, MAX_DISPLAY_UNITS), kind: oneOf(value, "kind", GROUP_KINDS, p) };
      case "groups.join":
        return { id, op: "groups.join", link: str(value, "link", p, 4096), name: str(value, "name", p, MAX_DISPLAY_UNITS) };
      case "groups.preview":
        return { id, op: "groups.preview", link: str(value, "link", p, 4096) };
      case "groups.invite":
        return { id, op: "groups.invite", group: conversationId(value["group"]), uses: int(value, "uses", p), approval: bool(value, "approval", p), days: int(value, "days", p) };
      case "groups.detail":
        return { id, op: "groups.detail", group: conversationId(value["group"]) };
      case "groups.image":
        return { id, op: "groups.image", group: conversationId(value["group"]) };
      case "groups.change":
        return { id, op: "groups.change", group: conversationId(value["group"]), change: groupChange(value["change"], `${p}.change`) };
      case "polls.create":
        return { id, op: "polls.create", group: conversationId(value["group"]), poll: pollCreate(fields(value["poll"], `${p}.poll`), `${p}.poll`) };
      case "polls.vote":
        return { id, op: "polls.vote", group: conversationId(value["group"]), poll: messageId(value["poll"]), choices: int(value, "choices", p) };
      case "polls.close":
      case "polls.view":
        return { id, op: value["op"], group: conversationId(value["group"]), poll: messageId(value["poll"]) };
      case "profile.get":
        return { id, op: "profile.get" };
      case "profile.set":
        return { id, op: "profile.set", profile: profile(value["profile"], `${p}.profile`) };
      case "profile.contact":
        return { id, op: "profile.contact", contact: conversationId(value["contact"]) };
      case "search.messages": {
        const limit = int(value, "limit", p);
        const offset = int(value, "offset", p);
        if (limit < 1 || limit > 200 || offset > SEARCH_MAX_OFFSET) throw new DecodeError(`${p}.limit`);
        return { id, op: "search.messages", text: str(value, "text", p, 256), conversation: value["conversation"] === null ? null : conversationId(value["conversation"]), limit, offset };
      }
      case "attachments.open":
        return { id, op: "attachments.open", media: mediaId(value["media"]), pieces: pieceCount(value, p) };
      case "attachments.voice":
        return { id, op: "attachments.voice", media: mediaId(value["media"]), pieces: pieceCount(value, p) };
      case "media.usage":
        return { id, op: "media.usage" };
      case "media.shared":
        return {
          id,
          op: "media.shared",
          conversation: conversationId(value["conversation"]),
          kind: oneOf(value, "kind", SHARED_MEDIA_KINDS, p),
          before: value["before"] === null ? null : messageId(value["before"]),
          limit: sharedMediaLimit(value, p)
        };
      case "media.wipe":
        return { id, op: "media.wipe" };
      case "contacts.rotateKey":
        return { id, op: "contacts.rotateKey", contact: conversationId(value["contact"]) };
      case "conversations.deleteForEveryone":
        return { id, op: "conversations.deleteForEveryone", contact: conversationId(value["contact"]), target: messageId(value["target"]) };
      case "profile.avatar":
        return { id, op: "profile.avatar" };
      case "profile.setAvatar":
        return { id, op: "profile.setAvatar", image: nullableBytes(value, "image", p) };
      case "profile.contactAvatar":
        return { id, op: "profile.contactAvatar", contact: conversationId(value["contact"]) };
      case "profile.banner":
        return { id, op: "profile.banner" };
      case "profile.setBanner":
        return { id, op: "profile.setBanner", image: nullableBytes(value, "image", p) };
      case "profile.contactBanner":
        return { id, op: "profile.contactBanner", contact: conversationId(value["contact"]) };
      case "settings.get":
        return { id, op: "settings.get" };
      case "settings.set":
        return { id, op: "settings.set", settings: settings(value["settings"], `${p}.settings`) };
      case "settings.applyProfile":
        return { id, op: "settings.applyProfile", profile: oneOf(value, "profile", PROFILES, p) };
      case "settings.setDevice":
        return { id, op: "settings.setDevice", device: deviceSettings(value["device"], `${p}.device`) };
      case "settings.conversation":
        return { id, op: "settings.conversation", contact: conversationId(value["contact"]) };
      case "settings.setConversation":
        return {
          id,
          op: "settings.setConversation",
          contact: conversationId(value["contact"]),
          settings: conversationSettings(value["settings"], `${p}.settings`)
        };
      case "channel.posts":
        return { id, op: "channel.posts", before: nullableInt(value, "before", p), limit: channelLimit(value, p), channel: channelRef(value, "channel", p) };
      case "channel.status":
        return { id, op: "channel.status", channel: channelRef(value, "channel", p) };
      case "channel.open":
        return { id, op: "channel.open", channel: channelRef(value, "channel", p) };
      case "channel.close":
        return { id, op: "channel.close" };
      case "channel.acknowledgeSplitView":
        return { id, op: "channel.acknowledgeSplitView", channel: channelRef(value, "channel", p) };
      case "channel.followed":
        return { id, op: "channel.followed" };
      case "channel.follow":
        return { id, op: "channel.follow", link: str(value, "link", p, 2048) };
      case "channel.unfollow":
      case "channel.link":
      case "channel.role":
      case "channel.moderatorKey":
      case "channel.moderators":
        return { id, op: value["op"], channel: channelId(value, "channel", p) };
      case "channel.create":
        return { id, op: "channel.create", name: str(value, "name", p, MAX_DISPLAY_UNITS), description: str(value, "description", p, MAX_POST_UNITS), listed: bool(value, "listed", p) };
      case "channel.post":
        return { id, op: "channel.post", channel: channelId(value, "channel", p), text: str(value, "text", p, MAX_POST_UNITS), replyTo: nullableInt(value, "replyTo", p) };
      case "channel.retract":
        return { id, op: "channel.retract", channel: channelId(value, "channel", p), index: int(value, "index", p) };
      case "channel.addModerator":
        return { id, op: "channel.addModerator", channel: channelId(value, "channel", p), key: str(value, "key", p, 4096), name: str(value, "name", p, MAX_DISPLAY_UNITS) };
      case "channel.revokeModerator":
        return { id, op: "channel.revokeModerator", channel: channelId(value, "channel", p), moderator: str(value, "moderator", p, 128) };
      case "channel.exportRootKey":
        return { id, op: "channel.exportRootKey", channel: channelId(value, "channel", p), passphrase: str(value, "passphrase", p, 1024) };
      case "contacts.safetyNumber":
        return { id, op: "contacts.safetyNumber", contact: conversationId(value["contact"]) };
      case "contacts.setVerified":
        return { id, op: "contacts.setVerified", contact: conversationId(value["contact"]), key: value["key"] === null ? null : contactKeyId(value["key"]) };
      case "contacts.confirmKey":
        return { id, op: "contacts.confirmKey", ...heldKey(value) };
      case "contacts.checkFailed":
        return { id, op: "contacts.checkFailed", ...heldKey(value) };
      case "contacts.safety":
        return { id, op: "contacts.safety", contact: conversationId(value["contact"]) };
      case "contacts.verifyQr":
        return { id, op: "contacts.verifyQr", contact: conversationId(value["contact"]), scanned: str(value, "scanned", p, 4096) };
      case "contacts.block":
        return { id, op: "contacts.block", contact: conversationId(value["contact"]) };
      case "contacts.unblock":
        return { id, op: "contacts.unblock", contact: conversationId(value["contact"]) };
      case "contacts.remove":
        return { id, op: "contacts.remove", contact: conversationId(value["contact"]) };
      case "contacts.decodeQr":
        return { id, op: "contacts.decodeQr", text: str(value, "text", p, 4096) };
      case "contacts.badges":
        return { id, op: "contacts.badges", contact: conversationId(value["contact"]) };
      case "contacts.setBadge":
        return { id, op: "contacts.setBadge", contact: conversationId(value["contact"]), badge: badgeName(value["badge"], `${p}.badge`), shown: bool(value, "shown", p) };
      case "conversations.setOpen":
        return { id, op: "conversations.setOpen", contact: value["contact"] === null ? null : conversationId(value["contact"]) };
      case "conversations.typing":
        return { id, op: "conversations.typing", contact: conversationId(value["contact"]) };
      case "release.check": {
        const manifestSha256 = str(value, "manifestSha256", p, 64);
        if (!HEX64_RE.test(manifestSha256)) return null;
        return { id, op: "release.check", version: str(value, "version", p, 64), manifestSha256 };
      }
      case "diagnostics":
        return { id, op: "diagnostics" };
      case "feed.reconnect":
        return { id, op: "feed.reconnect", reason: oneOf(value, "reason", RECONNECT_REASONS, p) };
      case "feed.acknowledgeSplitView":
        return { id, op: "feed.acknowledgeSplitView" };
      case "vault.unlockPassphrase":
        return { id, op: "vault.unlockPassphrase", passphrase: str(value, "passphrase", p, MAX_CREDENTIAL) };
      case "vault.unlockWebAuthn":
        return { id, op: "vault.unlockWebAuthn", secret: bytes(value, "secret", p, 32, 64) };
      case "vault.lock":
        return { id, op: "vault.lock" };
      case "vault.readable":
        return { id, op: "vault.readable" };
      case "vault.setPassphrase":
        return { id, op: "vault.setPassphrase", passphrase: str(value, "passphrase", p, MAX_CREDENTIAL), current: value["current"] === null ? null : currentUnlock(value["current"], `${p}.current`) };
      case "vault.setWebAuthn":
        return {
          id,
          op: "vault.setWebAuthn",
          credentialId: bytes(value, "credentialId", p, 1, 1024),
          prfSalt: bytes(value, "prfSalt", p, 32, 32),
          secret: bytes(value, "secret", p, 32, 64),
          current: currentUnlock(value["current"], `${p}.current`)
        };
      case "vault.removeProtection":
        return { id, op: "vault.removeProtection", kind: oneOf(value, "kind", ["passphrase", "webauthn"], p), current: value["current"] === null ? null : currentUnlock(value["current"], `${p}.current`) };
      case "vault.setAutoLock":
        return { id, op: "vault.setAutoLock", minutes: nullableInt(value, "minutes", p) };
      case "vault.setMaxFailures":
        return { id, op: "vault.setMaxFailures", max: nullableInt(value, "max", p) };
      case "accounts.switch":
        return { id, op: "accounts.switch", account: accountId(value["account"]) };
      case "accounts.add":
        return { id, op: "accounts.add" };
      case "calls.start":
        return { id, op: "calls.start", contact: conversationId(value["contact"]), media: callMediaRequest(value["media"], `${p}.media`) };
      case "calls.startWaiting":
        return { id, op: "calls.startWaiting", contact: conversationId(value["contact"]), media: callMediaRequest(value["media"], `${p}.media`) };
      case "calls.accept":
        return { id, op: "calls.accept", call: callId(value["call"]) };
      case "calls.decline":
        return { id, op: "calls.decline", call: callId(value["call"]) };
      case "calls.hangUp":
        return { id, op: "calls.hangUp", call: callId(value["call"]) };
      case "calls.openMedia":
        return { id, op: "calls.openMedia" };
      case "calls.offer":
        return { id, op: "calls.offer", sdp: str(value, "sdp", p, MAX_OFFER_SDP) };
      case "calls.setMedia":
        return { id, op: "calls.setMedia", media: mediaFlags(value["media"], `${p}.media`) };
      case "calls.setTier": {
        const tier = value["tier"];
        const found = VIDEO_TIERS.find((t) => t === tier);
        if (found === undefined) return null;
        return { id, op: "calls.setTier", tier: found };
      }
      case "calls.frameCounts":
        return { id, op: "calls.frameCounts" };
      case "calls.view":
        return { id, op: "calls.view", call: callId(value["call"]) };
      case "calls.screen":
        return { id, op: "calls.screen" };
      case "calls.setScreenTier": {
        const tier = value["tier"];
        const found = SCREEN_TIERS.find((t) => t === tier);
        const fps = value["fps"];
        if (found === undefined || typeof fps !== "number" || !Number.isInteger(fps) || fps < 1 || fps > 120) return null;
        return { id, op: "calls.setScreenTier", tier: found, fps };
      }
      case "calls.selfView":
        return { id, op: "calls.selfView" };
      case "calls.setSelfView":
        return { id, op: "calls.setSelfView", view: callSelfView(value["view"], `${p}.view`) };
      case "calls.hostView":
        return { id, op: "calls.hostView", call: callId(value["call"]) };
      case "calls.connect":
        return { id, op: "calls.connect", call: callId(value["call"]) };
      case "calls.joinRequest":
        return { id, op: "calls.joinRequest", call: callId(value["call"]) };
      case "calls.muteAll":
        return { id, op: "calls.muteAll", call: callId(value["call"]) };
      case "calls.admit":
        return { id, op: "calls.admit", call: callId(value["call"]), member: contactKeyId(value["member"]) };
      case "calls.deny":
        return { id, op: "calls.deny", call: callId(value["call"]), member: contactKeyId(value["member"]) };
      case "calls.remove":
        return { id, op: "calls.remove", call: callId(value["call"]), member: contactKeyId(value["member"]) };
      case "calls.statement":
        return { id, op: "calls.statement", message: bytes(value, "message", p, 4, MAX_STATEMENT_MESSAGE) };
      case "calls.slotOwner": {
        const slot = int(value, "slot", p);
        const owner = value["owner"] === null ? null : int(value, "owner", p);
        if (slot >= MAX_SLOTS || (owner !== null && owner > MAX_PEER)) return null;
        return { id, op: "calls.slotOwner", slot, owner };
      }
      case "conversations.forwardInfo":
        return { id, op: "conversations.forwardInfo", message: messageId(value["message"]) };
      case "conversations.forward":
        return { id, op: "conversations.forward", message: messageId(value["message"]), targets: distinctTargets(value["targets"], `${p}.targets`) };
      case "pins.pin":
      case "pins.unpin":
        return { id, op: value["op"], conversation: conversationId(value["conversation"]), message: messageId(value["message"]) };
      case "pins.list":
        return { id, op: "pins.list", conversation: conversationId(value["conversation"]) };
      case "saved.set":
        return { id, op: "saved.set", conversation: conversationId(value["conversation"]), message: messageId(value["message"]), saved: bool(value, "saved", p) };
      case "saved.list":
        return { id, op: "saved.list" };
      case "callLog.list":
      case "callLog.clear":
        return { id, op: value["op"] };
      case "callLog.delete":
        return { id, op: "callLog.delete", call: callId(value["call"]) };
      case "conversations.deleteLocal":
        return { id, op: "conversations.deleteLocal", contact: conversationId(value["contact"]), messages: messageIds(value["messages"], `${p}.messages`) };
      // admin
      case "groups.memberSafety":
        return { id, op: "groups.memberSafety", group: conversationId(value["group"]), member: contactKeyId(value["member"]) };
      case "groups.setVerified":
        return { id, op: "groups.setVerified", group: conversationId(value["group"]), member: contactKeyId(value["member"]), verified: bool(value, "verified", p) };
      case "groups.shownBadges":
        return { id, op: "groups.shownBadges", group: conversationId(value["group"]) };
      case "groups.setBadge":
        return { id, op: "groups.setBadge", group: conversationId(value["group"]), badge: badgeName(value["badge"], `${p}.badge`), shown: bool(value, "shown", p) };
      case "conversations.messageInfo":
        return { id, op: "conversations.messageInfo", contact: conversationId(value["contact"]), message: messageId(value["message"]) };
      case "maintenance.now":
        return { id, op: "maintenance.now" };
      case "devices.list":
      case "devices.pairCodes":
      case "devices.pairCode":
      case "devices.pairConfirm":
        return { id, op: value["op"] };
      case "devices.revoke":
        return { id, op: "devices.revoke", device: str(value, "device", p, 64) };
      case "devices.pairStart":
      case "devices.pairFinish":
      case "devices.pairJoined":
        return { id, op: value["op"], name: str(value, "name", p, MAX_DEVICE_NAME_BYTES) };
      case "devices.pairChoose": {
        const index = int(value, "index", p);
        if (index > 2) return null;
        return { id, op: "devices.pairChoose", index };
      }
      case "devices.pairScan":
        return { id, op: "devices.pairScan", code: str(value, "code", p, 64), name: str(value, "name", p, MAX_DEVICE_NAME_BYTES) };
      case "devices.imported":
        return { id, op: "devices.imported", contact: conversationId(value["contact"]) };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

const FEED_STATES: readonly FeedState[] = ["offline", "connecting", "connected", "reconnecting"];
const ERROR_CODES: readonly ErrorCode[] = [
  "invalid", "notAnImage", "unsupported", "unauthorized", "quota", "powRequired", "conflict", "unavailable", "upgrade",
  "notFound", "expired", "credentials", "network", "timeout", "tooLarge", "notLoggedIn", "busy", "notStarted", "untrusted", "locked", "weakPassphrase",
  "blocked", "keyUnconfirmed", "notEditable", "configInvalid", "configRollback", "configKeyChanged", "configExpired", "configSplitView", "configNotLogged", "rollback", "stateCorrupted", "oldStore", "storage", "notKept", "tooManyAccounts", "otherLogin", "internal"
];

function heldKey(value: Fields): HeldKey {
  return { contact: conversationId(value["contact"]), key: contactKeyId(value["key"]) };
}

/**
 * What a failure in the worker tells the page. A refusal for a contact's
 * new key names both, as the core gave them.
 */
export function refusalOf(error: unknown): QxpError {
  const code = errorOf(error);
  return code === "keyUnconfirmed" && isFields(error) ? { code, held: heldKey(fields(error["error"], "error")) } : { code };
}

function qxpError(value: Fields): QxpError {
  const code = oneOf(value, "code", ERROR_CODES, "error");
  return code === "keyUnconfirmed" ? { code, held: heldKey(value["held"] === undefined ? {} : fields(value["held"], "error.held")) } : { code };
}

/** Groups of one account (bounded like the conversations of the core). */
const MAX_GROUPS = 1000;

const RECOVERY_CHANGES = ["asked", "notApplied", "waiting", "applied", "appliedEarlier", "elsewhere"] as const satisfies readonly RecoveryChange[];

function snapshot(value: unknown, path: string): Snapshot {
  const o = fields(value, path);
  const login = o["login"];
  const fingerprint = o["fingerprint"];
  if (login !== null && typeof login !== "string") throw new DecodeError(`${path}.login`);
  if (fingerprint !== null && typeof fingerprint !== "string") throw new DecodeError(`${path}.fingerprint`);
  return {
    loggedIn: bool(o, "loggedIn", path),
    login,
    fingerprint,
    contacts: list(o["contacts"], `${path}.contacts`).map((c, i) => contact(c, `${path}.contacts[${i}]`)),
    pending: int(o, "pending", path),
    badges: badges(o["badges"], `${path}.badges`),
    recoveryRequired: bool(o, "recoveryRequired", path),
    backupEnabled: bool(o, "backupEnabled", path),
    ...(o["recoveryChange"] === undefined ? {} : { recoveryChange: oneOf(o, "recoveryChange", RECOVERY_CHANGES, path) }),
    ...(o["backupNeedsWords"] === undefined ? {} : { backupNeedsWords: bool(o, "backupNeedsWords", path) }),
    ...(o["recoveryUnknown"] === undefined ? {} : { recoveryUnknown: bool(o, "recoveryUnknown", path) }),
    ...(o["profileChoiceDue"] === undefined ? {} : { profileChoiceDue: bool(o, "profileChoiceDue", path) }),
    configSeq: nullableInt(o, "configSeq", path),
    configOutdated: bool(o, "configOutdated", path),
    feedSplitView: bool(o, "feedSplitView", path),
    channel: o["channel"] === null ? null : channelStatus(o["channel"], `${path}.channel`),
    unread: list(o["unread"], `${path}.unread`).map((u, i) => unreadCount(u, `${path}.unread[${i}]`)),
    chatFlags: list(o["chatFlags"], `${path}.chatFlags`).map((f, i) => conversationFlags(f, `${path}.chatFlags[${i}]`)),
    groups: list(o["groups"], `${path}.groups`, MAX_GROUPS).map((g, i) => groupView(g, `${path}.groups[${i}]`)),
    feed: feedHead(o["feed"], `${path}.feed`),
    vault: vaultView(o["vault"], `${path}.vault`)
  };
}

function accountSummary(value: unknown, path: string): AccountSummary {
  const o = fields(value, path);
  const label = o["label"];
  if (label !== null && (typeof label !== "string" || label.length > 256)) throw new DecodeError(`${path}.label`);
  return { id: accountId(o["id"]), label, protected: bool(o, "protected", path), createdMs: int(o, "createdMs", path) };
}

function webauthnParams(value: unknown, path: string): WebAuthnParams | null {
  if (value === null) return null;
  const o = fields(value, path);
  return { credentialId: bytes(o, "credentialId", path, 1, 1024), prfSalt: bytes(o, "prfSalt", path, 32, 32) };
}

function storeRepairs(value: unknown, path: string): StoreRepairs {
  const o = fields(value, path);
  return { repaired: int(o, "repaired", path), lostMessages: int(o, "lostMessages", path), unreadablePages: int(o, "unreadablePages", path) };
}

function readableMessage(value: unknown, path: string): ReadableMessage {
  const o = fields(value, path);
  return { conversation: conversationId(o["conversation"]), fromMe: bool(o, "fromMe", path), sentAtMs: int(o, "sentAtMs", path), text: str(o, "text", path) };
}

function vaultView(value: unknown, path: string): VaultView {
  const o = fields(value, path);
  const account = o["account"];
  return {
    account: shownAccount(account),
    locked: bool(o, "locked", path),
    unreadable: o["unreadable"] === null ? null : oneOf<Unreadable>(o, "unreadable", ["damaged", "newer", "storage"], path),
    refused: o["refused"] === null ? null : oneOf(o, "refused", CONFIG_REFUSALS, path),
    repairs: storeRepairs(o["repairs"], `${path}.repairs`),
    passphrase: bool(o, "passphrase", path),
    webauthn: webauthnParams(o["webauthn"], `${path}.webauthn`),
    autoLockMinutes: nullableInt(o, "autoLockMinutes", path),
    maxFailures: nullableInt(o, "maxFailures", path),
    failures: int(o, "failures", path),
    accounts: list(o["accounts"], `${path}.accounts`, 16).map((a, i) => accountSummary(a, `${path}.accounts[${i}]`))
  };
}

function currentUnlock(value: unknown, path: string): Unlock {
  const o = fields(value, path);
  return oneOf(o, "kind", ["passphrase", "webauthn"], path) === "passphrase"
    ? { kind: "passphrase", passphrase: str(o, "passphrase", path, MAX_CREDENTIAL) }
    : { kind: "webauthn", secret: bytes(o, "secret", path, 32, 64) };
}

const UNLOCK_OUTCOMES: readonly UnlockResult["outcome"][] = ["unlocked", "wrong", "wiped"];

function unlockResult(value: unknown, path: string): UnlockResult {
  const o = fields(value, path);
  return { outcome: oneOf(o, "outcome", UNLOCK_OUTCOMES, path), snapshot: snapshot(o["snapshot"], `${path}.snapshot`) };
}

function eventsOf(value: unknown, path: string): CoreEvent[] {
  return list(value, path).map((e, i) => coreEvent(e, `${path}[${i}]`));
}

const OPS: readonly Op[] = [
  "init", "snapshot", "account.register", "account.login", "account.logout",
  "invites.create", "invites.accept", "conversations.page", "conversations.thread", "conversations.send", "conversations.selfUpdate", "contacts.rotateKey", "conversations.deleteForEveryone",
  "contacts.safetyNumber", "contacts.setVerified", "contacts.confirmKey", "contacts.checkFailed", "diagnostics", "vault.unlockPassphrase", "vault.unlockWebAuthn",
  "vault.lock", "vault.readable", "vault.setPassphrase", "vault.setWebAuthn", "vault.removeProtection", "vault.setAutoLock",
  "vault.setMaxFailures", "accounts.switch", "accounts.add", "account.changePassword", "account.delete",
  "recovery.generate", "recovery.replace", "recovery.confirm", "recovery.changeSeen", "recovery.check", "recovery.login", "contacts.safety", "contacts.verifyQr",
  "contacts.block", "contacts.unblock", "contacts.remove", "contacts.decodeQr", "release.check",
  "invites.createCode", "invites.acceptCode", "backup.now", "backup.restore", "feed.reconnect", "feed.acknowledgeSplitView",
  "conversations.toggleReaction", "conversations.editHistory", "settings.get", "settings.set", "settings.applyProfile",
  "settings.setDevice", "settings.conversation", "settings.setConversation", "channel.posts", "channel.open", "channel.close",
  "channel.acknowledgeSplitView", "channel.status", "channel.followed", "channel.follow", "channel.unfollow", "channel.create", "channel.link", "channel.role",
  "channel.post", "channel.retract", "channel.moderatorKey", "channel.moderators", "channel.addModerator", "channel.revokeModerator", "channel.exportRootKey", "conversations.markRead", "chatFlags.set", "chatFlags.markRead", "chatFlags.clearHistory", "emoji.prefs", "attachments.send", "attachments.state", "attachments.fetch",
  "attachments.cancel", "attachments.open", "attachments.voice", "media.usage", "media.wipe", "media.shared",
  "calls.start", "calls.accept", "calls.decline", "calls.hangUp", "calls.openMedia", "calls.offer", "calls.setMedia", "calls.setTier", "calls.frameCounts",
  "calls.statement", "calls.slotOwner", "calls.view", "calls.screen", "calls.setScreenTier", "calls.selfView", "calls.setSelfView",
  "calls.startWaiting", "calls.hostView", "calls.connect", "calls.joinRequest", "calls.admit", "calls.deny", "calls.muteAll", "calls.remove",
  "contacts.badges", "contacts.setBadge", "conversations.setOpen", "conversations.typing", "profile.avatar", "profile.setAvatar",
  "profile.contactAvatar", "profile.banner", "profile.setBanner", "profile.contactBanner", "groups.prepare", "admin.connect", "admin.accountBadges", "admin.grant", "admin.revoke", "groups.create", "groups.join", "groups.preview", "groups.invite", "groups.detail", "groups.image", "groups.change", "polls.create", "polls.vote",
  "polls.close", "polls.view", "profile.get", "profile.set", "profile.contact",
  "conversations.forwardInfo", "conversations.forward", "pins.pin", "pins.unpin", "pins.list", "saved.set", "saved.list", "callLog.list", "callLog.delete", "callLog.clear", "conversations.deleteLocal",
  "conversations.messageInfo", "maintenance.now",
  "search.messages",
  "devices.list", "devices.revoke", "devices.pairStart", "devices.pairCodes", "devices.pairChoose", "devices.pairFinish",
  "devices.pairScan", "devices.pairCode", "devices.pairConfirm", "devices.pairJoined", "devices.imported",
  // admin
  "groups.memberSafety", "groups.setVerified", "groups.shownBadges", "groups.setBadge"
];

/** A page of shared media; a link that is not `https://` text is refused here too. */
function sharedMediaPage(value: unknown, path: string): SharedMediaPage {
  const o = fields(value, path);
  const items = list(o["items"], `${path}.items`, SHARED_MEDIA_PAGE).map((item, i) => {
    const at = `${path}.items[${i}]`;
    const f = fields(item, at);
    const links = list(f["links"], `${at}.links`, SHARED_MEDIA_LINKS).map((link) => {
      if (typeof link !== "string" || link.length > SHARED_MEDIA_LINK_BYTES || !/^https:\/\/[!-~]+$/.test(link)) throw new DecodeError(`${at}.links`);
      return link;
    });
    return { message: message(f["message"], `${at}.message`), links };
  });
  return o["next"] === undefined ? { items } : { items, next: messageId(o["next"]) };
}

/** A message from the worker, or `null` when it is not one. */
export function decodeWorkerMessage(value: unknown): WorkerMessage | null {
  if (!isFields(value)) return null;
  try {
    if (value["push"] === "feed") {
      const state = oneOf(value, "state", FEED_STATES, "push");
      return { push: "feed", state };
    }
    if (value["push"] === "statements") {
      const messages = list(value["messages"], "push.messages", MAX_STATEMENTS_PUSHED).map((m, i) => {
        if (!(m instanceof Uint8Array) || m.length > MAX_STATEMENT_MESSAGE) throw new DecodeError(`push.messages[${i}]`);
        return new Uint8Array(m);
      });
      return { push: "statements", messages };
    }
    if (value["push"] === "events") {
      return { push: "events", events: eventsOf(value["events"], "push.events"), snapshot: snapshot(value["snapshot"], "push.snapshot") };
    }
    const id = value["id"];
    if (typeof id !== "number" || !Number.isSafeInteger(id)) return null;
    const op = value["op"];
    if (value["ok"] === false) {
      const error = fields(value["error"], "error");
      return { id, op: oneOf(value, "op", OPS, "error"), ok: false, error: qxpError(error) };
    }
    if (value["ok"] !== true) return null;
    const r = value["result"];
    switch (op) {
      case "init":
      case "snapshot":
      case "account.register":
      case "account.login":
      case "account.logout":
      case "conversations.selfUpdate":
      case "contacts.rotateKey":
      case "contacts.setVerified":
      case "contacts.checkFailed":
      case "vault.lock":
      case "vault.setPassphrase":
      case "vault.setWebAuthn":
      case "vault.removeProtection":
      case "vault.setAutoLock":
      case "vault.setMaxFailures":
      case "accounts.switch":
      case "accounts.add":
      case "account.changePassword":
      case "account.delete":
      case "recovery.confirm":
      case "recovery.login":
      case "contacts.block":
      case "contacts.unblock":
      case "contacts.remove":
      case "feed.acknowledgeSplitView":
        return { id, op, ok: true, result: snapshot(r, "result") };
      case "chatFlags.set":
      case "chatFlags.markRead":
      case "chatFlags.clearHistory":
        return { id, op, ok: true, result: snapshot(r, "result") };
      // A separate group: TypeScript checks a discriminated union of at most 25 members per literal.
      case "recovery.changeSeen":
      case "channel.open":
      case "channel.close":
      case "channel.acknowledgeSplitView":
      case "channel.unfollow":
      case "conversations.markRead":
      case "conversations.deleteForEveryone":
        return { id, op, ok: true, result: snapshot(r, "result") };
      case "profile.avatar":
      case "profile.setAvatar":
      case "profile.contactAvatar":
      case "profile.banner":
      case "profile.setBanner":
      case "profile.contactBanner":
      case "groups.image":
        return { id, op, ok: true, result: nullableBytes({ result: r }, "result", "") };
      case "attachments.send":
        return { id, op, ok: true, result: messageId(r) };
      case "attachments.state":
      case "attachments.fetch":
      case "attachments.cancel":
        return { id, op, ok: true, result: attachmentState(r, "result") };
      case "attachments.open": {
        if (!(r instanceof Uint8Array) || r.length > MAX_ATTACHMENT_BYTES) return null;
        return { id, op, ok: true, result: r };
      }
      case "attachments.voice":
        return { id, op, ok: true, result: voiceFrames(r, "result") };
      case "media.usage":
      case "media.wipe":
        return { id, op, ok: true, result: mediaUsage(r, "result") };
      case "media.shared":
        return { id, op, ok: true, result: sharedMediaPage(r, "result") };
      case "emoji.prefs":
        return { id, op, ok: true, result: emojiPrefs(r, "result") };
      case "conversations.toggleReaction": {
        if (typeof r !== "boolean") return null;
        return { id, op, ok: true, result: r };
      }
      case "conversations.editHistory":
        return { id, op, ok: true, result: list(r, "result", MAX_VERSIONS).map((v, i) => messageVersion(v, `result[${i}]`)) };
      case "settings.get":
      case "settings.set":
      case "settings.applyProfile":
      case "settings.setDevice":
        return { id, op, ok: true, result: settingsView(r, "result") };
      case "settings.conversation":
      case "settings.setConversation":
        return { id, op, ok: true, result: conversationSettings(r, "result") };
      case "channel.posts":
        return { id, op, ok: true, result: channelPage(r, "result") };
      case "channel.status":
        return { id, op, ok: true, result: channelStatus(r, "result") };
      case "channel.followed":
        return { id, op, ok: true, result: list(r, "result", MAX_FOLLOWED).map((c, i) => channelStatus(c, `result[${i}]`)) };
      case "channel.follow":
      case "channel.create":
        return { id, op, ok: true, result: channelId({ result: r }, "result", "") };
      case "channel.link":
      case "channel.moderatorKey":
        return { id, op, ok: true, result: str({ result: r }, "result", "", 4096) };
      case "channel.role":
        return { id, op, ok: true, result: r === null ? null : oneOf({ result: r }, "result", CHANNEL_ROLES, "") };
      case "channel.post":
        return { id, op, ok: true, result: int({ result: r }, "result", "") };
      case "channel.retract":
      case "channel.addModerator":
      case "channel.revokeModerator":
        if (r !== null) return null;
        return { id, op, ok: true, result: null };
      case "channel.moderators":
        return { id, op, ok: true, result: list(r, "result", MAX_CHANNEL_MODERATORS).map((m, i) => channelModerator(m, `result[${i}]`)) };
      case "channel.exportRootKey": {
        if (!(r instanceof Uint8Array) || r.length > MAX_KEY_FILE_BYTES) return null;
        return { id, op, ok: true, result: new Uint8Array(r) };
      }
      case "recovery.generate":
      case "recovery.replace":
        return { id, op, ok: true, result: recoveryChallenge(r, "result") };
      case "contacts.badges":
      case "contacts.setBadge":
        return { id, op, ok: true, result: contactBadges(r, "result") };
      case "conversations.setOpen":
      case "conversations.typing":
        if (typeof r !== "boolean") return null;
        return { id, op, ok: true, result: r };
      case "recovery.check":
      case "feed.reconnect": {
        if (typeof r !== "boolean") return null;
        return { id, op, ok: true, result: r };
      }
      case "contacts.safety":
        return { id, op, ok: true, result: safetyView(r, "result") };
      case "contacts.verifyQr": {
        const o = fields(r, "result");
        return { id, op, ok: true, result: { verification: oneOf(o, "verification", QR_VERIFICATIONS, "result"), snapshot: snapshot(o["snapshot"], "result.snapshot") } };
      }
      case "contacts.decodeQr":
        return { id, op, ok: true, result: qrContent(r, "result") };
      case "release.check":
        return { id, op, ok: true, result: releaseLogStatus(r) };
      case "vault.readable":
        return { id, op, ok: true, result: list(r, "result", 1_000_000).map((m, i) => readableMessage(m, `result[${i}]`)) };
      case "vault.unlockPassphrase":
      case "vault.unlockWebAuthn":
        return { id, op, ok: true, result: unlockResult(r, "result") };
      case "invites.create":
        return { id, op, ok: true, result: inviteLink(r) };
      case "invites.accept":
      case "invites.acceptCode":
        return { id, op, ok: true, result: conversationId(r) };
      case "invites.createCode":
        return { id, op, ok: true, result: inviteCode(r, "result") };
      case "backup.now": {
        if (typeof r !== "number" || !Number.isSafeInteger(r) || r < 1) return null;
        return { id, op, ok: true, result: r };
      }
      case "backup.restore": {
        const o = fields(r, "result");
        return { id, op, ok: true, result: { restored: restoredBackup(o["restored"], "result.restored"), snapshot: snapshot(o["snapshot"], "result.snapshot") } };
      }
      case "conversations.page":
        return { id, op, ok: true, result: list(r, "result", MESSAGE_PAGE_LIMIT).map((m, i) => message(m, `result[${i}]`)) };
      case "conversations.thread":
        return { id, op, ok: true, result: list(r, "result", MAX_CONVERSATION_MESSAGES).map((m, i) => message(m, `result[${i}]`)) };
      case "conversations.send":
        return { id, op, ok: true, result: messageId(r) };
      case "contacts.safetyNumber":
        return { id, op, ok: true, result: safetyNumber(r) };
      case "diagnostics":
        return { id, op, ok: true, result: diagnosticsView(r, "result") };
      case "calls.start":
      case "calls.startWaiting":
        return { id, op, ok: true, result: callId(r) };
      case "contacts.confirmKey":
      case "calls.accept":
      case "calls.decline":
      case "calls.hangUp":
      case "calls.openMedia":
      case "calls.offer":
      case "calls.setMedia":
      case "calls.setTier":
      case "calls.statement":
      case "calls.slotOwner":
      case "calls.screen":
      case "calls.setScreenTier":
      case "calls.connect":
      case "calls.joinRequest":
      case "calls.admit":
      case "calls.deny":
      case "calls.muteAll":
      case "calls.remove":
      case "groups.prepare": {
        if (r !== null) return null;
        return { id, op, ok: true, result: null };
      }
      case "admin.connect":
      case "admin.accountBadges":
        return { id, op, ok: true, result: badges(r, "result", 16) };
      case "admin.grant":
      case "admin.revoke":
        if (r !== null) return null;
        return { id, op, ok: true, result: null };
      case "calls.frameCounts":
        return { id, op, ok: true, result: r === null ? null : frameCounts(r, "result") };
      case "calls.view":
        return { id, op, ok: true, result: r === null ? null : callView(r, "result") };
      case "calls.hostView":
        return { id, op, ok: true, result: r === null ? null : callHostView(r, "result") };
      case "calls.selfView":
      case "calls.setSelfView":
        return { id, op, ok: true, result: callSelfView(r, "result") };
      case "groups.create":
        return { id, op, ok: true, result: conversationId(r) };
      case "groups.join":
      case "groups.invite":
        if (typeof r !== "string" || r.length > 4096) return null;
        return { id, op, ok: true, result: r };
      case "groups.preview":
        return { id, op, ok: true, result: groupLinkPreview(r, "result") };
      case "groups.detail":
        return { id, op, ok: true, result: groupDetail(r, "result") };
      case "groups.change":
        return { id, op, ok: true, result: snapshot(r, "result") };
      case "polls.create":
        return { id, op, ok: true, result: messageId(r) };
      case "polls.vote":
      case "polls.close":
        if (r !== null) return null;
        return { id, op, ok: true, result: null };
      case "polls.view":
        return { id, op, ok: true, result: pollTally(r, "result") };
      case "profile.get":
      case "profile.set":
        return { id, op, ok: true, result: profile(r, "result") };
      case "profile.contact":
        return { id, op, ok: true, result: contactProfile(r, "result") };
      case "conversations.forwardInfo":
        return { id, op, ok: true, result: forwardInfo(r, "result") };
      case "conversations.forward":
        return { id, op, ok: true, result: list(r, "result", MAX_FORWARD_TARGETS).map((f, i) => forwarded(f, `result[${i}]`)) };
      case "pins.pin":
      case "pins.unpin":
      case "saved.set":
      case "callLog.delete":
      case "callLog.clear":
      case "maintenance.now":
        if (r !== null) return null;
        return { id, op, ok: true, result: null };
      case "pins.list":
        return { id, op, ok: true, result: list(r, "result", MAX_PIN_LIST).map((m, i) => message(m, `result[${i}]`)) };
      case "saved.list":
        return { id, op, ok: true, result: list(r, "result", MAX_SAVED_LIST).map((m, i) => message(m, `result[${i}]`)) };
      case "callLog.list":
        return { id, op, ok: true, result: list(r, "result", MAX_CALL_LOG).map((e, i) => callLogEntry(e, `result[${i}]`)) };
      case "conversations.deleteLocal": {
        if (typeof r !== "number" || !Number.isSafeInteger(r) || r < 0) return null;
        return { id, op, ok: true, result: r };
      }
      case "conversations.messageInfo":
        return { id, op, ok: true, result: messageInfo(r, "result") };
      // admin
      case "groups.memberSafety":
        return { id, op, ok: true, result: groupMemberSafety(r, "result") };
      case "groups.setVerified":
        if (r !== null) return null;
        return { id, op, ok: true, result: null };
      case "groups.shownBadges":
      case "groups.setBadge":
        return { id, op, ok: true, result: badges(r, "result", MAX_SHOWN_BADGES) };
      case "search.messages":
        return { id, op, ok: true, result: { messages: list(fields(r, "result")["messages"], "result.messages", 200).map((m, i) => message(m, `result.messages[${i}]`)) } };
      case "devices.list":
      case "devices.revoke":
        return { id, op, ok: true, result: list(r, "result", MAX_HOUSEHOLD_DEVICES).map((d, i) => householdDevice(d, `result[${i}]`)) };
      case "devices.pairStart":
        if (typeof r !== "string" || r.length > 64) return null;
        return { id, op, ok: true, result: r };
      case "devices.pairCodes":
        return { id, op, ok: true, result: r === null ? null : list(r, "result", 3).map((c, i) => shortText(c, `result[${i}]`)) };
      case "devices.pairCode":
        return { id, op, ok: true, result: r === null ? null : shortText(r, "result") };
      case "devices.pairChoose":
      case "devices.pairScan":
      case "devices.pairConfirm":
        if (r !== null) return null;
        return { id, op, ok: true, result: null };
      case "devices.pairFinish":
      case "devices.pairJoined":
        if (typeof r !== "boolean") return null;
        return { id, op, ok: true, result: r };
      case "devices.imported":
        return { id, op, ok: true, result: r === null ? null : importedHistory(r, "result") };
      default:
        return null;
    }
  } catch {
    return null;
  }
}
