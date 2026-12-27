/**
 * The single typed boundary between the page and the qxp.2 worker.
 * Every request is one variant of a discriminated union
 * keyed by `op`; every response carries the same `op`, so the page can only
 * read the result type that belongs to the operation it asked for.
 *
 * Domain values (contacts, messages, events, feed head, ids) are the types
 * generated from the Rust model (tsify, `wasm/qxp_core_wasm.d.ts`): never
 * written by hand here. What crosses the worker boundary is still checked
 * at run time by `decode.ts` on both sides.
 */

import type {
  InviteId,
  InviteLinkView,
  AdminAction,
  AdminLogEntry,
  BackupLogCounts,
  ContactProfile,
  GroupKind,
  GroupMemberView,
  GroupPolicyChange,
  GroupPolicyView,
  GroupLinkPreview,
  MemberListFingerprint,
  GroupRole,
  GroupView,
  JoinRequestView,
  JoinRule,
  KtCounts,
  MemberRef,
  PollCreate,
  PollView,
  Profile,
  ProfileSharing,
  Status,
  StatusKind,
  Alarm,
  AppContent,
  ChatFlags,
  ConversationFlags,
  AttachmentState,
  Author,
  AutoDownload,
  BackupFreshness,
  ChannelCounts,
  ChannelHealth,
  ChannelModeratorView,
  ChannelPage,
  ChannelPostView,
  ChannelRemoval,
  ChannelStatusView,
  CallCounts,
  CallEnd,
  CallHostEvent,
  CallHostView,
  CallLogEntry,
  CallId,
  CallMedia,
  CallPeer,
  CallRefusal,
  CallState,
  ClientEvent,
  ConfigFault,
  ContactKeyId,
  ContactState,
  ContactView,
  ConversationId,
  ConversationSettings,
  DeliveryStatus,
  CachedCopy,
  NamedLink,
  ProfileBlock,
  StalledUpload,
  VoiceHello,
  DetectedType,
  DeviceSettings,
  Diagnostics,
  DropCounts,
  Emoji,
  ErrorCode as CoreErrorCode,
  ExpiryTimer,
  FeedCounts,
  FeedHeadView,
  FileKind,
  ForwardInfo,
  ForwardedMessage,
  HouseholdDeviceView,
  ImportedHistoryView,
  InviteCode,
  MediaFailure,
  MediaId,
  MediaPart,
  MediaState,
  FrameCounts,
  MediaFlags,
  MessageFlags,
  MessageId,
  MessageInfo,
  MessagePageBlob,
  ReadableMessage,
  StoreRepairs,
  MessageVersion,
  MessageState,
  NotSent,
  MessageView,
  NetworkInfo,
  NotificationContent,
  NotifyContent,
  NotifyDetail,
  OutgoingContent,
  PrivacyProfile,
  PeerChange,
  QrContent,
  QrVerification,
  Quote,
  ReactionCount,
  RecipientInfo,
  SeenBy,
  RecoveryChallenge,
  RecoveryChange,
  RelayMessage,
  ReleaseStatus as ReleaseLogStatus,
  RenderDecision,
  RenderPolicy,
  RestoredBackupView,
  RestoredContact,
  Settings,
  SharedMediaItem,
  SharedMediaKind,
  SharedMediaPage,
  UnreadCount,
  VoiceBitrate,
  VoiceFrames,
  StreamChange,
  StreamKind,
  CallView,
  CallPeerView,
  CallSelfView
} from "./wasm/qxp_core_wasm.js";
import type { Unlock } from "./keyslot";
import type { VideoTier } from "@/features/calls/tiers";
import type { ScreenTier } from "@/features/calls/screen";

export type {
  InviteId,
  InviteLinkView,
  AdminAction,
  AdminLogEntry,
  BackupLogCounts,
  ContactProfile,
  GroupKind,
  GroupMemberView,
  GroupPolicyChange,
  GroupPolicyView,
  GroupLinkPreview,
  MemberListFingerprint,
  GroupRole,
  GroupView,
  JoinRequestView,
  JoinRule,
  KtCounts,
  MemberRef,
  PollCreate,
  PollView,
  Profile,
  ProfileSharing,
  Status,
  StatusKind,
  Alarm,
  AppContent,
  AttachmentState,
  Author,
  AutoDownload,
  BackupFreshness,
  ChannelCounts,
  ChannelHealth,
  ChannelModeratorView,
  ChannelPage,
  ChannelPostView,
  ChannelRemoval,
  ChatFlags,
  ConversationFlags,
  ChannelStatusView,
  CallCounts,
  CallEnd,
  CallHostEvent,
  CallHostView,
  CallLogEntry,
  CallId,
  CallMedia,
  CallPeer,
  CallRefusal,
  CallState,
  ClientEvent,
  ConfigFault,
  ContactKeyId,
  ContactState,
  ContactView,
  ConversationId,
  ConversationSettings,
  DeliveryStatus,
  CachedCopy,
  NamedLink,
  ProfileBlock,
  StalledUpload,
  VoiceHello,
  DetectedType,
  DeviceSettings,
  Diagnostics,
  DropCounts,
  Emoji,
  ExpiryTimer,
  FeedCounts,
  FeedHeadView,
  FileKind,
  ForwardInfo,
  ForwardedMessage,
  HouseholdDeviceView,
  ImportedHistoryView,
  InviteCode,
  MediaFailure,
  MediaId,
  MediaPart,
  MediaState,
  FrameCounts,
  MediaFlags,
  MessageFlags,
  MessageId,
  MessageInfo,
  MessagePageBlob,
  ReadableMessage,
  StoreRepairs,
  MessageVersion,
  MessageState,
  NotSent,
  MessageView,
  NetworkInfo,
  NotificationContent,
  NotifyContent,
  NotifyDetail,
  OutgoingContent,
  PrivacyProfile,
  PeerChange,
  QrContent,
  QrVerification,
  Quote,
  ReactionCount,
  RecipientInfo,
  SeenBy,
  RecoveryChallenge,
  RecoveryChange,
  RelayMessage,
  ReleaseLogStatus,
  RenderDecision,
  RenderPolicy,
  RestoredBackupView,
  RestoredContact,
  Settings,
  SharedMediaItem,
  SharedMediaKind,
  SharedMediaPage,
  UnreadCount,
  VoiceBitrate,
  VoiceFrames,
  StreamChange,
  StreamKind,
  CallView,
  CallPeerView,
  CallSelfView
};

declare const brand: unique symbol;
/** A nominal string: only the decoders (or the core) mint one. */
/** Recently used emoji (most recent first) and the skin tone (0 default, 1 to 5), as the core keeps them. */
export interface EmojiPrefs {
  recent: Emoji[];
  tone: number;
}

export type Brand<T, B extends string> = T & { readonly [brand]: B };

/** `https://<app>/#/join?invite=<secret>`: the secret only in the fragment. */
export type InviteLink = Brand<string, "InviteLink">;
/** Sixty decimal digits, identical on both sides of a conversation. */
export type SafetyNumber = Brand<string, "SafetyNumber">;
/** Text of a conversation's safety-number QR code (`QXSN:<base64url>`, from the core). */
export type SafetyQr = Brand<string, "SafetyQr">;

/** An account of this browser (local vault id, 32 hex digits; never sent anywhere). */
export type AccountId = Brand<string, "AccountId">;

/** An account as the switcher lists it; `label` (the login) is only known once opened. */
export interface AccountSummary {
  id: AccountId;
  label: string | null;
  /** Needs a passphrase or a security key to open. */
  protected: boolean;
  createdMs: number;
}

/** Public parameters of the security-key wrap (to ask the authenticator for its PRF output). */
export interface WebAuthnParams {
  credentialId: Uint8Array;
  prfSalt: Uint8Array;
}

/**
 * Why the current account cannot be opened; its key and its data stay on the
 * device. `storage`: the browser did not read or write it this time, which
 * says nothing about the data.
 */
export type Unreadable = "damaged" | "newer" | "storage";

/** The core refuses the configuration of the account: a fact about the configuration, not about the data. */
export const CONFIG_REFUSALS = ["configInvalid", "configRollback", "configKeyChanged", "configExpired", "configSplitView", "configNotLogged"] as const satisfies readonly ErrorCode[];
export type ConfigRefusal = (typeof CONFIG_REFUSALS)[number];

export function isConfigRefusal(code: ErrorCode): code is ConfigRefusal {
  return CONFIG_REFUSALS.some((c) => c === code);
}

/** The local vault as the page sees it: no key material, ever. */
export interface VaultView {
  /** The current account's stored data cannot be read (`null`: it can, or it is still locked). */
  unreadable: Unreadable | null;
  /** Why the configuration was refused for the current account, which then stays closed (`null`: it was not). */
  refused: ConfigRefusal | null;
  /** What opening the messages repaired and lost. */
  repairs: StoreRepairs;
  /** Current account, `null` before the first login or after "add an account". */
  account: AccountId | null;
  /** The current account is closed until its passphrase or security key is given. */
  locked: boolean;
  passphrase: boolean;
  webauthn: WebAuthnParams | null;
  autoLockMinutes: number | null;
  /** Erase after this many wrong attempts in a row (`null`: never). */
  maxFailures: number | null;
  failures: number;
  accounts: AccountSummary[];
}

/** Outcome of an unlock attempt (a wrong secret is an answer, not an error). */
export interface UnlockResult {
  outcome: "unlocked" | "wrong" | "wiped";
  snapshot: Snapshot;
}

/** Configuration object of the Rust client (`ClientConfig`). */
export interface ClientConfig {
  guichetUrl: string;
  posteRpcUrl: string;
  posteFeedUrl: string;
  vitrineUrl: string;
  guichetStatic: string;
  posteStatic: string;
  checkpointKey: string;
  logKey: string;
  issuer: string;
  origin: string;
  feedId: number;
  inviteBase: string;
  /** Witness keys (base64 ML-DSA-65) and the cosignatures a log head needs. */
  witnesses: string[];
  witnessThreshold: number;
  /** Labels watched besides the real ones; absent: the core's default. */
  decoyLabels?: number;
  /** Silence after a skipped message before the `message-withheld` alarm (ms). */
  gapAlarmMs?: number;
  /** The Poste's `max_watch_labels`: the client never watches more labels. */
  maxWatchLabels?: number;
}

export interface Snapshot {
  loggedIn: boolean;
  login: string | null;
  fingerprint: string | null;
  contacts: ContactView[];
  pending: number;
  feed: FeedHeadView;
  /**
   * Anonymous badge grants of this account, as the Guichet listed them at
   * the last login.
   */
  badges: string[];
  /**
   * The account has no recovery words yet (after a registration): the
   * recovery setup comes before anything else.
   */
  recoveryRequired: boolean;
  /** Account backups are on (recovery words confirmed or used on this device). */
  backupEnabled: boolean;
  /** What became of recovery words, to show until `recovery.changeSeen`; absent: nothing. */
  recoveryChange?: RecoveryChange;
  /** The words changed elsewhere: this device's backup waits for the present ones. */
  backupNeedsWords?: boolean;
  /** The server has not said whether the account has recovery words: never shown as set. */
  recoveryUnknown?: boolean;
  /** The privacy profile is still to be chosen here: asked before any conversation. */
  profileChoiceDue?: boolean;
  /** Sequence number of the signed configuration in use (`null`: unsigned configuration). */
  configSeq: number | null;
  /** A plane announced another configuration: reload to fetch it. */
  configOutdated: boolean;
  /**
   * The server showed a feed inconsistent with one it signed before: the
   * feed stays stopped until the user acknowledges it.
   */
  feedSplitView: boolean;
  /** The configuration's public channel; `null` when it names none. */
  channel: ChannelStatusView | null;
  /** Unseen messages of each conversation, as the core counts them (`markRead`). */
  unread: UnreadCount[];
  /** Conversations pinned, archived, marked unread or renamed (`setChatFlags`); the others are absent. */
  chatFlags: ConversationFlags[];
  /** Group conversations of the account. */
  groups: GroupView[];
  vault: VaultView;
}

/** Badges in one conversation: those this device shows, those the contact proved. */
export interface ContactBadges {
  shown: string[];
  peer: string[];
}

/**
 * Alarms of the worker itself, next to the core's. No longer raised: an
 * account that cannot be read stays where it is (`VaultView.unreadable`).
 */
export type WorkerAlarm = "vault-unreadable" | "state-corrupted";
/** `unknown` (in `Alarm`): an alarm of a newer core; still shown, with a generic text. */
export type AlarmKind = Alarm | WorkerAlarm;

/** Every alarm kind, checked exhaustive against the generated `Alarm` at compile time. */
const ALARM_SET: Readonly<Record<AlarmKind, true>> = {
  "transparency-log-rollback": true,
  "transparency-log-fork": true,
  "transparency-log-split-view": true,
  "transparency-log-proof-refused": true,
  "transparency-log-stale": true,
  "token-key-duplicate": true,
  "token-key-generation": true,
  "token-key-rotated": true,
  "badge-key-duplicate": true,
  "deposit-omitted": true,
  "invite-reused": true,
  "invite-bad-welcome": true,
  "invite-duplicate-contact": true,
  "removed-from-conversation": true,
  "conversation-foreign-member": true,
  "feed-split-view": true,
  "feed-proof-refused": true,
  "feed-equivocation": true,
  "feed-bad-signature": true,
  "feed-epoch-gap": true,
  "retry-overflow": true,
  "config-invalid": true,
  "config-rollback": true,
  "config-key-changed": true,
  "config-expired": true,
  "config-split-view": true,
  "config-not-logged": true,
  "release-not-logged": true,
  "release-below-minimum": true,
  "release-split-view": true,
  "app-release-split-view": true,
  "backup-rollback": true,
  "backup-log-mismatch": true,
  "message-withheld": true,
  "attachment-corrupt": true,
  "channel-split-view": true,
  "channel-withheld": true,
  "channel-entry-rejected": true,
  "channel-not-witnessed": true,
  "channel-revocation-withheld": true,
  "contact-key-mismatch": true,
  "contact-key-conflict": true,
  "kt-map-split-view": true,
  "contact-key-withheld": true,
  "contact-key-changed": true,
  "device-cert-unknown": true,
  "contact-key-revoked": true,
  "peer-device-unlogged": true,
  "vault-unreadable": true,
  "state-corrupted": true,
  unknown: true
};

export function isAlarmKind(value: unknown): value is AlarmKind {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(ALARM_SET, value);
}

export const ALARM_KINDS: readonly AlarmKind[] = Object.keys(ALARM_SET).filter(isAlarmKind);

/** Alarms about one contact's keys: its conversation shows a notice until the safety numbers are compared again. */
export const KEY_ALARMS = ["contact-key-mismatch", "contact-key-conflict", "contact-key-withheld", "conversation-foreign-member"] as const satisfies readonly AlarmKind[];
export type KeyAlarm = (typeof KEY_ALARMS)[number];

export function isKeyAlarm(kind: AlarmKind): kind is KeyAlarm {
  return KEY_ALARMS.some((k) => k === kind);
}

/** Core events this page has no use for: the worker counts them instead of posting them. */
export type UnusedEvent = Extract<ClientEvent, { type: "callSignal" }>;

/**
 * Core events as the page receives them; alarms may also come from the
 * worker. `conversation` names the contact of a `message-withheld` alarm.
 */
export type CoreEvent = Exclude<ClientEvent, { type: "alarm" } | UnusedEvent> | { type: "alarm"; alarm: AlarmKind; conversation?: ConversationId };

export type FeedState = "offline" | "connecting" | "connected" | "reconnecting";

/** Counters of the worker's feed loop and background work. */
export interface LoopCounts {
  connects: number;
  syncs: number;
  reconnects: number;
  connectErrors: number;
  /** `connectFeed` refused by the core while the Poste's backoff runs (no network use). */
  quotaRefusals: number;
  /** Reconnections after `feedIdleTimeoutMs` without a frame. */
  idleReconnects: number;
  /** Reconnections asked by the page (network or visibility change). */
  pageReconnects: number;
  maintenance: number;
  maintenanceErrors: number;
  /** The public channel's reader connection could not be opened. */
  channelConnectErrors: number;
  /** The channel's reader connection broke and is opened again. */
  channelReconnects: number;
  /** Core events of features this page does not show (member-to-member call signals). */
  eventsUnused: number;
  /** Media frames the transform dropped: no call keys to encrypt or decrypt them, or the core refused to encrypt. */
  framesDropped: number;
}

/** Diagnostic counters (no secret, no content); `core` is absent before the client exists. */
export interface DiagnosticsView {
  core: Diagnostics | null;
  loop: LoopCounts;
}

/** Page events after which the feed is reopened at once (the browser hides WebSocket pings). */
export type ReconnectReason = "online" | "offline" | "visibility";

/** Every failure the page can see. Never a free-form string. */
export type ErrorCode =
  | "invalid"
  /** The browser cannot read the picture, so its hidden details cannot be removed: nothing was sent. */
  | "notAnImage"
  | "unsupported"
  | "unauthorized"
  | "quota"
  | "powRequired"
  | "conflict"
  | "unavailable"
  | "upgrade"
  | "notFound"
  | "expired"
  | "credentials"
  | "network"
  | "timeout"
  | "tooLarge"
  | "notLoggedIn"
  | "busy"
  | "notStarted"
  | "untrusted"
  | "locked"
  | "weakPassphrase"
  /** The contact is blocked on this device (CON). */
  | "blocked"
  /** The contact's key changed since the user verified it: nothing was sent (`QxpError.held` says which key to confirm). */
  | "keyUnconfirmed"
  /** Not one of our texts, older than 24 hours by checkpoint time, or edited 10 times already. */
  | "notEditable"
  /** The signed configuration was refused: one code per `ConfigFault`. */
  | "configInvalid"
  | "configRollback"
  | "configKeyChanged"
  | "configExpired"
  | "configSplitView"
  | "configNotLogged"
  /** A backup older than one this device saw was served. */
  | "rollback"
  /** The core cannot open its saved state: restore from the account backup. */
  | "stateCorrupted"
  /** The browser holds a vault from a development build before the first release. */
  | "oldStore"
  /** The browser refused to read or write its storage (a full disk, for one). */
  | "storage"
  /** The server made the account, and this browser could not keep it. */
  | "notKept"
  /** This browser holds as many accounts as it can. */
  | "tooManyAccounts"
  /** A log-in under another name than that of the account shown. */
  | "otherLogin"
  | "internal";

/** A contact and its new key, as the core names them when it refuses to send. */
export interface HeldKey {
  contact: ConversationId;
  key: ContactKeyId;
}

export interface QxpError {
  code: ErrorCode;
  /** With `keyUnconfirmed` only. */
  held?: HeldKey;
}

/** The account's synced settings and this device's own. */
export interface SettingsView {
  account: AccountSettings;
  device: DeviceOnlySettings;
}

/** The core always sends every field; its declarations mark them optional because absent ones load as defaults. */
export type AccountSettings = Required<Settings>;
export type DeviceOnlySettings = Required<Omit<DeviceSettings, "doNotDisturbUntilMs">> & Pick<DeviceSettings, "doNotDisturbUntilMs">;
/** What the vault holds of the media cache of the open account. */
export interface MediaUsage {
  bytes: number;
  items: number;
}

/**
 * A file the user picked, before the worker prepares it. Only images can be
 * cleaned of hidden details (re-encoded, then checked by the core); every
 * other file goes as kind `file`, after the user saw that notice.
 */
export interface FileDraft {
  kind: Extract<FileKind, "image" | "file">;
  /** The type the browser gave the file; an image is re-encoded and sent as `image/webp`. */
  mime: string;
  /** Only for kind `file`: without path or control characters, at most 128 bytes. */
  name: string | null;
  bytes: Uint8Array;
}

/** A recorded voice note: the encoder's Opus frames (`lengths[i]` bytes each, concatenated in `frames`) and its waveform. */
export interface VoiceDraft {
  kind: "voice";
  bitrate: VoiceBitrate;
  frames: Uint8Array;
  lengths: Uint8Array;
  /** 1 to 64 amplitudes, 0-255, from the recording. */
  waveform: number[];
}

export type AttachmentDraft = FileDraft | VoiceDraft;

export type ConversationPrefs = Required<Pick<ConversationSettings, "typing">> & Pick<ConversationSettings, "mutedUntilMs" | "profile" | "notifyDetail">;

/** What the page asks for a call it places or answers. */
export interface CallMediaRequest {
  audio: boolean;
  video: boolean;
}

/** What one group screen shows: members, the policy, requests, bans and the admin log. */
export interface GroupDetail {
  members: GroupMemberView[];
  policy: GroupPolicyView;
  requests: JoinRequestView[];
  /** Our open invite links. */
  links: InviteLinkView[];
  /** The group's description and image. */
  about: GroupAbout;
  bans: MemberRef[];
  log: AdminLogEntry[];
  /** Names of the members and of former members the log names (`groupLogNames`). */
  names: [MemberRef, string][];
  /** Badges each member proved in this group (`groupMemberBadges`), members without any left out. */
  badges: [MemberRef, string[]][];
  /** Words of the member list of the current epoch (`groupMemberListFingerprint`). */
  fingerprint: MemberListFingerprint;
}

/** What the group's info shows: description, image (WebP bytes, null while fetched or when none), whether we may change them. */
export interface GroupAbout {
  description: string | null;
  image: Uint8Array | null;
  hasImage: boolean;
  mayEdit: boolean;
}

/** Bytes of a group description (`MAX_DESCRIPTION_BYTES` in the core). */
export const MAX_GROUP_DESCRIPTION_BYTES = 512;

/** One change to a group; the core checks it against our role and the policy. */
export type GroupChange =
  | { kind: "remove"; member: MemberRef }
  | { kind: "ban"; member: MemberRef }
  | { kind: "unban"; member: MemberRef }
  | { kind: "role"; member: MemberRef; role: GroupRole | null }
  /** `untilMs` null: unmute. */
  | { kind: "mute"; member: MemberRef; untilMs: number | null }
  | { kind: "decide"; request: string; accept: boolean }
  | { kind: "policy"; change: GroupPolicyChange }
  | { kind: "timer"; timer: ExpiryTimer }
  /** Moderator delete of any member's messages. */
  | { kind: "delete"; targets: MessageId[] }
  | { kind: "leave" }
  | { kind: "revokeLink"; invite: InviteId }
  /** Empty clears it. */
  | { kind: "description"; description: string }
  /** A square WebP of at most 512 px (`encodeAvatar`); null removes it. */
  | { kind: "image"; image: Uint8Array | null };

export const GROUP_CHANGES = ["remove", "ban", "unban", "role", "mute", "decide", "policy", "timer", "delete", "leave", "revokeLink", "description", "image"] as const satisfies readonly GroupChange["kind"][];

/** Operations: arguments and result of each. Every one also names an account (`ArgsOf`), unless `ANY_ACCOUNT` says why not. */
export interface Operations {
  /** `signedConfig`: the signed configuration file, preferred over `config` when present. */
  init: { args: { config: ClientConfig; signedConfig: Uint8Array | null }; result: Snapshot };
  snapshot: { args: Record<never, never>; result: Snapshot };
  /** `invite`: the 32 bytes of a personal invitation, for a server that asks for one. */
  "account.register": { args: { login: string; password: string; displayName: string; invite: Uint8Array | null }; result: Snapshot };
  "account.login": { args: { login: string; password: string }; result: Snapshot };
  "account.logout": { args: Record<never, never>; result: Snapshot };
  /** Other devices' sessions are revoked; this one keeps a new session. */
  "account.changePassword": { args: { current: string; next: string }; result: Snapshot };
  /** Deletes the account on the Guichet, then its vault entry on this device. */
  "account.delete": { args: { password: string }; result: Snapshot };
  /** New 24 recovery words, in the worker's memory only until confirmed. */
  "recovery.generate": { args: Record<never, never>; result: RecoveryChallenge };
  /** 24 words that replace the present ones once confirmed: only when the person asked. */
  "recovery.replace": { args: Record<never, never>; result: RecoveryChallenge };
  /** `answers[i]`: the word at `confirm[i]` of the challenge. */
  "recovery.confirm": { args: { password: string; answers: string[] }; result: Snapshot };
  /** The person has read `recoveryChange`. */
  "recovery.changeSeen": { args: Record<never, never>; result: Snapshot };
  /** Local check of a typed phrase (24 words of the list, checksum). */
  "recovery.check": { args: { words: string }; result: boolean };
  /** Logs in with the recovery words (also on a fresh device) and sets a new password. */
  "recovery.login": { args: { login: string; words: string; newPassword: string }; result: Snapshot };
  "invites.create": { args: Record<never, never>; result: InviteLink };
  "invites.accept": { args: { link: string }; result: ConversationId };
  /** A short code: one read, 10 minutes. */
  "invites.createCode": { args: Record<never, never>; result: InviteCode };
  /** A typed code: `invalid` when malformed (no network), `notFound` when unknown, used or expired. */
  "invites.acceptCode": { args: { code: string }; result: ConversationId };
  /** Writes a backup version now; resolves with its number. */
  "backup.now": { args: Record<never, never>; result: number };
  /** Restores the backup of the recovery words: `notFound` (none yet) or `rollback` (older than one seen here). */
  "backup.restore": { args: { words: string }; result: { restored: RestoredBackupView; snapshot: Snapshot } };
  /** At most `limit` messages older than `before` (the newest when `null`), oldest first. */
  "conversations.page": { args: { contact: ConversationId; before: MessageId | null; limit: number }; result: MessageView[] };
  /** The root, when kept, then every reply of its thread, oldest first. */
  "conversations.thread": { args: { contact: ConversationId; root: MessageId }; result: MessageView[] };
  "conversations.send": { args: { contact: ConversationId; content: OutgoingContent; silent?: boolean }; result: MessageId };
  /** Adds our reaction when we do not have it, removes it otherwise; resolves with whether it is ours now. */
  "conversations.toggleReaction": { args: { contact: ConversationId; target: MessageId; emoji: Emoji }; result: boolean };
  /** Applies `clear`, then `tone`, then `use` (each when set) to the picker preferences the core keeps; answers with them. */
  "emoji.prefs": { args: { use: Emoji | null; tone: number | null; clear: boolean }; result: EmojiPrefs };
  /** The original text then each edit, oldest first. */
  "conversations.editHistory": { args: { contact: ConversationId; message: MessageId }; result: MessageVersion[] };
  "conversations.selfUpdate": { args: { contact: ConversationId }; result: Snapshot };
  /** The conversation is on screen up to `upTo`, a message of the contact: the unread count drops. */
  "conversations.markRead": { args: { contact: ConversationId; upTo: MessageId }; result: Snapshot };
  /** Pin, archive, unread mark and nickname of a conversation, kept by the core. */
  "chatFlags.set": { args: { contact: ConversationId; flags: ChatFlags }; result: Snapshot };
  /** Read from the chat list: the count drops and no read receipt is sent. */
  "chatFlags.markRead": { args: { contact: ConversationId }; result: Snapshot };
  /** Erases the conversation's messages on this device; the conversation stays. */
  "chatFlags.clearHistory": { args: { contact: ConversationId }; result: Snapshot };
  /** Shows at once and goes to the Poste in the background; an image loses its hidden details first. */
  "attachments.send": { args: { contact: ConversationId; draft: AttachmentDraft }; result: MessageId };
  "attachments.state": { args: { message: MessageId }; result: AttachmentState };
  /** A tap on Download or Retry. */
  "attachments.fetch": { args: { message: MessageId; part: MediaPart }; result: AttachmentState };
  /** Stops an upload or a download. */
  "attachments.cancel": { args: { message: MessageId }; result: AttachmentState };
  /** The plaintext of a `ready` part of `pieces` pieces, from the vault. */
  "attachments.open": { args: { media: MediaId; pieces: number }; result: Uint8Array };
  /** The Opus frames of a `ready` voice note, for the page's decoder. */
  "attachments.voice": { args: { media: MediaId; pieces: number }; result: VoiceFrames };
  "media.usage": { args: Record<never, never>; result: MediaUsage };
  /** Empties the media cache; files still on the Poste can be downloaded again. */
  "media.wipe": { args: Record<never, never>; result: MediaUsage };
  /** One page of a conversation's shared media, newest first; read from this device only (no link is fetched). */
  "media.shared": { args: { conversation: ConversationId; kind: SharedMediaKind; before: MessageId | null; limit: number }; result: SharedMediaPage };
  /** A new contact key for us in this conversation: the safety number changes on both sides. */
  "contacts.rotateKey": { args: { contact: ConversationId }; result: Snapshot };
  /** Deletes one of our messages on every device; `notEditable` past 24 hours by checkpoint time. */
  "conversations.deleteForEveryone": { args: { contact: ConversationId; target: MessageId }; result: Snapshot };
  /** Our avatar as the core keeps it (WebP, metadata removed); `null`: none. */
  "profile.avatar": { args: Record<never, never>; result: Uint8Array | null };
  /** Sets our avatar (a WebP of at most 512 px and one object) or removes it; resolves with the kept image. */
  "profile.setAvatar": { args: { image: Uint8Array | null }; result: Uint8Array | null };
  /** The avatar a contact shared, once fetched into the media cache; `null`: none (yet). */
  "profile.contactAvatar": { args: { contact: ConversationId }; result: Uint8Array | null };
  /** Our banner as the core keeps it (WebP, at most 1 024 x 512, metadata removed); `null`: none. */
  "profile.banner": { args: Record<never, never>; result: Uint8Array | null };
  /** Sets our banner or removes it; the core refuses (`invalid`, `tooLarge`) anything but a small WebP. */
  "profile.setBanner": { args: { image: Uint8Array | null }; result: Uint8Array | null };
  /** The banner a contact shared, once fetched into the media cache; `null`: none (yet). */
  "profile.contactBanner": { args: { contact: ConversationId }; result: Uint8Array | null };
  "settings.get": { args: Record<never, never>; result: SettingsView };
  "settings.set": { args: { settings: AccountSettings }; result: SettingsView };
  /** Resets every account switch to the profile's values. */
  "settings.applyProfile": { args: { profile: PrivacyProfile }; result: SettingsView };
  "settings.setDevice": { args: { device: DeviceOnlySettings }; result: SettingsView };
  "settings.conversation": { args: { contact: ConversationId }; result: ConversationPrefs };
  "settings.setConversation": { args: { contact: ConversationId; settings: ConversationPrefs }; result: ConversationPrefs };
  /** At most `limit` posts older than `before` (the newest when `null`), oldest first. `channel`: a followed channel's id; `null`: the default channel. */
  "channel.posts": { args: { before: number | null; limit: number; channel: string | null }; result: ChannelPage };
  /** The channel's status for the open screen. */
  "channel.status": { args: { channel: string | null }; result: ChannelStatusView };
  /** The channel screen opened: the worker reads it over its own anonymous connection until `channel.close`. */
  "channel.open": { args: { channel: string | null }; result: Snapshot };
  "channel.close": { args: Record<never, never>; result: Snapshot };
  /** The user read the split-view banner: the channel is read again from its first post. */
  "channel.acknowledgeSplitView": { args: { channel: string | null }; result: Snapshot };
  /** The channels this account follows (user-created ones), in the order followed. */
  "channel.followed": { args: Record<never, never>; result: ChannelStatusView[] };
  /** Follows the channel a link names; resolves with its id. */
  "channel.follow": { args: { link: string }; result: string };
  "channel.unfollow": { args: { channel: string }; result: Snapshot };
  /** Creates a channel (costs one of the two creations of the day); resolves with its id. */
  "channel.create": { args: { name: string; description: string; listed: boolean }; result: string };
  "channel.link": { args: { channel: string }; result: string };
  /** Our role in the channel; `null`: a follower. */
  "channel.role": { args: { channel: string }; result: ChannelRole | null };
  /** Posts as owner or moderator; resolves with the leaf index. */
  "channel.post": { args: { channel: string; text: string; replyTo: number | null }; result: number };
  "channel.retract": { args: { channel: string; index: number }; result: null };
  /** Our moderator public key for this channel, to give to the owner. */
  "channel.moderatorKey": { args: { channel: string }; result: string };
  "channel.moderators": { args: { channel: string }; result: ChannelModeratorView[] };
  "channel.addModerator": { args: { channel: string; key: string; name: string }; result: null };
  "channel.revokeModerator": { args: { channel: string; moderator: string }; result: null };
  /** The root key file sealed under the passphrase (owner only). */
  "channel.exportRootKey": { args: { channel: string; passphrase: string }; result: Uint8Array };
  "contacts.safetyNumber": { args: { contact: ConversationId }; result: SafetyNumber };
  /** The number, words and code to compare, and the key they are of, from one read. */
  "contacts.safety": { args: { contact: ConversationId }; result: SafetyView };
  /** `key`: the one `contacts.safety` gave with what was compared, `null` takes the mark away; `conflict` when the contact's key changed since. */
  "contacts.setVerified": { args: { contact: ConversationId; key: ContactKeyId | null }; result: Snapshot };
  /** The user accepts to write to a contact under this key, which stays unverified; `conflict` when it changed again. */
  "contacts.confirmKey": { args: HeldKey; result: null };
  /** The number of `key` was compared and does not match: a verified contact loses its mark and is held like one whose key changed; `conflict` when it changed since. */
  "contacts.checkFailed": { args: HeldKey; result: Snapshot };
  /** A match marks the contact verified; a mismatch is a failed check. */
  "contacts.verifyQr": { args: { contact: ConversationId; scanned: string }; result: { verification: QrVerification; snapshot: Snapshot } };
  "contacts.block": { args: { contact: ConversationId }; result: Snapshot };
  "contacts.unblock": { args: { contact: ConversationId }; result: Snapshot };
  /** Removes the contact and its conversation from this device. */
  "contacts.remove": { args: { contact: ConversationId }; result: Snapshot };
  /** What a scanned code holds, so the page can route it. */
  "contacts.decodeQr": { args: { text: string }; result: QrContent };
  /** Badges this device shows the contact and the contact's verified ones (sorted names). */
  "contacts.badges": { args: { contact: ConversationId }; result: ContactBadges };
  /** Shows or hides one of the account's badges to the contact (at most two shown: `invalid` beyond). */
  "contacts.setBadge": { args: { contact: ConversationId; badge: string; shown: boolean }; result: ContactBadges };
  /** The conversation on screen (`null`: none): only its typing indicator is followed. */
  "conversations.setOpen": { args: { contact: ConversationId | null }; result: boolean };
  /** A keystroke in the composer; resolves with whether a typing signal was sent. */
  "conversations.typing": { args: { contact: ConversationId }; result: boolean };
  /** The served release against the public log and the configuration's minimum version. */
  "release.check": { args: { version: string; manifestSha256: string }; result: ReleaseLogStatus };
  diagnostics: { args: Record<never, never>; result: DiagnosticsView };
  /** Closes and reopens the feed now; `false` when no feed runs. */
  "feed.reconnect": { args: { reason: ReconnectReason }; result: boolean };
  /** The user saw the feed split-view alarm: the feed resumes on a new anchor. */
  "feed.acknowledgeSplitView": { args: Record<never, never>; result: Snapshot };
  /** Opens the current (locked) account. */
  "vault.unlockPassphrase": { args: { passphrase: string }; result: UnlockResult };
  "vault.unlockWebAuthn": { args: { secret: Uint8Array }; result: UnlockResult };
  /** Closes the current account: state saved, key material forgotten, feed stopped. */
  "vault.lock": { args: Record<never, never>; result: Snapshot };
  /** The texts that can still be read of an account that cannot be opened. */
  "vault.readable": { args: Record<never, never>; result: ReadableMessage[] };
  /** `current`: a way in the account has now; `null` only while it has none. */
  "vault.setPassphrase": { args: { passphrase: string; current: Unlock | null }; result: Snapshot };
  /** `secret`: the authenticator's PRF output for `prfSalt` (computed by the page, never stored). */
  "vault.setWebAuthn": { args: { credentialId: Uint8Array; prfSalt: Uint8Array; secret: Uint8Array; current: Unlock }; result: Snapshot };
  /** `current`: as above, needed to remove the last way in; `null` otherwise. */
  "vault.removeProtection": { args: { kind: "passphrase" | "webauthn"; current: Unlock | null }; result: Snapshot };
  "vault.setAutoLock": { args: { minutes: number | null }; result: Snapshot };
  "vault.setMaxFailures": { args: { max: number | null }; result: Snapshot };
  /** Saves and closes the current account, opens another one (maybe locked). */
  "accounts.switch": { args: { account: AccountId }; result: Snapshot };
  /** Saves and closes the current account; the next login or registration makes a new one. */
  "accounts.add": { args: Record<never, never>; result: Snapshot };
  /** Calls a contact and joins the call on the Studio (the invitation leaves with the send delay). */
  "calls.start": { args: { contact: ConversationId; media: CallMediaRequest }; result: CallId };
  /** Answers a ringing call and joins it. */
  "calls.accept": { args: { call: CallId }; result: null };
  "calls.decline": { args: { call: CallId }; result: null };
  /** Leaves the call, or cancels our call still ringing on the other side. */
  "calls.hangUp": { args: { call: CallId }; result: null };
  /** Asks the media relay for a session: TURN credentials come as a `callRelay` event. */
  "calls.openMedia": { args: Record<never, never>; result: null };
  /** Our one SDP offer to the media relay; the answer comes as a `callRelay` event. */
  "calls.offer": { args: { sdp: string }; result: null };
  "calls.setMedia": { args: { media: MediaFlags }; result: null };
  /** Video tier (kbit/s) of our frames from now on, from the page's bandwidth estimate. */
  "calls.setTier": { args: { tier: VideoTier }; result: null };
  /** Makes the next group's keys ahead while the user names the group. */
  "groups.prepare": { args: Record<never, never>; result: null };
  /**
   * Server admin: keeps the admin listener's address and the
   * operator key (`base64 admin.key`) in the worker's memory only, checks
   * them with a signed read of the badge catalogue, and answers the badges
   * an operator can grant.
   */
  "admin.connect": { args: { url: string; key: string }; result: string[] };
  /** Badges of the account of `login`, by a signed request. */
  "admin.accountBadges": { args: { login: string }; result: string[] };
  "admin.grant": { args: { login: string; badge: string }; result: null };
  "admin.revoke": { args: { login: string; badge: string }; result: null };
  /** A group with this account as its only member and owner. */
  "groups.create": { args: { name: string; kind: GroupKind }; result: ConversationId };
  /** Asks to join the group of a link under `name` (seen by that group only); resolves with the group's title. */
  "groups.join": { args: { link: string; name: string }; result: string };
  /** What a link's group is, before asking to join (one read of the link's card; nothing deposited). */
  "groups.preview": { args: { link: string }; result: GroupLinkPreview };
  /** A new link: `uses` 0 for unlimited, `days` 1 to 7. */
  "groups.invite": { args: { group: ConversationId; uses: number; approval: boolean; days: number }; result: string };
  "groups.detail": { args: { group: ConversationId }; result: GroupDetail };
  /** The group's image (WebP) for the chat list, null while fetched or when none. */
  "groups.image": { args: { group: ConversationId }; result: Uint8Array | null };
  /** Takes effect once the feed orders it (`groupChanged`). */
  "groups.change": { args: { group: ConversationId; change: GroupChange }; result: Snapshot };
  "polls.create": { args: { group: ConversationId; poll: PollCreate }; result: MessageId };
  /** `choices`: bit set of option indices, replacing our earlier vote. */
  "polls.vote": { args: { group: ConversationId; poll: MessageId; choices: number }; result: null };
  "polls.close": { args: { group: ConversationId; poll: MessageId }; result: null };
  "polls.view": { args: { group: ConversationId; poll: MessageId }; result: PollView };
  /** Our profile; an expired status is absent. */
  "profile.get": { args: Record<never, never>; result: Profile };
  /** Each contact receives it at its own random time within 30 minutes. */
  "profile.set": { args: { profile: Profile }; result: Profile };
  /** What the contact of a conversation shared. */
  "profile.contact": { args: { contact: ConversationId }; result: ContactProfile };
  /** Frames the transform encrypted, decrypted and refused in the running call (`null` without one). */
  "calls.frameCounts": { args: Record<never, never>; result: FrameCounts | null };
  /** A message of the relay's data channel: a member's frame statement. */
  "calls.statement": { args: { message: Uint8Array }; result: null };
  /** The member (Studio peer) whose stream receive slot `slot` carries now, `null` for none. */
  "calls.slotOwner": { args: { slot: number; owner: number | null }; result: null };
  /** Starts a group call whose non-host members wait for admission. */
  "calls.startWaiting": { args: { contact: ConversationId; media: CallMediaRequest }; result: CallId };
  "calls.hostView": { args: { call: CallId }; result: CallHostView | null };
  /** Joins after the core admitted this device. */
  "calls.connect": { args: { call: CallId }; result: null };
  "calls.joinRequest": { args: { call: CallId }; result: null };
  "calls.admit": { args: { call: CallId; member: MemberRef }; result: null };
  "calls.deny": { args: { call: CallId; member: MemberRef }; result: null };
  "calls.muteAll": { args: { call: CallId }; result: null };
  "calls.remove": { args: { call: CallId; member: MemberRef }; result: null };
  /** Whether a message can be forwarded and what the forward needs; rejects `notFound` or `invalid` when it cannot. */
  "conversations.forwardInfo": { args: { message: MessageId }; result: ForwardInfo };
  /** One copy per target in the order given (1 to 8 distinct); a file's bytes are read by the worker from the media cache. */
  "conversations.forward": { args: { message: MessageId; targets: ConversationId[] }; result: ForwardedMessage[] };
  /** Pins for everyone in the conversation (a group: owner, admins, moderators); `tooLarge` at 10 pins. */
  "pins.pin": { args: { conversation: ConversationId; message: MessageId }; result: null };
  "pins.unpin": { args: { conversation: ConversationId; message: MessageId }; result: null };
  /** The pinned bar: the last pinned first, at most `MAX_PINS`. */
  "pins.list": { args: { conversation: ConversationId }; result: MessageView[] };
  /** Stars or unstars a message on this device only: nothing is sent, no group role is needed. */
  "saved.set": { args: { conversation: ConversationId; message: MessageId; saved: boolean }; result: null };
  /** Every starred message of every conversation, the newest first ("Saved messages"). */
  "saved.list": { args: Record<never, never>; result: MessageView[] };
  /** Call history of this device, newest first; never leaves it. */
  "callLog.list": { args: Record<never, never>; result: CallLogEntry[] };
  /** Deletes one entry; `notFound` when it is not there. */
  "callLog.delete": { args: { call: CallId }; result: null };
  "callLog.clear": { args: Record<never, never>; result: null };
  /** Removes the messages from this device only; resolves with how many were removed. `notEditable` for our own still sending. */
  "conversations.deleteLocal": { args: { contact: ConversationId; messages: MessageId[] }; result: number };
  /** Sent, delivered and read times (arrival on this device) of one of our messages. */
  "conversations.messageInfo": { args: { contact: ConversationId; message: MessageId }; result: MessageInfo };
  /** "Try now": runs the core's background work at once (queued deposits are retried). */
  "maintenance.now": { args: Record<never, never>; result: null };
  /**
   * Messages kept on this device that match `text`, newest first; `conversation` limits it to one (a group too).
   * `offset`: how many were shown already (at most 10 000). Deleted and expired messages never come back.
   */
  "search.messages": { args: { text: string; conversation: ConversationId | null; limit: number; offset: number }; result: { messages: MessageView[] } };
  /** The account's devices, in the order they were added; empty before the first pairing. */
  "devices.list": { args: Record<never, never>; result: HouseholdDeviceView[] };
  /** Device of the account: revokes one and resolves with the devices left. `foreignIdentity` without the account's key, `invalid` for this device, `notFound` for an unknown one. */
  "devices.revoke": { args: { device: string }; result: HouseholdDeviceView[] };
  /** Device of the account: the code the new device types (at most three pairings in ten minutes). */
  "devices.pairStart": { args: { name: string }; result: string };
  /** Device of the account: the three codes once the new device answered, `null` before. */
  "devices.pairCodes": { args: Record<never, never>; result: string[] | null };
  /** Device of the account: the code the user picked; a wrong one ends the pairing (`authFailed`). */
  "devices.pairChoose": { args: { index: number }; result: null };
  /** Device of the account: `true` once the new device is in the household and has its Welcome. */
  "devices.pairFinish": { args: { name: string }; result: boolean };
  /** New device: the code read from the other screen. */
  "devices.pairScan": { args: { code: string; name: string }; result: null };
  /** New device: the short code to compare once the other device answered, `null` before. */
  "devices.pairCode": { args: Record<never, never>; result: string | null };
  "devices.pairConfirm": { args: Record<never, never>; result: null };
  /** New device: `true` once it joined the account's devices. */
  "devices.pairJoined": { args: { name: string }; result: boolean };
  /** The core's view of a call that has not ended: its members with their names, flags and verification; `null` once it ended. */
  "calls.view": { args: { call: CallId }; result: CallView | null };
  /** Asks the relay to take our screen in a call joined without video; its answer comes as a `callRelay` event (`kind: "screen"`). */
  "calls.screen": { args: Record<never, never>; result: null };
  /** Frame padding of our shared screen from now on (kbit/s, the quality the user chose). */
  "calls.setScreenTier": { args: { tier: ScreenTier; fps: number }; result: null };
  /** How this device shows our own picture in a call; kept in the vault with the device's state. */
  "calls.selfView": { args: Record<never, never>; result: CallSelfView };
  "calls.setSelfView": { args: { view: CallSelfView }; result: CallSelfView };
  /** The messages of a 1:1 that came from another of the user's devices when this one was linked; `null` when none is kept. */
  "devices.imported": { args: { contact: ConversationId }; result: ImportedHistoryView | null };
  // admin
  /** The safety number and words shared with one group member; `notFound` for a non-member, `invalid` for ourselves. */
  "groups.memberSafety": { args: { group: ConversationId; member: MemberRef }; result: GroupMemberSafety };
  /** Marks a member verified on this device only. */
  "groups.setVerified": { args: { group: ConversationId; member: MemberRef; verified: boolean }; result: null };
  /** Badges this account shows in the group (sorted names). */
  "groups.shownBadges": { args: { group: ConversationId }; result: string[] };
  /** Shows or hides one of the account's badges to the group (two at most: `invalid` beyond). */
  "groups.setBadge": { args: { group: ConversationId; badge: string; shown: boolean }; result: string[] };
}

/** What the user compares with a contact, and the contact's key it is of. */
export interface SafetyView {
  key: ContactKeyId;
  digits: SafetyNumber;
  words: string[];
  qr: SafetyQr;
}

/** What two members compare to verify each other in a group. */
export interface GroupMemberSafety {
  digits: SafetyNumber;
  words: string[];
}

/** The core's bound on `SearchQuery.offset`. */
export const SEARCH_MAX_OFFSET = 10_000;

export type Op = keyof Operations;

/**
 * The only requests that name no account, each with its reason. Any other one
 * does not compile without it: a request added to `Operations` needs an
 * account until it is written here on purpose.
 */
export const ANY_ACCOUNT = {
  init: "starts the worker: no account is shown yet",
  snapshot: "answers with whichever account is current, which the page then shows",
  "accounts.switch": "its account is the one to open, not the one shown",
  "recovery.check": "checks the typed words only",
  "contacts.decodeQr": "reads the scanned text only",
  "release.check": "the served release against the public log",
  diagnostics: "counters, without content",
  "feed.reconnect": "the network changed, for any account",
  "calls.statement": "media path, outside the queue: touches the frame keys of the running call only",
  "calls.slotOwner": "media path, outside the queue: touches the frame keys of the running call only"
} as const satisfies Partial<Record<Op, string>>;

export type AnyAccountOp = keyof typeof ANY_ACCOUNT;

/** The requests that put something new in a chat: those answered with its message. */
export type SendOp = { [K in Op]: Operations[K]["result"] extends MessageId ? K : never }[Op];

/** Where each names the chat it goes to. A new one does not compile until it is written here. */
export const SENDS = { "conversations.send": "contact", "attachments.send": "contact", "polls.create": "group" } as const satisfies { [K in SendOp]: keyof Operations[K]["args"] };

/**
 * `account`: the one the page showed when the person pressed (`null`: none,
 * a new login). The worker refuses the request when another is current by its
 * turn, and gives the page a fresh snapshot before the refusal.
 * `onScreen`, for a send: the chat on screen at that moment. The worker refuses
 * a send that goes to another one, so no late change on the page can move it.
 */
export type ArgsOf<K extends Op> = Operations[K]["args"] & (K extends AnyAccountOp ? unknown : { account: AccountId | null }) & (K extends SendOp ? { onScreen: ConversationId | null } : unknown);
export type ResultOf<K extends Op> = Operations[K]["result"];

export type RequestOf<K extends Op> = { id: number; op: K } & ArgsOf<K>;
export type WorkerRequest = { [K in Op]: RequestOf<K> }[Op];
/** A request whose account (and chat shown, for a send) is not read yet. */
export type UnnamedRequest = { [K in Op]: { id: number; op: K } & Operations[K]["args"] }[Op];

export function forAnyAccount<R extends { op: Op }>(req: R): req is Extract<R, { op: AnyAccountOp }> {
  return Object.hasOwn(ANY_ACCOUNT, req.op);
}

export function isSend<R extends { op: Op }>(req: R): req is Extract<R, { op: SendOp }> {
  return Object.hasOwn(SENDS, req.op);
}

export type OkResponse<K extends Op> = { id: number; op: K; ok: true; result: ResultOf<K> };
export type ErrorResponse = { id: number; op: Op; ok: false; error: QxpError };
export type WorkerResponse = { [K in Op]: OkResponse<K> }[Op] | ErrorResponse;

export type WorkerPush =
  | { push: "events"; events: CoreEvent[]; snapshot: Snapshot }
  | { push: "feed"; state: FeedState }
  /** Our frame statements, each one message for the relay's data channel. */
  | { push: "statements"; messages: Uint8Array[] };

export type WorkerMessage = WorkerResponse | WorkerPush;

/** Narrows a response to the successful answer of `op` (checked at run time). */
export function isOkResponse<K extends Op>(response: WorkerResponse, op: K): response is WorkerResponse & OkResponse<K> {
  return response.ok && response.op === op;
}

/** Same as the core (`typingShowMs()`): a typing indicator without a new event hides after this. */
export const TYPING_SHOW_MS = 6_000;
/** Room for the core's avatar bound (one object segment, 59 376 bytes). */
export const MAX_AVATAR_BYTES = 64 * 1024;
/** Same bound as the core (`MAX_TEXT_BYTES`). */
export const MAX_TEXT_BYTES = 1024;
/** Most messages one `messagePage` call returns (the core's bound, also its page size). */
export const MESSAGE_PAGE_LIMIT = 200;
/** Our part in a user-created channel. */
export type ChannelRole = "owner" | "moderator";
/** Shortest passphrase of a channel key file, in characters (the core's `MIN_PASSPHRASE_CHARS`). */
export const MIN_KEY_PASSPHRASE = 12;
/** Messages pinned in one conversation at most (`QxpClient.maxPins()`). */
export const MAX_PINS = 10;
/** Targets of one forward at most. */
export const MAX_FORWARD_TARGETS = 8;
/** Most posts one `channelPosts` call returns. */
export const CHANNEL_PAGE_LIMIT = 200;
/** Largest file the core sends (100 MB). */
export const MAX_ATTACHMENT_BYTES = 100_000_000;
/** Largest preview the core accepts: it fits one 16 384-byte object frame. */
export const MAX_THUMBNAIL_BYTES = 15_344;
/** Longest file name the core keeps, in UTF-8 bytes. */
export const MAX_FILE_NAME_BYTES = 128;
/** The core's bound on `DeviceSettings.mediaCacheMb`. */
export const MEDIA_CACHE_MB = { min: 128, max: 16_384 } as const;

/** Error codes from the core: `remote:N` carries a qxp.2 wire error code (qxp-wire `ErrorCode`). */
const REMOTE_CODES: Readonly<Record<number, ErrorCode>> = {
  1: "invalid",
  2: "unsupported",
  3: "unauthorized",
  4: "quota",
  5: "powRequired",
  6: "conflict",
  7: "unavailable",
  8: "upgrade",
  9: "quota",
  10: "notFound",
  11: "invalid",
  12: "expired"
};

/** A login as the core keeps it (`canonical_login`). */
export function canonicalLogin(login: string): string {
  return login.trim().normalize("NFKC").toLowerCase();
}

/** Maps a core error text (static messages, never peer data) to a code. */
export function errorCodeOf(text: string): ErrorCode {
  const remote = /^remote:(\d{1,5})$/.exec(text);
  if (remote) return REMOTE_CODES[Number(remote[1])] ?? "internal";
  if (text === "busy") return "busy";
  if (text === "not initialized") return "notStarted";
  if (text.startsWith("network")) return "network";
  if (text === "timeout") return "timeout";
  if (text === "not logged in") return "notLoggedIn";
  if (text === "locked") return "locked";
  if (text === "weak passphrase") return "weakPassphrase";
  if (text === "quota") return "quota";
  if (text === "message too large") return "tooLarge";
  if (text === "not found") return "notFound";
  if (text === "old store") return "oldStore";
  if (text === "storage") return "storage";
  if (text === "not kept") return "notKept";
  if (text === "too many accounts") return "tooManyAccounts";
  if (text === "other login") return "otherLogin";
  if (text === "invalid input") return "invalid";
  if (text === "not an image") return "notAnImage";
  if (text.includes("authentication") || text.includes("opaque")) return "credentials";
  return "internal";
}

/** Page codes of the generated core `ErrorCode` (typed methods reject with `{ error: { code } }`). */
const CORE_CODES: Readonly<Record<CoreErrorCode["code"], ErrorCode>> = {
  unauthorized: "unauthorized",
  quota: "quota",
  conflict: "conflict",
  unavailable: "unavailable",
  notFound: "notFound",
  invalid: "invalid",
  unsupported: "unsupported",
  powRequired: "powRequired",
  locked: "busy",
  offline: "network",
  untrusted: "untrusted",
  blocked: "blocked",
  keyUnconfirmed: "keyUnconfirmed",
  notEditable: "notEditable",
  config: "configInvalid",
  rollback: "rollback",
  stateCorrupted: "stateCorrupted",
  // The call ends with its own `refused` state, which says why.
  callRefused: "unavailable",
  internal: "internal"
};

const CONFIG_CODES: Readonly<Record<ConfigFault, ErrorCode>> = {
  invalid: "configInvalid",
  rollback: "configRollback",
  keyChanged: "configKeyChanged",
  expired: "configExpired",
  splitView: "configSplitView",
  notLogged: "configNotLogged"
};

function isConfigFault(value: unknown): value is ConfigFault {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CONFIG_CODES, value);
}

function isCoreCode(value: unknown): value is CoreErrorCode["code"] {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CORE_CODES, value);
}

/**
 * Code of anything a core method threw: a `QxpError` object from the typed
 * methods, or an `Error` with a static text from the JSON-string ones.
 */
export function errorOf(error: unknown): ErrorCode {
  if (error instanceof Error) return errorCodeOf(error.message.slice(0, 120));
  if (typeof error === "object" && error !== null) {
    const inner: unknown = Reflect.get(error, "error");
    const code: unknown = typeof inner === "object" && inner !== null ? Reflect.get(inner, "code") : undefined;
    if (code === "config") {
      const reason: unknown = typeof inner === "object" && inner !== null ? Reflect.get(inner, "reason") : undefined;
      return isConfigFault(reason) ? CONFIG_CODES[reason] : "configInvalid";
    }
    if (isCoreCode(code)) return CORE_CODES[code];
  }
  return "internal";
}
