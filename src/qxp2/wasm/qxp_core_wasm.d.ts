/* tslint:disable */
/* eslint-disable */

/** One fully-qualified Unicode RGI emoji, as the core accepts it. */
export type Emoji = string & { readonly __brand: "Emoji" };



/** Session data of a call member (SDP, ICE restart). */
export type SignalPayload = Uint8Array;



/** Token of a native media stream (32 bytes). */
export type NativeMediaToken = Uint8Array;



/** Unpadded base64url identifiers (16 or 32 bytes), branded per kind. */
export type ConversationId = string & { readonly __brand: "ConversationId" };
export type MessageId = string & { readonly __brand: "MessageId" };
export type DeviceId = string & { readonly __brand: "DeviceId" };
export type ContactKeyId = string & { readonly __brand: "ContactKeyId" };
export type IdentityKeyId = string & { readonly __brand: "IdentityKeyId" };
export type Label = string & { readonly __brand: "Label" };
export type ObjectId = string & { readonly __brand: "ObjectId" };
export type ReadCap = string & { readonly __brand: "ReadCap" };
export type DeleteCap = string & { readonly __brand: "DeleteCap" };
export type MediaId = string & { readonly __brand: "MediaId" };
export type CallId = string & { readonly __brand: "CallId" };
export type KerId = string & { readonly __brand: "KerId" };
export type InviteId = string & { readonly __brand: "InviteId" };
export type InviteSecret = string & { readonly __brand: "InviteSecret" };
export type GroupLinkSecret = string & { readonly __brand: "GroupLinkSecret" };


/**
 * A batch of whiteboard operations, in order.
 */
export interface BoardOps {
    /**
     * Message id of the board's first batch; absent in that batch.
     */
    board?: MessageId;
    /**
     * 1 to 32.
     */
    ops: BoardOp[];
}

/**
 * A block of a profile page.
 */
export type ProfileBlock = { kind: "links"; links: NamedLink[] } | { kind: "voice"; hello?: VoiceHello } | { kind: "timeZone"; zone: TimeZone } | { kind: "friends" } | { kind: "kers" } | { kind: "badges" } | { kind: "unknown"; code: number; data: number[] };

/**
 * A call of this device.
 */
export interface CallView {
    call: CallId;
    conversation: ConversationId;
    direction: CallDirection;
    state: CallState;
    media: CallMedia;
    createdMs: number;
    /**
     * A group's voice room: joined at will, never rings.
     */
    room: boolean;
    /**
     * Group call or voice room (more than two parties possible).
     */
    group: boolean;
    /**
     * Our number in the call, once joined.
     */
    peer?: CallPeer;
    peers: CallPeerView[];
}

/**
 * A change to the vault's media blobs: write piece `piece` of entry
 * `media`, or, when `bytes` is absent, delete every piece of `media`
 * (`piece` is then 0).
 */
export interface MediaBlob {
    media: MediaId;
    piece: number;
    bytes?: Uint8Array;
}

/**
 * A contact (one direct conversation).
 */
export interface ContactView {
    conversation: ConversationId;
    displayName: string;
    /**
     * Safety number compared out of band.
     */
    verified: boolean;
    /**
     * Blocked on this device (CON): its messages are dropped unseen.
     */
    blocked: boolean;
    /**
     * The contact's key changed and the user has not verified it again.
     */
    keyChanged: boolean;
    /**
     * When this device learned of it, if it was recorded.
     */
    keyChangedMs: number | undefined;
    /**
     * The numbers of the present key were compared and did not match.
     */
    checkFailed: boolean;
    state: ContactState;
    createdMs: number;
}

/**
 * A contact of a restored address book (to reconnect).
 */
export interface RestoredContact {
    displayName: string;
    verified: boolean;
}

/**
 * A group as the user interface lists it.
 */
export interface GroupView {
    conversation: ConversationId;
    name: string;
    kind: GroupKind;
    /**
     * Disappearing-message timer of the current epoch.
     */
    timer: ExpiryTimer;
    members: number;
    devices: number;
    ownRole?: GroupRole;
    epoch: Epoch;
    /**
     * This device was removed: nothing more is read or sent.
     */
    removed: boolean;
    /**
     * Only members with a role may write.
     */
    locked: boolean;
    /**
     * Seconds a plain member waits between two messages (0: off).
     */
    slowModeS: number;
    /**
     * Something was received that cannot be shown before what the feed put
     * ahead of it comes, or can be read. What is shown is not up to date.
     */
    behind?: boolean;
    /**
     * A later version of the app changed this Kêr in a way this one cannot
     * read: nothing more is judged or changed there until it is updated.
     */
    needsUpdate?: boolean;
}

/**
 * A join request waiting for an admin's decision: the name the requester
 * chose and the request's nonce, which names it in a decision.
 */
export interface JoinRequestView {
    request: string;
    displayName: string;
    invite: InviteId;
}

/**
 * A link and the name its owner gave it. The name proves nothing: a
 * screen shows the host of `url` beside it.
 */
export interface NamedLink {
    url: ProfileLink;
    /**
     * At most 80 bytes. On a contact's link, absent too when it read like
     * another address than `url`.
     */
    name?: string;
}

/**
 * A link shown on a profile: `https://` only, printable ASCII only (an
 * internationalized host comes as punycode, so no look-alike letters),
 * and no user info, which would let `https://bank.example@evil.example`
 * read as the bank.
 */
export type ProfileLink = string;

/**
 * A member of a call.
 */
export interface CallPeerView {
    peer: CallPeer;
    /**
     * MLS leaf named by its verified announcement.
     */
    leaf?: number;
    verified: boolean;
    media?: MediaFlags;
    /**
     * Display name its announcement carried (not verified: a member names
     * itself).
     */
    name?: string;
}

/**
 * A member of a group: never a leaf index or a key, only the hash of its
 * contact key, its role and how many devices it has.
 */
export interface GroupMemberView {
    member: MemberRef;
    /**
     * The name the member chose when it joined (carried in its leaf).
     */
    displayName?: string;
    role?: GroupRole;
    devices: number;
    /**
     * MLS leaves of the member's devices in the current epoch, ascending:
     * a call tile names its leaf (`CallPeerView.leaf`).
     */
    leaves: number[];
    me: boolean;
    /**
     * Muted until then (this device's clock).
     */
    mutedUntilMs?: number;
    /**
     * This device verified the member (`setGroupMemberVerified`).
     */
    verified: boolean;
}

/**
 * A member of a group: the hash of its per-group contact key.
 */
export type MemberRef = ContactKeyId;

/**
 * A message of a conversation.
 */
export interface MessageView {
    id: MessageId;
    conversation: ConversationId;
    author: Author;
    /**
     * `unsupported` for content of a newer client: show "This message
     * needs a newer QxChat". A text shows its last edit.
     */
    content: AppContent;
    /**
     * Sender clock, display only.
     */
    sentAtMs: number;
    status: MessageState;
    /**
     * Where the Poste and the verified feed are with the message.
     */
    delivery: DeliveryStatus;
    /**
     * The author changed the text: show "edited"; the versions come from
     * `editHistory`.
     */
    edited: boolean;
    /**
     * Chips under the bubble, in the order each emoji first appeared.
     */
    reactions: ReactionCount[];
    /**
     * One of ours in a group while our read receipts are on: who has
     * read it.
     */
    seenBy?: SeenBy;
    /**
     * One of ours the contact will never read, or not as shown here: say
     * so in place of the tick.
     */
    notSent?: NotSent;
    /**
     * When the message disappears (show a timer icon); absent when it is
     * kept.
     */
    expiresAtMs?: number;
    /**
     * The message this one answers, for a reply.
     */
    quote?: Quote;
    /**
     * Pinned in its conversation (`pinnedMessages` lists them).
     */
    pinned: boolean;
    /**
     * Starred on this device (`savedMessages` lists every conversation's);
     * the other members never see it.
     */
    saved: boolean;
    /**
     * Replies in this message's thread, whether or not they are on this page.
     */
    threadReplies: number;
}

/**
 * A message quoted in a report, as the reporter's app had it.
 */
export interface ReportedMessage {
    text: string;
    /**
     * The end is missing: too long.
     */
    cut: boolean;
    edited: boolean;
    /**
     * It had a photo or a file, which is not sent.
     */
    attachment: boolean;
}

/**
 * A message read from a page alone, for an account whose state cannot be
 * opened: who wrote it is known, not the contact's name.
 */
export interface ReadableMessage {
    conversation: ConversationId;
    fromMe: boolean;
    sentAtMs: number;
    text: string;
}

/**
 * A moderation or membership action, as the admin log lists it.
 * Externally tagged: the group record keeps it in postcard.
 */
export type AdminAction = { added: { member: MemberRef } } | { removed: { member: MemberRef } } | { banned: { member: MemberRef } } | { unbanned: { member: MemberRef } } | { roleChanged: { member: MemberRef; role: GroupRole | undefined } } | "settingsChanged" | { muted: { member: MemberRef; untilMs: number } } | { unmuted: { member: MemberRef } } | { messagesDeleted: { count: number } };

/**
 * A moderator of a followed channel, as its verified log shows it.
 */
export interface ChannelModeratorView {
    /**
     * Base64url moderator id.
     */
    moderator: string;
    name: string;
    revoked: boolean;
}

/**
 * A name of the tz database ("Europe/Paris"). Only its form is checked:
 * the platform may not know the zone.
 */
export type TimeZone = string;

/**
 * A new recovery phrase to write down, and the words to type back
 * before it is registered (`recoveryConfirm`). Never persisted.
 */
export interface RecoveryChallenge {
    /**
     * 24 words of the English BIP-39 list, in order.
     */
    words: string[];
    /**
     * 0-based positions (ascending) of the 3 words to type back.
     */
    confirm: number[];
}

/**
 * A new text for one of the sender's own text messages (`target`, the
 * id of the original message, never of an earlier edit). The reply and
 * thread of the original stay.
 */
export interface Edit {
    target: MessageId;
    body: string;
}

/**
 * A page of the message store to write to the vault under the key
 * (`conversation`, `index`), or to delete there when `bytes` is absent.
 * `bytes` is a message store blob holding that one page.
 */
export interface MessagePageBlob {
    conversation: ConversationId;
    index: number;
    bytes?: Uint8Array;
}

/**
 * A planned event. Times are the sender's, in ms since 1970.
 */
export interface EventDetails {
    title: string;
    description?: string;
    startsAtMs: number;
    /**
     * After `startsAtMs`.
     */
    endsAtMs?: number;
    allDay: boolean;
    /**
     * Free text, never looked up on a map.
     */
    place?: string;
}

/**
 * A point of the board, 0 to 65 535 on each axis.
 */
export type BoardPoint = [number, number];

/**
 * A poll as every member tallies it: the last vote of each member in feed
 * order before the close. Votes are visible to the group.
 */
export interface PollView {
    poll: MessageId;
    question: string;
    options: PollOptionView[];
    multi: boolean;
    closesAtDay?: Day;
    closed: boolean;
    /**
     * Members who voted.
     */
    voters: number;
    /**
     * Our current vote (0: none).
     */
    ownChoices: number;
    /**
     * Our vote counts here, but came so near the closing day that members
     * who read it after the close may not count it.
     */
    ownVoteUncertain?: boolean;
    /**
     * We wrote the poll and it is still open.
     */
    canClose: boolean;
}

/**
 * A preview of a link in one of the sender's texts, made by the sender's
 * app over Tor; the receiver never fetches anything.
 */
export interface LinkPreview {
    target: MessageId;
    /**
     * `https://`, printable ASCII.
     */
    url: string;
    title?: string;
    description?: string;
    /**
     * The size range of the Kêr card (1 to 6); only with a Kêr link.
     */
    sizeBucket?: number;
    /**
     * The exact number of people, only when the card shows it.
     */
    count?: number;
}

/**
 * A reaction sent during a call, shown once over the sender's tile.
 */
export type CallReaction = "like" | "love" | "laugh" | "applause" | "surprised" | "celebrate";

/**
 * A received voice memo split for the decoder: `frames` concatenated,
 * `lengths[i]` the size of frame `i`, 20 ms each.
 */
export interface VoiceFrames {
    bitrate: VoiceBitrate;
    sampleRate: number;
    frameUs: number;
    durationMs: number;
    lengths: Uint8Array;
    frames: Uint8Array;
}

/**
 * A recorded hello, as drawn before it is fetched.
 */
export interface VoiceHello {
    durationMs: number;
    /**
     * 48 heights, 0 to 255.
     */
    waveform: number[];
    /**
     * The recording's media cache entry, once fetched
     * (`fetchVoiceHello`); never set on our own.
     */
    media?: MediaId;
}

/**
 * A role in a group; anyone without one is a plain member.
 */
export type GroupRole = "owner" | "admin" | "moderator";

/**
 * A short invite code: eight characters to read aloud or
 * type, usable once, until `expiresAtMs`.
 */
export interface InviteCode {
    /**
     * `XXXX-XXXX`, Crockford base32 (case and the dash do not matter
     * when typed back; `O`/`I`/`L` read as `0`/`1`/`1`).
     */
    code: string;
    expiresAtMs: number;
}

/**
 * A slice of a conversation, newest last: at most `limit` messages
 * older than `before` (the newest ones when absent).
 */
export interface PageRequest {
    before?: MessageId;
    /**
     * 1 to 200.
     */
    limit: number;
}

/**
 * A status as a profile message carries it: never `invisible` (that
 * status is sent as no status), with a lifetime counted from the
 * checkpoint that orders the message.
 */
export interface StatusContent {
    kind: StatusKind;
    text?: string;
    /**
     * 1 s to 30 days, in whole seconds.
     */
    lifetimeMs?: number;
}

/**
 * A text message.
 */
export interface Text {
    body: string;
    format?: TextFormat;
    replyTo?: MessageId;
    threadRoot?: MessageId;
    mentions?: MemberRef[];
    /**
     * `@everyone`: a mention of every member, honoured by receivers only
     * from a member with the right to manage the group policy.
     */
    everyone?: boolean;
    /**
     * Silent and forwarded only.
     */
    flags?: MessageFlags;
}

/**
 * A vote replaces the member's previous one; `choices` is a bit set of
 * option indices.
 */
export interface PollVote {
    poll: MessageId;
    choices: number;
}

/**
 * Account backup versions and the transparency log since start (memory
 * only, not persisted).
 */
export interface BackupLogCounts {
    /**
     * Versions written then logged.
     */
    logged: number;
    /**
     * Versions written whose log append failed (written again later).
     */
    logFailures: number;
    /**
     * Logged entries of this backup whose signature does not verify.
     */
    forgedEntries: number;
    /**
     * Restores refused: the backup served is below the highest logged
     * version.
     */
    rollbacksRefused: number;
    /**
     * Restores refused: the backup served differs from the one logged
     * for its version.
     */
    digestMismatches: number;
    /**
     * Restores of a version above every logged one (its log append failed,
     * or the log lookup left it out): unverifiable.
     */
    unlogged: number;
}

/**
 * Adds (`add`) or removes the sender's reaction `emoji` on a message.
 * The flag is explicit, so a repeated or replayed reaction changes
 * nothing.
 */
export interface Reaction {
    target: MessageId;
    emoji: Emoji;
    add: boolean;
}

/**
 * An attachment as the conversation shows it. The file key and
 * everything derived from it stay in the core.
 */
export interface AttachmentView {
    kind: FileKind;
    /**
     * Plaintext length in bytes.
     */
    size: number;
    /**
     * Untrusted text from the sender (kind `file` only).
     */
    name?: string;
    /**
     * When the Poste erases the chunks (ms since 1970, a whole hour).
     */
    expiresMs: number;
    hasThumbnail: boolean;
    /**
     * Video, audio and voice memos, from the sender.
     */
    durationMs?: number;
    /**
     * Voice memos: up to 64 amplitudes (0-255) to draw before the memo is
     * fetched.
     */
    waveform?: number[];
    flags?: MessageFlags;
    meta?: MediaMeta;
}

/**
 * An item of the board: its author (absent: the sender) and the
 * author's id for it.
 */
export interface BoardItemRef {
    author?: MemberRef;
    id: number;
}

/**
 * An operation on a checklist. A list is named by the message id of its
 * `Create`, an item by its number: the created items first, then each
 * `Add` in feed order.
 */
export type ChecklistOp = { op: "create"; title: string; items: string[]; othersAdd: boolean; othersMark: boolean } | { op: "add"; list: MessageId; text: string } | { op: "mark"; list: MessageId; item: number; done: boolean } | { op: "remove"; list: MessageId; item: number };

/**
 * An operation on a shared note, named by the message id of its
 * `Create`. Updates are CRDT updates, checked by the CRDT library.
 */
export type NoteOp = { op: "create"; title: string } | { op: "update"; note: MessageId; update: number[] } | { op: "snapshot"; note: MessageId };

/**
 * An operation on an event, named by the message id of its `Create`.
 */
export type EventOp = ({ op: "create" } & EventDetails) | { op: "rsvp"; event: MessageId; answer: RsvpAnswer } | { op: "cancel"; event: MessageId };

/**
 * Badges an admin offers to a contact.
 */
export interface BadgeGift {
    /**
     * In the order the admin chose.
     */
    items: GiftItem[];
    /**
     * Whether this device still holds codes to accept.
     */
    open?: boolean;
}

/**
 * Call signalling refused or dropped, by reason (memory only).
 */
export interface CallCounts {
    /**
     * Boxes that did not open under the call key: forged, of another call
     * or attributed to another member.
     */
    forged: number;
    /**
     * Boxes seen before, older than the member's last, or reusing a
     * closed sender stream.
     */
    replayed: number;
    /**
     * Boxes for another member.
     */
    misdirected: number;
    /**
     * Boxes that opened but whose content is not valid.
     */
    malformed: number;
    /**
     * Entry announcements that did not verify against the conversation.
     */
    announcementsRefused: number;
    /**
     * Call messages of the conversation (invite, accept...) dropped:
     * unknown call, expired, duplicate, or over the call limit.
     */
    messagesDropped: number;
    /**
     * Studio records that were not expected (`ERROR`, unknown member).
     */
    studioErrors: number;
    /**
     * Invitations read in another epoch than the one they name: they end
     * as missed calls unless the caller sends them again in time.
     */
    staleInvites: number;
    /**
     * Invitations of a call already seen on this device.
     */
    replayedInvites: number;
    /**
     * Call messages from a member with no say at that point (an answer
     * from the caller, a cancel from another leaf...).
     */
    wrongParty: number;
    /**
     * Answers that came second in the feed.
     */
    superseded: number;
    /**
     * Messages about a call of another device of this account.
     */
    elsewhere: number;
    /**
     * Invitations that crossed our own call to the same contact: one of
     * the two calls was kept on both sides.
     */
    crossed: number;
    /**
     * Our invitations sent again because a commit was ordered before them.
     */
    reinvites: number;
    /**
     * Host controls and key grants refused: from a member that is no
     * host, against a host, of a member not waiting, past the waiting
     * limit.
     */
    hostRefused?: number;
}

/**
 * Content the user sends.
 */
export type OutgoingContent = { type: "text"; body: string; format?: TextFormat; replyTo?: MessageId; mentions?: MemberRef[]; everyone?: boolean } | { type: "edit"; target: MessageId; body: string } | { type: "reaction"; target: MessageId; emoji: Emoji; add: boolean } | { type: "expiryChange"; timer: ExpiryTimer } | { type: "delete"; targets: MessageId[] };

/**
 * Content types. Numbers are frozen: never renumber or reuse one.
 */
export type ContentType = "text" | "edit" | "delete" | "reaction" | "attachment" | "pollCreate" | "pollVote" | "readReceipt" | "expiryChange" | "profile" | "callEvent" | "groupEvent" | "whiteboardOp" | "handshakeObject" | "historyBundle" | "pollClose" | "pin" | "linkPreview" | "checklist" | "event" | "sharedNote" | "profileExtra" | "badgeGift" | "concordiaChanges" | "concordiaHeads" | "concordiaRequest" | "concordiaTokens" | "concordiaHistory" | "concordiaSession" | "concordiaPromotion" | "concordiaWipe";

/**
 * Corner of the call stage that holds the self view.
 */
export type SelfViewCorner = "topStart" | "topEnd" | "bottomStart" | "bottomEnd";

/**
 * Counters for support and tests.
 */
export interface Diagnostics {
    openInvites: number;
    /**
     * Conversation epochs whose items are watched (current and past).
     */
    liveEpochs: number;
    /**
     * Entries the feed connections watch: one per conversation epoch and
     * open invitation for each slot they serve.
     */
    watchEntries: number;
    /**
     * Wanted entries left out to stay within one connection's limit (the
     * oldest slots first): their items are not received.
     */
    watchLeftOut: number;
    /**
     * Counters skipped by a sender and not received yet.
     */
    counterGaps: number;
    retryItems: number;
    pendingDeposits: number;
    tokens: number;
    feedInitialized: boolean;
    feedEpoch: number;
    feedSize: number;
    /**
     * Items received after the last verified checkpoint (kept across a
     * reconnection).
     */
    unverifiedItems: number;
    /**
     * Contexts whose token request failed in a login channel (register,
     * login, recovery); a background refill takes over.
     */
    loginRefillFailures: number;
    /**
     * Log syncs repeated because an entry the client needed was not yet
     * under a cosigned head (bounded wait, then the usual alarm).
     */
    witnessWaits: number;
    /**
     * Tokens dropped before use because a newer key generation of their
     * `(context, day)` was logged.
     */
    staleTokensDropped: number;
    /**
     * Log heads refused because the witnesses cosigned them more than
     * an hour ago (a view the server stopped updating).
     */
    staleLogHeads: number;
    /**
     * Receipts deposited (delivered and read together count once).
     */
    receiptsSent: number;
    /**
     * Receipts carried by one of our messages instead.
     */
    receiptsCarried: number;
    lastError: string | undefined;
    feedCounts: FeedCounts;
    drops: DropCounts;
    channel: ChannelCounts;
    calls?: CallCounts;
    backupLog: BackupLogCounts;
    kt: KtCounts;
}

/**
 * Days since 1970-01-01 UTC: the only server-visible time unit.
 */
export type Day = number;

/**
 * Decoded content, one variant per implemented [`ContentType`]; the
 * tracks add theirs through `ContentHandler`.
 */
export type AppContent = ({ type: "text" } & Text) | ({ type: "profile" } & ProfileContent) | ({ type: "profileExtra" } & ProfileExtraContent) | ({ type: "edit" } & Edit) | ({ type: "delete" } & Delete) | { type: "deleted" } | ({ type: "reaction" } & Reaction) | ({ type: "receipt" } & Receipt) | ({ type: "expiryChange" } & ExpiryChange) | ({ type: "attachment" } & AttachmentView) | ({ type: "groupEvent" } & GroupEvent) | ({ type: "pollCreate" } & PollCreate) | ({ type: "pollVote" } & PollVote) | ({ type: "pollClose" } & PollClose) | ({ type: "pin" } & Pin) | ({ type: "linkPreview" } & LinkPreview) | ({ type: "checklist" } & ChecklistOp) | ({ type: "event" } & EventOp) | ({ type: "sharedNote" } & NoteOp) | ({ type: "whiteboard" } & BoardOps) | ({ type: "badgeGift" } & BadgeGift) | { type: "unsupported"; contentType: number; schema: number };

/**
 * Deletes for everyone up to [`crate::model::MAX_DELETE_TARGETS`] of
 * the sender's own messages. Deleting only on this device is never sent.
 */
export interface Delete {
    targets: MessageId[];
}

/**
 * Delivery of a message (`Acked` is a promise, `Included` is under
 * a verified checkpoint).
 */
export type DeliveryStatus = { state: "queued" } | { state: "acked"; seq: Seq | undefined } | { state: "included"; seq: Seq | undefined } | { state: "received" };

/**
 * Disappearing-message timer.
 */
export type ExpiryTimer = "off" | "min1" | "min5" | "hour1" | "hour8" | "day1" | "week1" | "week4";

/**
 * Error codes.
 */
export type ErrorCode = { code: "unauthorized" } | { code: "quota" } | { code: "conflict" } | { code: "unavailable" } | { code: "notFound" } | { code: "invalid" } | { code: "unsupported" } | { code: "powRequired"; bits: number } | { code: "locked" } | { code: "offline" } | { code: "untrusted" } | { code: "blocked" } | { code: "keyUnconfirmed"; contact: ConversationId; key: ContactKeyId } | { code: "notEditable" } | { code: "config"; reason: ConfigFault } | { code: "rollback" } | { code: "stateCorrupted" } | { code: "callRefused"; refusal: CallRefusal } | { code: "internal" };

/**
 * Error of a boundary method.
 */
export interface QxpError {
    error: ErrorCode;
}

/**
 * Events, drained by the platform.
 */
export type ClientEvent = { type: "conversationAdded"; conversation: ConversationId } | { type: "message"; conversation: ConversationId; message: MessageId } | { type: "messageChanged"; conversation: ConversationId; message: MessageId } | { type: "messagesRead"; conversation: ConversationId; upTo: MessageId } | { type: "messagesDelivered"; conversation: ConversationId; upTo: MessageId } | { type: "messageExpired"; conversation: ConversationId; message: MessageId } | { type: "messageStatus"; message: MessageId; status: DeliveryStatus } | { type: "notification"; conversation: ConversationId; message: MessageId; unread: number; content: NotificationContent; silent?: boolean } | { type: "profileChanged"; conversation: ConversationId } | { type: "ownProfileChanged" } | { type: "alarm"; alarm: Alarm; conversation?: ConversationId } | { type: "messagesLost"; fromSlot: Slot; toSlot: Slot } | { type: "typingChanged"; conversation: ConversationId; typing: boolean } | { type: "channelUpdated" } | { type: "attachment"; message: MessageId } | { type: "callIncoming"; call: CallId; conversation: ConversationId; media: CallMedia } | { type: "callMissed"; conversation: ConversationId; media: CallMedia } | { type: "callState"; call: CallId; state: CallState } | { type: "callPeer"; call: CallId; peer: CallPeer; change: PeerChange } | { type: "callSignal"; call: CallId; from: CallPeer; payload: SignalPayload } | { type: "callMediaState"; call: CallId; peer: CallPeer; media: MediaFlags } | { type: "callReaction"; call: CallId; peer: CallPeer; reaction: CallReaction } | { type: "callRelay"; call: CallId; message: RelayMessage } | { type: "callHost"; call: CallId; event: CallHostEvent } | { type: "groupChanged"; conversation: ConversationId } | { type: "mentioned"; conversation: ConversationId; message: MessageId } | { type: "pollUpdated"; conversation: ConversationId; poll: MessageId } | { type: "joinRequested"; conversation: ConversationId } | { type: "updateNeeded"; conversation: ConversationId } | { type: "groupChangeRefused"; conversation: ConversationId; by: MemberRef } | { type: "groupChangeLost"; conversation: ConversationId; message?: MessageId } | { type: "contactRestored"; contactKey: ContactKeyId } | { type: "devicesChanged" };

/**
 * Feed epoch, or MLS epoch of a conversation.
 */
export type Epoch = number;

/**
 * Feed records received since start (memory only, not persisted).
 */
export interface FeedCounts {
    frames: number;
    items: number;
    checkpoints: number;
    verified: number;
    rejected: number;
    /**
     * Entry sets the Poste refused (over its watch limit).
     */
    watchRefused: number;
    /**
     * Items dropped unproven: another conversation's item in one of our
     * buckets (its MAC is not ours), or one pushed after its entry was
     * removed.
     */
    foreign: number;
    /**
     * Connections replaced because they left a checkpoint request
     * unanswered while the head was ahead of them.
     */
    stalls: number;
    /**
     * Items of ours received again and handled once: every new connection
     * of a slot gets the slot's items from its start.
     */
    repeated: number;
    /**
     * Catch-up connections opened for missed slots.
     */
    catchUps: number;
    /**
     * Checks of the final checkpoints after a rotation that found an epoch
     * ending before the next one starts (`feed-epoch-gap`).
     */
    epochGaps: number;
    /**
     * Not checked after a rotation, since only a request naming the
     * client's own past could: epoch boundaries older than the window (an
     * absence longer than it), and heads behind their epoch's final.
     */
    epochsUnchecked: number;
    /**
     * Epoch checks dated by the device's UTC clock: the latest signed
     * checkpoint time was more than a day away from it.
     */
    checkClockSkews: number;
}

/**
 * Flags of a member's `MEDIA_STATE`.
 */
export interface MediaFlags {
    microphone: boolean;
    camera: boolean;
    screen: boolean;
    deafened: boolean;
}

/**
 * Format recognised from the leading bytes. Formats nobody renders or
 * strips are `other`.
 */
export type DetectedType = "jpeg" | "png" | "webp" | "gif" | "svg" | "heif" | "avif" | "mp4" | "quickTime" | "webm" | "ogg" | "m4a" | "pdf" | "html" | "xml" | "zip" | "voiceMemo" | "other";

/**
 * Generation of a key (rotations).
 */
export type Generation = number;

/**
 * Group state changes that live in the feed order rather than in the MLS
 * group context: frequent or large ones, checked against the roles of the
 * epoch they arrive in.
 */
export type GroupEvent = { event: "metadata"; title: string; description: string; icon?: number[] } | { event: "mute"; member: MemberRef; untilMs: number } | { event: "unmute"; member: MemberRef } | { event: "moderatorDelete"; targets: MessageId[] } | { event: "banEntry"; member: MemberRef } | { event: "unban"; member: MemberRef } | { event: "inviteCreated"; inviteId: InviteId; secret: InviteSecret; uses: number; approval: boolean; expiresDay: Day } | { event: "inviteRevoked"; inviteId: InviteId } | { event: "pin"; target: MessageId } | { event: "invitation"; link: GroupLinkSecret; title: string } | { event: "unpin"; target: MessageId };

/**
 * How a call ended.
 */
export type CallEnd = { reason: "hungUp" } | { reason: "remoteHungUp" } | { reason: "declined" } | { reason: "cancelled" } | { reason: "missed" } | { reason: "noAnswer" } | { reason: "answeredElsewhere" } | { reason: "refused"; refusal: CallRefusal } | { reason: "connectionLost" } | { reason: "unreachable" } | { reason: "roomChanged" } | { reason: "removed" };

/**
 * How much of the profile one contact receives. Like the other
 * conversation overrides it only takes away.
 */
export type ProfileSharing = "full" | "nameOnly";

/**
 * How the client shows a received file.
 *
 * - `inlineImage`: only as `<img src="blob:...">` of a `Blob` typed
 *   `blobType`. For SVG that is the SVG 2 secure mode (no script, no
 *   external reference); never inline markup, `v-html`, `<object>`,
 *   `<embed>`, `<iframe>` or a top-level navigation to the blob.
 * - `inlineVideo` / `inlineAudio`: a `<video>` / `<audio>` element on the
 *   blob.
 * - `downloadOnly`: a file card; saving writes the bytes with type
 *   `application/octet-stream`, nothing is rendered or opened.
 * - `voiceMemo`: a voice memo; play the frames of `voiceFrames` with
 *   WebCodecs `AudioDecoder` (Opus, mono, 48 kHz).
 * - `refused`: the bytes are not what the kind announced (another format,
 *   a polyglot, trailing data, metadata an honest sender strips, active
 *   SVG): a "file refused" card, no preview, no save. Counted in
 *   `diagnostics().drops.attachmentsRefused`.
 */
export type RenderPolicy = "inlineImage" | "inlineVideo" | "inlineAudio" | "voiceMemo" | "downloadOnly" | "refused";

/**
 * How this device carries the media of one call. `Direct` (UDP to our
 * relay) shows the relay this device's address and is the default once
 * the user has seen the call IP notice; `Tor` keeps the address hidden at
 * the cost of delay (often above 400 ms mouth to ear).
 */
export type CallTransport = "direct" | "tor";

/**
 * Index of a time slot of the feed labels (server time / slot length).
 */
export type Slot = number;

/**
 * Items addressed to us (watched labels) or our own deposits that were not
 * shown or not proven, by reason (memory only, not persisted).
 */
export interface DropCounts {
    /**
     * The label's MAC was ours but the envelope did not open (forged or
     * damaged).
     */
    wrongKey: number;
    /**
     * MLS refused an authentic envelope (replay, too old, forged).
     */
    mlsRefused: number;
    /**
     * A message already shown (same id).
     */
    duplicates: number;
    /**
     * From a blocked contact (on purpose).
     */
    blocked: number;
    /**
     * Items whose label slot is not one the connection watches (an old
     * item replayed under a new sequence number, or a hostile Poste).
     */
    wrongSlot: number;
    /**
     * Skipped counters not tracked for the withheld-message alarm (bound
     * reached).
     */
    counterGapsDropped: number;
    /**
     * Items received under an entry of ours whose epoch keys were dropped
     * before the item was processed.
     */
    epochKeysExpired: number;
    /**
     * Items covered by a verified checkpoint whose inclusion path the
     * Poste did not push with it: never shown, fetched again on the next
     * connection (with the `feed-proof-refused` alarm).
     */
    proofMissing: number;
    /**
     * Items older than any checkpoint the client can still prove against.
     */
    tooOld: number;
    /**
     * Items refused because too many were waiting for their proof; asked
     * again from their position on the next connection.
     */
    pendingOverflow: number;
    /**
     * Own acknowledged deposits that could not be proven (no covering
     * checkpoint, or the Poste refused the proof): never `included`.
     */
    ownUnprovable: number;
    /**
     * Application messages of a content type this version does not know
     * (sent by a newer client): shown as "update to read".
     */
    unsupported: number;
    /**
     * Authentic application messages that are not a valid encoding of a
     * known schema (refused whole, never shown).
     */
    malformed: number;
    /**
     * Messages of a one-to-one conversation whose sides this device does
     * not know, so that it cannot name them: lost, a fault of ours.
     */
    sideUnknown: number;
    /**
     * Badge proofs of a profile that do not verify for this conversation
     * and sender when they arrive (copied, forged, or expired).
     */
    badgeProofsRefused: number;
    /**
     * Edits and reactions whose target this conversation does not have.
     */
    unknownTarget: number;
    /**
     * Edits of a message the sender did not write (wrong sender leaf or
     * contact key), or of a message that is not a text.
     */
    rejectedNotAuthor: number;
    /**
     * Edits ordered more than 24 hours after their target, including our
     * own when the feed ordered them too late.
     */
    editWindowClosed: number;
    /**
     * Edits beyond the per-message bound, reactions beyond the distinct
     * emoji bound of a message.
     */
    overLimit: number;
    /**
     * File chunks the Poste served that did not authenticate (another
     * object, altered bytes, wrong class or length).
     */
    attachmentChunksRefused: number;
    /**
     * File chunks the Poste answered `NotFound` for before the manifest's
     * expiry (withheld, or read too often by others on the replica).
     */
    attachmentChunksMissing: number;
    /**
     * File chunk reads or writes put off because the Guichet gave no
     * tokens beyond the reserve kept for single operations.
     */
    transfersHeldForReserve: number;
    /**
     * Parcels refused because too many were waiting to be taken.
     */
    parcelsOverflow: number;
    /**
     * Typing signals refused: label not expected, AEAD not opening
     * (forged, altered, another epoch), replayed or stale send time.
     */
    signalsRefused: number;
    /**
     * Typing signals not sent: no signal token, or refused by the Poste.
     */
    signalsUnsent: number;
    /**
     * Read positions received while our own read receipts are off (on
     * purpose: they are seen only by a user who sends them), and
     * receipts of our other devices.
     */
    receiptsIgnored: number;
    /**
     * Receipts naming a message of their own sender, or received in a
     * conversation of more than `MAX_RECEIPT_DEVICES` devices.
     */
    receiptsRefused: number;
    /**
     * Our receipts dropped after an error that a retry would not fix.
     */
    receiptsUnsent: number;
    /**
     * Our receipts no message of ours carried within a week, where
     * deposits are tied to connections (they never leave alone there).
     */
    receiptsExpired: number;
    /**
     * Messages whose disappearing timer had run out before they reached
     * this device (never shown).
     */
    expiredOnArrival: number;
    /**
     * Received files not shown because their bytes are not what their
     * kind announced (`RenderPolicy::Refused`).
     */
    attachmentsRefused: number;
    /**
     * Automatic downloads not scheduled because the queue was full (the
     * file stays one tap away).
     */
    mediaJobsDropped: number;
    /**
     * Attachment manifests that name no replica for this device (a sender
     * that counted the conversation's devices wrong).
     */
    attachmentsUnassigned: number;
    /**
     * Group items not taken by the group engine before the queue filled:
     * the oldest are dropped.
     */
    groupItemsOverflow?: number;
    /**
     * Items of a held group refused by the group engine (each also counted
     * by cause in the group).
     */
    groupRefused?: number;
    /**
     * Of those, proposals, commits and moderation events refused by the
     * group policy.
     */
    groupPolicyRejected?: number;
    /**
     * `@everyone` from a member not allowed to use it: the message is
     * kept, nobody is notified.
     */
    mentionEveryoneRefused?: number;
    /**
     * Poll votes and closes refused: unknown poll, choices the poll does
     * not offer, a close by someone other than the author.
     */
    pollRefused?: number;
    /**
     * Votes ordered after their poll closed.
     */
    pollVotesAfterClose?: number;
    /**
     * Group messages not shown: their author was muted, or wrote against
     * the lock or the slow mode.
     */
    groupHidden?: number;
    /**
     * Direct invitations to a group dropped after failing to join.
     */
    groupOffersDropped?: number;
    /**
     * Stored downloads that could not go on after a reload (a record that
     * does not decode or does not match the cache, or a file without
     * links): their part is fetched again from the start on a tap.
     */
    attachmentResumesDropped?: number;
    /**
     * Changes of ours whose commit lost to a concurrent one and that this
     * device could not make again on the new epoch (`groupChangeLost`).
     */
    groupChangesLost?: number;
    /**
     * Second profile messages (banner and links) from a contact whose
     * first profile message never arrived.
     */
    profileExtrasOrphaned?: number;
    /**
     * Verified items, or peer commits deferred earlier, whose processing
     * failed for good (malformed or hostile content, an object that does
     * not match its reference).
     */
    itemsDropped?: number;
}

/**
 * Key transparency of 1:1 conversations since start (memory only).
 */
export interface KtCounts {
    /**
     * Own entries appended.
     */
    logged: number;
    /**
     * Appends that failed (tried again later).
     */
    logFailures: number;
    /**
     * Peers whose logged commitment matched.
     */
    proven: number;
    /**
     * Lookups that found no peer entry yet (tried again later).
     */
    peerAbsent: number;
    /**
     * Peer commitments that are not the key seen.
     */
    mismatches: number;
    /**
     * Another commitment under an own label.
     */
    conflicts: number;
    /**
     * Lookups answered under a map epoch that is not the latest one
     * witnessed (tried again later).
     */
    staleEpochs: number;
    /**
     * Own entries taken by the Poste and still absent from the map
     * several epochs later.
     */
    withheld: number;
    /**
     * Checks that found a peer generation logged beyond the keys this
     * device accepted (its rotation commit not read yet; tried again).
     */
    peerAhead: number;
    /**
     * Own contact-key rotations merged.
     */
    rotations: number;
    /**
     * Own rotations dropped because a commit of the peer came first.
     */
    rotationsLost: number;
    /**
     * Peer contact-key rotations accepted.
     */
    peerRotations: number;
    /**
     * Rotations of our contact key by the household device holding it,
     * accepted by this device in a conversation it joined.
     */
    siblingRotations: number;
    /**
     * Restores from the words: asked by this device, contacts' accepted
     * (their key was their next logged generation), refused or dropped,
     * and conversations this device joined back.
     */
    restoresAsked: number;
    restoresAccepted: number;
    restoresRefused: number;
    restoresJoined: number;
    /**
     * Checks of a contact's restore request whose key was not in the map
     * yet (checked again later).
     */
    restoresDelayed: number;
    /**
     * Restores of the contact's side committed by our authority device
     * and followed by this household device after the same check.
     */
    restoresFollowed: number;
    /**
     * Device certificates appended.
     */
    devicesLogged: number;
    /**
     * Device certificates in the map that this household did not issue.
     */
    devicesUnknown: number;
    /**
     * Invitations refused and conversations stopped on a revoked peer key.
     */
    revoked: number;
    /**
     * Own revocations logged.
     */
    revocationsLogged: number;
    /**
     * Revocation appends that failed (tried again later).
     */
    revocationFailures: number;
    /**
     * Device certificates issued by this authority device.
     */
    devicesCertified: number;
    /**
     * Peer devices found logged by the peer's household.
     */
    peerDevicesLogged: number;
    /**
     * Peer devices still unlogged after the grace period, or beyond the
     * number a conversation tracks.
     */
    peerDevicesUnlogged: number;
}

/**
 * Kind of a conversation (one MLS group each).
 */
export type ConversationKind = { kind: "direct" } | { kind: "group"; group: GroupKind } | { kind: "publicChannel" } | { kind: "household" };

/**
 * Marks the sender sets on a text or a file. The receiver's client
 * honours them; a modified client can ignore them. Also kept by the
 * message store (postcard): no field is ever skipped.
 */
export interface MessageFlags {
    /**
     * No sound or vibration for the receiver.
     */
    silent?: boolean;
    /**
     * Show "Forwarded". The original author is never carried.
     */
    forwarded?: boolean;
    /**
     * Files only (image, video, voice): opened once, then removed.
     */
    viewOnce?: boolean;
}

/**
 * Media a member sends.
 */
export interface CallMedia {
    audio: boolean;
    video: boolean;
    screen: boolean;
}

/**
 * Media frames this device encrypted and decrypted in the running call,
 * and the incoming ones it refused (never played).
 */
export interface FrameCounts {
    encrypted: number;
    decrypted: number;
    malformed: number;
    unknownKey: number;
    replayed: number;
    authFailed: number;
    /**
     * Decrypted frames whose padding did not parse.
     */
    badPadding: number;
    /**
     * Frames of one member that came on another member's stream.
     */
    wrongSender: number;
    /**
     * Frames refused by their sender's statements: absent from them, or
     * on a stream stopped by a bad or missing statement.
     */
    unverified: number;
    /**
     * Statements we sealed.
     */
    statements: number;
    /**
     * Statements dropped because the media path did not take them.
     */
    statementsDropped: number;
    /**
     * Members' statements refused (bad signature, contradiction, unknown sender).
     */
    statementsRefused: number;
    /**
     * Streams stopped because frames waited too long for their statement.
     */
    statementsMissing: number;
    /**
     * Go Live manifests we signed.
     */
    manifests: number;
    /**
     * Broadcasters' manifests refused (bad signature, chain, entry); each
     * stops that broadcast.
     */
    manifestsRefused: number;
    /**
     * Broadcasts stopped because their manifests stopped.
     */
    manifestsMissing: number;
    /**
     * Frames of a broadcast not shown: no verified manifest (yet), or the
     * broadcast was stopped.
     */
    liveUnverified: number;
}

/**
 * Messages of the contact the user has not seen in one conversation.
 */
export interface UnreadCount {
    conversation: ConversationId;
    unread: number;
}

/**
 * Network type as the platform sees it: the app from the system
 * (Android `isActiveNetworkMetered`), a browser from
 * `navigator.connection.type` where it exists (`wifi` and `ethernet`
 * unmetered, `cellular` metered).
 */
export type NetworkKind = "unmetered" | "metered" | "unknown";

/**
 * Number of a member in one call, drawn at random by the Studio for
 * each join; says nothing about who the member is.
 */
export type CallPeer = number;

/**
 * One badge of a gift.
 */
export interface GiftItem {
    badge: string;
}

/**
 * One badge, as arranged or as it is to be drawn.
 */
export interface BadgeStyle {
    badge: string;
    /**
     * 0 its own, 1 to 10 the palette, 11 the accent of the profile.
     */
    colour: number;
    /**
     * Beside the name; in the pile otherwise.
     */
    beside: boolean;
}

/**
 * One call of the history.
 */
export interface CallLogEntry {
    /**
     * The call's handle, or a fresh one for an invitation that never
     * rang; local only.
     */
    id: CallId;
    conversation: ConversationId;
    direction: CallDirection;
    media: CallMedia;
    end: CallEnd;
    /**
     * When it started ringing (or was placed) here.
     */
    startedMs: number;
    /**
     * Someone answered: a member reached the call.
     */
    answered: boolean;
    /**
     * From the answer to the end; 0 when never answered.
     */
    durationMs: number;
    /**
     * Rang here and nobody answered it, on any of our devices.
     */
    missed: boolean;
    /**
     * Erased at this time (the conversation's disappearing timer).
     */
    expiresMs?: number;
}

/**
 * One change of our receive slots.
 */
export type StreamChange = { change: "added"; stream: number; owner: CallPeer; kind: StreamKind; slot: string } | { change: "removed"; stream: number };

/**
 * One line of a group's admin log: who did what, when this device
 * learned it (its own clock).
 */
export interface AdminLogEntry {
    atMs: number;
    actor: MemberRef;
    action: AdminAction;
}

/**
 * One message a forward made.
 */
export interface ForwardedMessage {
    /**
     * The message that was forwarded.
     */
    source: MessageId;
    /**
     * Where the new message is.
     */
    conversation: ConversationId;
    /**
     * The new message, ours: a text is deposited already, a file is
     * `uploading` until [`Client::transfer_step`] has put its chunks.
     */
    message: MessageId;
}

/**
 * One of our messages as its recipients have it, for the "Info" sheet.
 */
export interface MessageInfo {
    message: MessageId;
    /**
     * As `MessageView.status`.
     */
    status: MessageState;
    /**
     * Our clock when it was sent.
     */
    sentAtMs: number;
    /**
     * The contact of a one-to-one conversation, or every other member
     * of a group in member order. Empty where receipts are not exchanged
     * (a blocked contact, a group of more than 32 devices).
     */
    recipients: RecipientInfo[];
}

/**
 * One of our open invite links (revoked, expired and used-up ones are
 * not listed): `uses` 0 is unlimited; valid through `expires_day`.
 */
export interface InviteLinkView {
    invite: InviteId;
    uses: number;
    used: number;
    approval: boolean;
    expiresDay: Day;
}

/**
 * One of our uploads whose bytes this session needs:
 * [`crate::client::Client::next_stalled_upload`].
 */
export interface StalledUpload {
    message: MessageId;
    full: CachedCopy;
    thumbnail?: CachedCopy;
}

/**
 * One of the user's devices, for the "my devices" page.
 */
export interface HouseholdDeviceView {
    /**
     * Opaque id of the device (to revoke it).
     */
    id: string;
    name: string;
    addedDay: Day;
    thisDevice: boolean;
}

/**
 * One post, covered by a witnessed head of the channel log.
 */
export interface ChannelPostView {
    /**
     * Leaf index of the post in the channel log (unique, increasing).
     */
    index: number;
    /**
     * Display name of the moderator's certificate when the post was read.
     */
    author: string;
    /**
     * Base64url SHA-256 of the moderator's key.
     */
    moderator: string;
    day: Day;
    replyTo: number | undefined;
    text: string;
    /**
     * Set when the post was removed; its text is then empty.
     */
    removed: ChannelRemoval | undefined;
    /**
     * Posted under this account's moderator key (it may retract it).
     */
    mine: boolean;
}

/**
 * One tab of the shared media screen.
 */
export type SharedMediaKind = "media" | "files" | "links" | "voice";

/**
 * One version of an edited text, oldest first: the original, then each
 * edit.
 */
export interface MessageVersion {
    body: string;
    /**
     * Sender clock, display only.
     */
    sentAtMs: number;
}

/**
 * Opus constant bitrate of voice memos.
 */
export type VoiceBitrate = "kbps16" | "kbps24";

/**
 * Our cached copy of a file being sent: its vault blobs are pieces
 * 0 to `pieces - 1` of `media`.
 */
export interface CachedCopy {
    media: MediaId;
    pieces: number;
}

/**
 * Outcome of `checkRelease`: the served web release against the
 * transparency log and the minimum version of the signed configuration.
 */
export type ReleaseStatus = "logged" | "notLogged" | "belowMinimum";

/**
 * Outcome of `restoreBackup`.
 */
export interface RestoredBackupView {
    version: number;
    /**
     * Day number (days since 1970-01-01) the version was written.
     */
    writtenDay: number;
    displayName: string;
    contacts: RestoredContact[];
    /**
     * Same identity key, hence the same safety numbers, as before.
     */
    identityRestored: boolean;
    /**
     * False: words of a former sheet. They still opened a backup, but are
     * not the account's: this device writes no backup under them.
     */
    wordsValid: boolean;
    freshness: BackupFreshness;
}

/**
 * Outcome of `verifyQr`.
 */
export type QrVerification = "match" | "mismatch";

/**
 * Overrides for one conversation. They only take away: a typing
 * indicator is sent in a conversation when both [`Settings::typing`] and
 * [`ConversationSettings::typing`] are on.
 */
export interface ConversationSettings {
    typing?: boolean;
    /**
     * No notification for this conversation before this time.
     */
    mutedUntilMs?: number;
    notifyDetail?: NotifyDetail;
    /**
     * How much of our profile this contact receives.
     */
    profile?: ProfileSharing;
}

/**
 * Pins (`pinned`) or unpins a message of a one-to-one conversation.
 */
export interface Pin {
    target: MessageId;
    pinned: boolean;
}

/**
 * Place of an image or a video in an album: each item is a message of
 * its own, grouped by the message id of item 0.
 */
export interface AlbumRef {
    first: MessageId;
    index: number;
    count: number;
}

/**
 * Policy fields to change in one commit; the others stay.
 */
export interface GroupPolicyChange {
    join?: JoinRule;
    locked?: boolean;
    slowModeSeconds?: number;
    memberCap?: number;
    callsEnabled?: boolean;
    callsAdminsOnly?: boolean;
}

/**
 * Position in the feed.
 */
export type Seq = number;

/**
 * Posts older than a cursor, oldest first.
 */
export interface ChannelPage {
    posts: ChannelPostView[];
    /**
     * Pass it as `before` for the next older page; absent at the start.
     */
    before: number | undefined;
}

/**
 * Privacy profile. Besides the defaults of [`Settings`] it chooses what
 * has no switch of its own: Poste connection reuse and the send-time
 * shaping delay (0.5-3 s Standard, 2-20 s Maximum).
 */
export type PrivacyProfile = "standard" | "maximum";

/**
 * Profile of the sender in a conversation: a whole snapshot, an absent
 * field is one the sender does not share (any more).
 */
export interface ProfileContent {
    displayName: string;
    bio?: string;
    pronouns?: string;
    accent?: SeedColor;
    status?: StatusContent;
    /**
     * Badge proofs, checked by the receiver against the conversation and
     * the sender's contact key.
     */
    badges?: number[][];
}

/**
 * Rights of a role, as a bit set (the group policy carries the bits).
 */
export type Permissions = number;

/**
 * Seed of the dynamic colour scheme, `0xRRGGBB`.
 */
export type SeedColor = number;

/**
 * Settings of the account on this device. A linked device starts from
 * those of the account, then keeps its own.
 * The switches start from the profile's values ([`Settings::of_profile`])
 * and may then be changed one by one.
 */
export interface Settings {
    profile?: PrivacyProfile;
    typing?: boolean;
    /**
     * Receipts tell the contact that the user read, and show the user who
     * read theirs: on in Standard, off in Maximum. An account keeps what
     * it saved.
     */
    readReceipts?: boolean;
    /**
     * Timer of new conversations.
     */
    defaultTimer?: ExpiryTimer;
    autoDownload?: AutoDownload;
    notify?: NotifyContent;
    voiceBitrate?: VoiceBitrate;
}

/**
 * Settings of this device only, never synced.
 */
export interface DeviceSettings {
    /**
     * Off until the user allows notifications (a browser asks on a user
     * gesture only).
     */
    notificationsEnabled?: boolean;
    /**
     * Bound of the decrypted media kept on this device, in
     * [`MEDIA_CACHE_MIB`].
     */
    mediaCacheMb?: number;
    /**
     * No notification at all before this time.
     */
    doNotDisturbUntilMs?: number;
}

/**
 * Something the user must see: the server or a contact misbehaved, or
 * data was lost. Serialized names are the kinds the core has always used.
 */
export type Alarm = "transparency-log-rollback" | "transparency-log-fork" | "transparency-log-split-view" | "transparency-log-proof-refused" | "transparency-log-stale" | "token-key-duplicate" | "token-key-generation" | "token-key-rotated" | "badge-key-duplicate" | "deposit-omitted" | "invite-reused" | "invite-bad-welcome" | "invite-duplicate-contact" | "removed-from-conversation" | "conversation-foreign-member" | "feed-split-view" | "feed-proof-refused" | "feed-equivocation" | "feed-bad-signature" | "feed-epoch-gap" | "retry-overflow" | "config-invalid" | "config-rollback" | "config-key-changed" | "config-expired" | "config-split-view" | "config-not-logged" | "release-not-logged" | "release-below-minimum" | "release-split-view" | "app-release-split-view" | "backup-rollback" | "backup-log-mismatch" | "message-withheld" | "attachment-corrupt" | "channel-split-view" | "channel-withheld" | "channel-entry-rejected" | "channel-not-witnessed" | "channel-revocation-withheld" | "contact-key-mismatch" | "contact-key-conflict" | "kt-map-split-view" | "contact-key-withheld" | "contact-key-changed" | "device-cert-unknown" | "contact-key-revoked" | "peer-device-unlogged" | "unknown";

/**
 * State of a contact.
 */
export type ContactState = "awaitingPeer" | "active";

/**
 * System an app runs on, as a bug report names it.
 */
export type System = "android" | "ios" | "linux" | "windows" | "macos" | "web";

/**
 * Text formatting. Kept by its variant index in the message store:
 * never reorder.
 */
export type TextFormat = "plain" | "markdown";

/**
 * The default channel's refusals and drops since start (memory only,
 * except the verifier's own counters, kept with its state).
 */
export interface ChannelCounts {
    /**
     * Heads refused as a whole (bad signature, not witnessed, rollback,
     * split view, missing or mismatching leaves).
     */
    refusedUpdates: number;
    /**
     * Entries under a verified head that break the rules.
     */
    rejectedEntries: number;
    /**
     * Posts withdrawn by a revocation with an earlier cut-off.
     */
    withdrawn: number;
    splitViews: number;
    /**
     * `ITEM`s received on reader connections.
     */
    items: number;
    /**
     * `ITEM`s ignored: already verified, malformed, or for another log.
     */
    ignoredItems: number;
    /**
     * Cosignature checks of a head that came short (the head is kept and
     * asked again).
     */
    unwitnessed: number;
    /**
     * Heads given up on after asking for their cosignatures for
     * `WITNESS_GIVE_UP_MS`.
     */
    witnessTimeouts: number;
    /**
     * Reader connections refused before spending a token, because too
     * many recent ones ended early.
     */
    reconnectsDeferred: number;
    /**
     * Oldest posts dropped from the local list (bound reached).
     */
    postsEvicted: number;
    /**
     * Heads refused because their witnesses cosigned them too long ago.
     */
    stale: number;
}

/**
 * The default channel, which every account reads.
 */
export interface ChannelStatusView {
    /**
     * Base64url channel id (`SHA-256("qxp/channel-id/v1" ‖ root key)`).
     */
    channel: string;
    /**
     * From the genesis entry; absent until it is verified.
     */
    name: string | undefined;
    description: string | undefined;
    /**
     * A reader connection is open (live posts are pushed).
     */
    open: boolean;
    health: ChannelHealth;
    /**
     * Leaves covered by the last verified, witnessed head.
     */
    treeSize: number;
    /**
     * Signing time of that head (ms since the Unix epoch).
     */
    headTimeMs: number | undefined;
    posts: number;
}

/**
 * The description and the image of a group, as its info sheet shows
 * them.
 */
export interface GroupInfoView {
    description?: string;
    /**
     * The image's media cache entry, to open with `openMedia`; absent
     * while it is fetched, or when the group has none.
     */
    image?: MediaId;
    /**
     * The group has an image, fetched or not.
     */
    hasImage: boolean;
    /**
     * We may change them (the right to manage the policy).
     */
    mayEdit: boolean;
}

/**
 * The flags of one conversation in the chat list.
 */
export interface ChatFlags {
    pinned?: boolean;
    archived?: boolean;
    /**
     * Shown as unread although every message was seen.
     */
    markedUnread?: boolean;
    /**
     * The name the user gives a contact, shown instead of the contact's
     * own. Never sent to anyone but the user's devices.
     */
    nickname?: string;
}

/**
 * The flags of one conversation, for the chat list.
 */
export interface ConversationFlags {
    conversation: ConversationId;
    flags: ChatFlags;
}

/**
 * The layer we take of a member's stream: `layer` 0 (lowest) to 2, or
 * absent to stop it.
 */
export interface StreamLayer {
    stream: number;
    layer?: number;
}

/**
 * The member-list fingerprint of a group: words over every
 * device of every member, which members compare out of band, and the
 * epoch it was read in. Same words, same devices.
 */
export interface MemberListFingerprint {
    words: string[];
    epoch: number;
}

/**
 * The members of a group who have read one of our messages, for the
 * members only (it comes from their end-to-end encrypted receipts).
 */
export interface SeenBy {
    count: number;
    members: MemberRef[];
}

/**
 * The message a reply answers, as this device has it. Only the
 * message's id travels with the reply: the snippet is read from the
 * local copy of the original, so a reply cannot put words in the other
 * side's mouth, and an original this device never had (or no longer has,
 * or that belongs to another conversation) shows as unavailable.
 */
export type Quote = { type: "text"; id: MessageId; author: Author; snippet: string; truncated: boolean } | { type: "unsupported"; id: MessageId; author: Author } | { type: "unavailable"; id: MessageId };

/**
 * The messages of a conversation that came from another of the user's
 * devices when this one was linked.
 */
export interface ImportedHistoryView {
    /**
     * Name of the device they came from.
     */
    source: string;
    /**
     * How many of them are still kept here.
     */
    count: number;
    /**
     * Send time of the newest of them still kept: the boundary between
     * imported and received messages.
     */
    untilMs: number;
}

/**
 * The part of a download already in the cache: pieces `0..readable`
 * (each `pieceLen` bytes of plaintext, the last one shorter) open with
 * `openMediaPiece` in any order, so a player can start, and seek, within
 * them while the rest arrives. Show it only as `render` says.
 */
export interface MediaStream {
    media: MediaId;
    readable: number;
    pieces: number;
    pieceLen: number;
    render: RenderDecision;
}

/**
 * The picker's preferences, checked.
 */
export interface EmojiPrefs {
    /**
     * Most recent first, at most [`MAX_RECENT_EMOJI`], no duplicate.
     */
    recent: Emoji[];
    /**
     * 0 (default) to [`MAX_SKIN_TONE`].
     */
    tone: number;
}

/**
 * The policy of a group's current epoch, which every member agrees on.
 */
export interface GroupPolicyView {
    kind: GroupKind;
    join: JoinRule;
    /**
     * Chat locked: only members with a role post.
     */
    locked: boolean;
    slowModeSeconds: number;
    /**
     * People, not devices.
     */
    memberCap: number;
    timer: ExpiryTimer;
    /**
     * Members banned.
     */
    bans: number;
    /**
     * Group calls on: off, no member's client rings the group or joins
     * its voice room.
     */
    callsEnabled: boolean;
    /**
     * Only the owner and the admins start a call or open the voice room;
     * a ring from anyone else is hidden by every member.
     */
    callsAdminsOnly: boolean;
}

/**
 * The reactions of one emoji on a message.
 */
export interface ReactionCount {
    emoji: Emoji;
    count: number;
    /**
     * One of them is ours: tapping the chip removes it.
     */
    mine: boolean;
}

/**
 * The second message of every profile: what does not fit beside the
 * first one in an envelope. Sent to every contact after each profile,
 * empty when there is nothing (or nothing for this contact), so the
 * number and size of the envelopes are the same for every profile.
 */
export interface ProfileExtraContent {
    /**
     * In the order of the page. A voice block says only where `voice`
     * stands; without a recording it is not sent.
     */
    blocks?: ProfileBlock[];
    /**
     * How the blocks are arranged ([`crate::model::PROFILE_LAYOUTS`]), as
     * sent: any number.
     */
    layout?: number;
    /**
     * The shape of the avatar ([`crate::model::PICTURE_SHAPES`]), as sent:
     * any number.
     */
    pictureShape?: number;
}

/**
 * The sender set the conversation's disappearing-message timer. The
 * change takes its place in feed order: it applies to the messages the
 * feed orders after it, until the next change from either side.
 */
export interface ExpiryChange {
    timer: ExpiryTimer;
}

/**
 * The two parts of an attachment: the file, and the small preview image
 * a sender may add for an image or a video.
 */
export type MediaPart = "full" | "thumbnail";

/**
 * The user's choice for the self view of calls on this device.
 */
export interface CallSelfView {
    hidden?: boolean;
    corner?: SelfViewCorner;
}

/**
 * The user's own profile, as edited. Badges are not part of it: they
 * come from the Guichet (`badgeList`), and contacts could not check a
 * badge the profile merely claimed.
 */
export interface Profile {
    /**
     * 1 to 64 characters.
     */
    displayName: string;
    bio?: string;
    pronouns?: string;
    accent?: SeedColor;
    status?: Status;
    /**
     * In the order of the page, at most 32.
     */
    blocks?: ProfileBlock[];
    /**
     * How the blocks are arranged: 0 the pile. Absent: the pile when read,
     * no change when set. A number this version does not know, from a
     * later one, stands for the pile on the screen and is kept.
     */
    layout?: number;
    /**
     * The shape of the avatar, 0 the cookie with 9 sides (see
     * [`PICTURE_SHAPES`]); absent and unknown like `layout`.
     */
    pictureShape?: number;
}

/**
 * The verified feed as the client follows it.
 */
export interface FeedHeadView {
    initialized: boolean;
    epoch: Epoch;
    firstSeq: Seq;
    treeSize: number;
}

/**
 * The viewer state of an attachment message.
 */
export interface AttachmentState {
    full: MediaState;
    thumbnail?: MediaState;
}

/**
 * What [`Client::forward_message`] needs for a message, see
 * [`Client::forward_info`].
 */
export interface ForwardInfo {
    /**
     * The message is a file: its bytes are required.
     */
    file: boolean;
    /**
     * The file has a preview, whose bytes may be given too.
     */
    thumbnail: boolean;
}

/**
 * What `recoveryConfirm` did.
 */
export type RecoveryConfirmed = "set" | "waiting";

/**
 * What a check of the peer's device certificates found.
 */
export type PeerDevices = "logged" | "waiting" | "unlogged";

/**
 * What a contact shared, as shown. Every field comes from the last
 * profile message in feed order; an absent field was not shared.
 */
export interface ContactProfile {
    displayName: string;
    bio?: string;
    pronouns?: string;
    accent?: SeedColor;
    /**
     * Absent once expired.
     */
    status?: Status;
    /**
     * The avatar's media cache entry, to open with `openMedia`; absent
     * when none was shared or it is not fetched yet.
     */
    avatar?: MediaId;
    /**
     * The banner's media cache entry, like `avatar`.
     */
    banner?: MediaId;
    /**
     * In the order the contact chose, without the unknown ones.
     */
    blocks?: ProfileBlock[];
    /**
     * The arrangement the contact chose; absent for the pile, and for one
     * this version does not know.
     */
    layout?: number;
    /**
     * The shape of the avatar; absent for the default, and for one this
     * version does not know.
     */
    pictureShape?: number;
}

/**
 * What a file message carries besides the file (a voice memo's length
 * and waveform are in its manifest). Also kept by the message store
 * (postcard): no field is ever skipped.
 */
export interface MediaMeta {
    altText?: string;
    album?: AlbumRef;
}

/**
 * What a host control changed in a group call.
 */
export type CallHostEvent = { kind: "waitingChanged" } | { kind: "admitted" } | { kind: "denied" } | { kind: "removed" } | { kind: "muteRequested"; by: MemberRef } | { kind: "moved" } | { kind: "keyStalled" };

/**
 * What a member's stream carries.
 */
export type StreamKind = "audio" | "video" | "screen";

/**
 * What a notification shows, already cut down to what the user allowed:
 * the page renders it as given ("New message" in the user's language
 * for `newMessage`) and never reads the message itself for it.
 */
export type NotificationContent = { type: "newMessage" } | { type: "sender"; name: string } | { type: "senderAndText"; name: string; text: string };

/**
 * What a scanned QR code is (`qrDecode`), so the page can route it.
 */
export type QrContent = { kind: "invite"; link: string } | { kind: "safetyNumber"; version: number };

/**
 * What an invite link shows before joining, read from its card (one of
 * the card's reads; no use of the link is spent).
 */
export interface GroupLinkPreview {
    title: string;
    kind: GroupKind;
    /**
     * An admin decides each request.
     */
    approval: boolean;
    /**
     * Joins the link allows, 0 for unlimited.
     */
    uses: number;
    /**
     * Last UTC day the link works.
     */
    expiresDay: Day;
}

/**
 * What became of recovery words, to tell the user.
 */
export type RecoveryChange = "asked" | "notApplied" | "waiting" | "applied" | "appliedEarlier" | "elsewhere";

/**
 * What happened to a member of a call.
 */
export type PeerChange = "joined" | "left" | "verified" | "refused";

/**
 * What is reported. A contest is the message of a suspended person: it
 * comes through the Guichet, never as a report.
 */
export type ReportKind = "message" | "person" | "room" | "bug" | "contest";

/**
 * What of one of our messages the contact does not have, or may not: it
 * waited for the user to confirm the contact's new key for so long that
 * the contact no longer takes it.
 */
export type NotSent = "message" | "edit" | "delete" | "maybeMessage" | "unknown";

/**
 * What opening the account did to messages an earlier version, a crash or
 * the disk had damaged. All zero when nothing was wrong.
 */
export interface StoreRepairs {
    /**
     * Messages kept once a leftover was taken off them, and second copies
     * of a message dropped.
     */
    repaired: number;
    /**
     * Messages that could not be kept: unreadable, another message under an
     * id already taken, or beyond what a conversation holds.
     */
    lostMessages: number;
    /**
     * Pages of up to 200 messages that could not be read; they stay in
     * the vault as they are.
     */
    unreadablePages: number;
}

/**
 * What the composer sends with the file bytes (and, for an image or a
 * video, the bytes of a preview of at most 15 344 bytes).
 */
export interface OutgoingAttachment {
    kind: FileKind;
    /**
     * Lowercase `type/subtype`; advisory for the recipient.
     */
    mime: string;
    /**
     * Kind `file` only: the name without directories, at most 128 bytes.
     */
    name?: string;
    /**
     * Kind `voice` only (required there): 1 to 64 amplitudes, 0-255,
     * computed by the composer from the recording.
     */
    waveform?: number[];
}

/**
 * What the file is, as the sender's UI saw it. Picks how the recipient
 * offers it, never how it is parsed: the type is re-detected from the
 * bytes. The numbers are the manifest encoding.
 */
export type FileKind = "file" | "image" | "video" | "audio" | "voice" | "avatar";

/**
 * What the media relay (Pons) said about our media session.
 */
export type RelayMessage = { kind: "turn"; expires: number; username: string; password: string; urls: string[] } | { kind: "answer"; sdp: string } | { kind: "native"; token: NativeMediaToken } | { kind: "streams"; changes: StreamChange[] } | { kind: "screen"; admitted: boolean };

/**
 * What the notifications of one conversation may show besides "New
 * message": a lock screen, a watch or a screen share shows it too. The
 * Maximum profile ignores it.
 */
export type NotifyDetail = "hidden" | "sender" | "senderAndText";

/**
 * What the platform reports with `setNetwork`.
 */
export interface NetworkInfo {
    kind: NetworkKind;
    /**
     * `navigator.connection.saveData`, or the system data saver.
     */
    saveData?: boolean;
}

/**
 * What the sender has received (`delivered`) and read (`read`) in the
 * conversation, each named by the newest message it covers in feed
 * order: every message ordered before it is covered too. Never one of
 * the sender's own messages; at least one is set.
 */
export interface Receipt {
    delivered?: MessageId;
    read?: MessageId;
}

/**
 * What the user compares with a contact, and the key it is of: pass
 * `key` back with the user's answer (`setVerified`).
 */
export interface SafetyView {
    key: ContactKeyId;
    /**
     * 60 digits.
     */
    digits: string;
    /**
     * The same number as 8 words (4 per side, the same on both devices).
     */
    words: string[];
    /**
     * The same as a QR code to render.
     */
    qr: string;
}

/**
 * What the user says about being reachable. Set by hand only.
 */
export type StatusKind = "online" | "idle" | "doNotDisturb" | "invisible" | "busy" | "away";

/**
 * What the user sees under a bubble: for ours, sending (not yet
 * accepted by the Poste), sent, delivered (every other device of the
 * conversation, or member of the group, has it) or read (likewise, shown
 * only while our own read receipts are on); for others', received.
 */
export type MessageState = "sending" | "sent" | "delivered" | "read" | "received";

/**
 * When received media are fetched without a tap. A browser that cannot
 * tell Wi-Fi from mobile data counts as Wi-Fi unless `saveData` is set.
 */
export type AutoDownload = "wifiOnly" | "always" | "never";

/**
 * Where it happened.
 */
export type ReportPlace = "none" | "private" | "group" | "ker" | "publicChannel";

/**
 * Where one part of an attachment stands, for its viewer.
 */
export type MediaState = { state: "uploading"; done: number; total: number; media?: MediaId } | { state: "remote" } | { state: "scheduled" } | { state: "downloading"; done: number; total: number; stream?: MediaStream } | { state: "checking"; media: MediaId; pieces: number } | { state: "ready"; media: MediaId; pieces: number; render: RenderDecision } | { state: "expired" } | { state: "failed"; failure: MediaFailure };

/**
 * Where one recipient is with one of our messages. It comes from their
 * end-to-end encrypted receipts: `read` is always false while our own
 * read receipts are off. The times are this device's clock when the
 * receipt arrived (receipts wait before they leave, so the recipient had
 * the message somewhat earlier); absent when the receipt came before
 * this version kept times, or too long ago.
 */
export interface RecipientInfo {
    /**
     * The group member; absent for the contact of a one-to-one
     * conversation.
     */
    member?: MemberRef;
    delivered: boolean;
    deliveredAtMs?: number;
    read: boolean;
    readAtMs?: number;
}

/**
 * Whether a restored backup is known to be the newest.
 */
export type BackupFreshness = "verified" | "logged" | "unverifiable";

/**
 * Whether messages raise notifications. They say "New message" and
 * nothing else, unless a conversation opts in to more
 * ([`NotifyDetail`]) outside the Maximum profile.
 */
export type NotifyContent = "newMessageOnly" | "off";

/**
 * Whether what the channel shows can be trusted.
 */
export type ChannelHealth = "ok" | "splitView" | "withheld" | "awaitingWitnesses" | "notWitnessed" | "stale";

/**
 * Who may join a group: by invitation only, on a request an admin
 * accepts, or anyone with a link.
 */
export type JoinRule = "inviteOnly" | "approval" | "open";

/**
 * Who may take part in a group call, as this device saw its controls.
 */
export interface CallHostView {
    waitingRoom: boolean;
    /**
     * This member's role holds the mute right: it may admit, deny, mute
     * all and remove.
     */
    host: boolean;
    /**
     * This device may join now (`connectCall`).
     */
    canJoin: boolean;
    /**
     * This device must ask first (`sendJoinRequest`), then wait for
     * `Admitted`.
     */
    mustAsk: boolean;
    /**
     * This member asked and waits for a host.
     */
    waitingSelf: boolean;
    /**
     * Members waiting, oldest request first.
     */
    waiting: MemberRef[];
    /**
     * Members a host removed.
     */
    removed: MemberRef[];
}

/**
 * Who removed a post.
 */
export type ChannelRemoval = "moderator" | "owner";

/**
 * Who wrote a message. For a peer: the sender leaf MLS authenticated and
 * the hash of the contact key of that leaf's credential, kept with the
 * message so that later content (edits, reactions) can be checked against
 * the author of its target.
 */
export type Author = "me" | { peer: { leaf: number; contactKey: ContactKeyId } };

/**
 * Why a part of an attachment cannot be shown.
 */
export type MediaFailure = "corrupt" | "missing" | "refused" | "cancelled" | "serverRefused" | "groupRefused" | "interrupted" | "notSent";

/**
 * Why a report has not left yet.
 */
export type Delay = "offline" | "busy" | "full" | "nobody" | "noToken" | "other";

/**
 * Why a signed configuration was refused (each one is shown to the user).
 */
export type ConfigFault = "invalid" | "rollback" | "keyChanged" | "expired" | "splitView" | "notLogged";

/**
 * Why the Studio refused a member (`CALL_REFUSED`).
 */
export type CallRefusal = "capacityFull" | "tokenInvalid" | "sessionFull" | "expired" | "closed";

/**
 * Why; `None` for a bug and a contest only.
 */
export type ReportReason = "none" | "spam" | "harassment" | "illegal" | "other" | "impersonation";

export interface BadgeLook {
    /**
     * The colour of badges not listed.
     */
    colour: number;
    /**
     * In the order to draw them.
     */
    badges: BadgeStyle[];
}

export interface BoardText {
    id: number;
    color: number;
    /**
     * 8 to 96.
     */
    size: number;
    at: BoardPoint;
    /**
     * 1 to 256 bytes.
     */
    text: string;
}

export interface PollClose {
    poll: MessageId;
}

export interface PollCreate {
    question: string;
    options: string[];
    multi: boolean;
    closesAtDay?: Day;
}

export interface PollOptionView {
    text: string;
    voters: MemberRef[];
}

export interface RenderDecision {
    detected: DetectedType;
    policy: RenderPolicy;
    /**
     * Type of the `Blob` handed to the element or the download:
     * the detected type for inline policies, `application/octet-stream`
     * otherwise.
     */
    blobType: string;
}

export interface SearchQuery {
    /**
     * At most 256 UTF-8 bytes; every word of 2 characters or more must
     * start a word of the message (case, accents and look-alike letters
     * ignored).
     */
    text: string;
    /**
     * Search this conversation only.
     */
    conversation?: ConversationId;
    /**
     * 1 to 200 messages.
     */
    limit: number;
    /**
     * Matches to skip, newest first: the next page starts at the number
     * of messages already shown. At most 10 000.
     */
    offset?: number;
}

export interface SearchResults {
    /**
     * Conversations whose contact name matches (none when the query
     * names a conversation).
     */
    conversations: ConversationId[];
    /**
     * Matching messages, newest first.
     */
    messages: MessageView[];
}

export interface SharedMediaItem {
    message: MessageView;
    /**
     * The links of the text, in order, each once (kind `links` only).
     * Text to show: nothing ever fetches them.
     */
    links: string[];
}

export interface SharedMediaPage {
    /**
     * Newest first.
     */
    items: SharedMediaItem[];
    /**
     * Pass as `before` for the older page; absent on the last one.
     */
    next?: MessageId;
}

export interface SharedMediaQuery {
    conversation: ConversationId;
    kind: SharedMediaKind;
    /**
     * `next` of the page before; absent for the newest.
     */
    before?: MessageId;
    /**
     * 1 to 100 messages.
     */
    limit: number;
}

export interface Status {
    kind: StatusKind;
    /**
     * At most 64 UTF-8 bytes.
     */
    text?: string;
    /**
     * When the status clears by itself. On a contact's status: the
     * checkpoint time of the profile message plus the lifetime the
     * contact gave, never the contact's clock.
     */
    expiresAtMs?: number;
}

export interface Stroke {
    /**
     * The sender's id for it, unique among its items on the board.
     */
    id: number;
    tool: BoardTool;
    /**
     * `0xRRGGBB`.
     */
    color: number;
    /**
     * 1 to 24.
     */
    width: number;
    /**
     * 1 to 240.
     */
    points: BoardPoint[];
}

export type BoardOp = ({ op: "stroke" } & Stroke) | { op: "extend"; id: number; points: BoardPoint[] } | ({ op: "delete" } & BoardItemRef) | { op: "clear" } | { op: "lock"; locked: boolean } | ({ op: "text" } & BoardText) | { op: "snapshot" } | { op: "snapshotRequest" };

export type BoardTool = "pen" | "marker" | "line" | "arrow" | "rect" | "ellipse";

export type CallDirection = "outgoing" | "incoming";

export type CallState = { state: "ringing" } | { state: "calling" } | { state: "connecting" } | { state: "active" } | { state: "ended"; end: CallEnd };

export type GroupKind = "classic" | "community" | "kerRoom";

export type RsvpAnswer = "yes" | "maybe" | "no";


/**
 * Frame encryption of one call membership (SFrame, RFC 9605, under keys
 * from the conversation's MLS exporter). Stays usable while the client is
 * busy; it no longer learns new members once the membership closes.
 */
export class CallFrames {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    counts(): FrameCounts;
    /**
     * Decrypts a frame that came on a stream of member `peer` (from the
     * relay's stream lines); a frame of any other member, or one its
     * sender's statements do not cover, throws.
     */
    decryptFrom(frame: Uint8Array, peer: number): Uint8Array;
    /**
     * Pads `payload` to a multiple of `slot` bytes and encrypts it; the
     * frame goes in the statement list of `track`.
     */
    encrypt(payload: Uint8Array, slot: number, track: number): Uint8Array;
    /**
     * A message of the relay's data channel (a member's statement or
     * broadcast manifest);
     * throws (and counts) when it does not verify.
     */
    onStatement(message: Uint8Array): void;
    /**
     * Our statements to send on the relay's data channel, one message each.
     */
    takeStatements(): Uint8Array[];
}

/**
 * The client as seen from JavaScript.
 */
export class QxpClient {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Answers a ringing call. Then `connectCall`.
     */
    acceptCall(call: CallId): Promise<void>;
    /**
     * Accepts a short invite code typed by the user; resolves with the new
     * contact id. A malformed code rejects with `invalid` (no network
     * use); an unknown, used or expired one with `notFound`. Takes about a
     * second (Argon2id over up to four time windows).
     */
    acceptInviteCode(code: string): Promise<string>;
    acceptInvite(link: string): Promise<string>;
    /**
     * The user saw the split view alarm: the channel is read again from
     * its first leaf on the next `openChannel`.
     */
    acknowledgeChannelSplitView(channel: string | undefined): void;
    acknowledgeFeedSplitView(): void;
    /**
     * Adds the devices of the KeyPackages in one commit; their invitations
     * are ready once the feed has ordered it (`groupChanged` event).
     */
    addGroupMembers(id: ConversationId, key_packages: Uint8Array[]): Promise<void>;
    admitToCall(call: CallId, member: MemberRef): Promise<void>;
    /**
     * Takes the session another household device sent.
     */
    adoptHouseholdSession(message: Uint8Array): Promise<void>;
    /**
     * Resets every switch to the profile's values and returns them.
     */
    applyPrivacyProfile(profile: PrivacyProfile): Settings;
    attachmentState(id: MessageId): AttachmentState;
    /**
     * Our avatar as sent (WebP without metadata), if any.
     */
    avatar(): Uint8Array | undefined;
    /**
     * Whether account backups are on (the recovery words were confirmed
     * or typed on this device). They are then written automatically
     * (`maintenance`) after a change, within 6 hours, and monthly.
     */
    backupEnabled(): boolean;
    /**
     * True when the words changed and the backup of this device waits for
     * the present ones (`restoreBackup`).
     */
    backupNeedsWords(): boolean;
    /**
     * Writes a backup version now; resolves with its number.
     */
    backupNow(): Promise<number>;
    /**
     * Badges of the account (sorted ids, from the last login).
     */
    badgeList(): string[];
    /**
     * Order, places and colours of our badges (`BadgeLook`).
     */
    badgeLook(): BadgeLook;
    /**
     * Bans members (or requesters): removed, and never added again.
     */
    banGroupMembers(id: ConversationId, members: MemberRef[]): Promise<void>;
    /**
     * Our banner as sent (WebP without metadata), if any.
     */
    banner(): Uint8Array | undefined;
    /**
     * Blocks a contact on this device: its messages are dropped unseen,
     * nothing is sent to it, its invitations are refused. Idempotent.
     */
    block(id: ConversationId): void;
    /**
     * The frame keys of the call we are connected to.
     */
    callFrames(): CallFrames;
    /**
     * The waiting list, the removed members and what this device may do;
     * `undefined` for an unknown or one-to-one call.
     */
    callHostView(call: CallId): CallHostView | undefined;
    /**
     * Calls of this device that have not ended.
     */
    callList(): CallView[];
    /**
     * The call history, newest first (at most `maxCallLog` entries),
     * without entries whose disappearing time has come. Read it again
     * on `callState` (ended) and `callMissed`.
     */
    callLog(): CallLogEntry[];
    /**
     * Whether our own picture is hidden in calls, and its corner.
     */
    callSelfView(): CallSelfView;
    /**
     * Whether this user may pin and unpin in the conversation (hide the
     * action otherwise); `false` for an unknown conversation.
     */
    canPinMessages(id: ConversationId): boolean;
    cancelAttachment(id: MessageId): void;
    /**
     * Stops our call before it is answered.
     */
    cancelCall(call: CallId): Promise<void>;
    /**
     * Changes the password (fresh login with `current` first). Other
     * devices' sessions are revoked; this one gets a new session.
     */
    changePassword(current: string, next: string): Promise<void>;
    /**
     * Certifies a moderator key (owner only).
     */
    channelAddModerator(channel: string, key: string, name: string): Promise<void>;
    channelLink(channel: string): string;
    /**
     * Our moderator key for a channel, to hand to its owner.
     */
    channelModeratorKey(channel: string): string;
    channelModerators(channel: string): ChannelModeratorView[];
    /**
     * Posts under our moderator key; resolves to the post's index.
     */
    channelPost(channel: string, text: string, reply_to: number | undefined): Promise<number>;
    /**
     * Up to `limit` (at most 200) verified posts older than `before`
     * (the newest when absent), oldest first; `before` of the result
     * gives the next older page.
     */
    channelPosts(before: number | undefined, limit: number, channel: string | undefined): ChannelPage;
    channelRetract(channel: string, index: number): Promise<void>;
    /**
     * Revokes a moderator by its base64url id (owner only).
     */
    channelRevokeModerator(channel: string, moderator: string): Promise<void>;
    /**
     * `"owner"`, `"moderator"` or `null`: the keys this account holds.
     */
    channelRole(channel: string): "owner" | "moderator" | null;
    channelStatus(channel: string | undefined): ChannelStatusView;
    /**
     * The flags of every conversation as one snapshot for the user's
     * other devices, to be sealed by the household group (at most 4 096
     * entries). Nothing carries it yet: the web has no household group.
     */
    chatFlagsSync(): Uint8Array;
    /**
     * Every conversation whose flags differ from the defaults.
     */
    chatFlags(): ConversationFlags[];
    /**
     * The user compared the safety number of `key` and it did not match:
     * a verified contact loses its mark and is held like one whose key
     * changed. Throws `conflict` when the key changed since.
     */
    checkFailed(id: ConversationId, key: ContactKeyId): void;
    /**
     * Checks a `checking` part (an image or a voice memo, every chunk
     * in): `blobs` are its vault blobs `0..pieces`, concatenated in order.
     * The part then becomes `ready` or `failed`; send `exportMediaBlobs`
     * to the vault afterwards. Rejects `notFound` when nothing waits for
     * a check, `invalid` or `authFailed` for blobs that are not its pieces.
     */
    checkMedia(id: MediaId, blobs: Uint8Array): void;
    /**
     * Checks the served web release (`version` and hex SHA-256 of its
     * manifest, from `/.well-known/qxchat-web.json`) against the public
     * log and the minimum version of the configuration.
     */
    checkRelease(version: string, manifest_sha256: string): Promise<ReleaseStatus>;
    /**
     * Deletes the whole call history.
     */
    clearCallLog(): void;
    /**
     * Erases the messages of a conversation on this device; the
     * conversation stays and the other side keeps its copy.
     */
    clearHistory(id: ConversationId): void;
    /**
     * Empties the recently used list; the tone stays.
     */
    clearRecentEmoji(): EmojiPrefs;
    closeChannel(): Promise<void>;
    closeFeed(): Promise<void>;
    /**
     * Closes one of our polls.
     */
    closePoll(id: ConversationId, poll: MessageId): Promise<void>;
    /**
     * A plane announced another configuration: fetch it again and create
     * the client with it (it must pass the same checks).
     */
    configOutdated(): boolean;
    /**
     * Sequence number of the signed configuration in use.
     */
    configSeq(): number | undefined;
    /**
     * Accepts to write to a contact under `key`, the one the `keyUnconfirmed` error named,
     * without comparing the safety number: for this contact and this key
     * only (`conflict` when the key changed again meanwhile).
     */
    confirmKey(id: ConversationId, key: ContactKeyId): void;
    /**
     * Joins the Studio for a call we placed or accepted (one call at a
     * time; joining another leaves the first).
     */
    connectCall(call: CallId): Promise<void>;
    /**
     * Opens the feed: a live connection for the current slot, paid by
     * one subscription token. `syncFeed` opens the next slot's connection
     * itself when its rotation time comes.
     */
    connectFeed(): Promise<void>;
    /**
     * The contact's proven badges, as they are to be drawn.
     */
    contactBadgeStyles(id: ConversationId): BadgeStyle[];
    /**
     * Badges the contact shows in this conversation, each verified against
     * the conversation, the contact's key and the logged badge key
     * (sorted names; expired and copied proofs are left out).
     */
    contactBadges(id: ConversationId): string[];
    /**
     * Contacts (direct conversations).
     */
    contactList(): ContactView[];
    /**
     * What the contact of a conversation shared; an expired status is
     * absent. Throws `notFound` for an unknown conversation.
     */
    contactProfile(id: ConversationId): ContactProfile;
    /**
     * Rejects `notFound` for an unknown conversation.
     */
    conversationSettings(id: ConversationId): ConversationSettings;
    /**
     * Creates a channel (a `channel-create` token: two a day) and follows
     * it; resolves to its id. `listed`: the server lists it publicly.
     */
    createChannel(name: string, description: string, listed: boolean): Promise<string>;
    /**
     * Creates an invite link: `uses` 0 for unlimited, `approval` to decide
     * each request, valid `days` (1 to 7).
     */
    createGroupInvite(id: ConversationId, uses: number, approval: boolean, days: number): Promise<string>;
    /**
     * Creates a group with this device as its only member and owner.
     */
    createGroup(name: string, kind: GroupKind): ConversationId;
    /**
     * Creates a short invite code, valid 10 minutes and once. The
     * Poste stores only an Argon2id-derived id and the encrypted link
     * secret. Rejects like `createInvite`.
     */
    createInviteCode(): Promise<InviteCode>;
    createInvite(): Promise<string>;
    /**
     * Posts a poll; its message (`content.type == "pollCreate"`) appears in
     * the conversation, its tally comes from `pollView`.
     */
    createPoll(id: ConversationId, poll: PollCreate): Promise<MessageId>;
    /**
     * Accepts or denies a request (`JoinRequestView.request`).
     */
    decideJoinRequest(id: ConversationId, request: string, accept: boolean): Promise<void>;
    declineCall(call: CallId): Promise<void>;
    /**
     * Deletes the account (fresh login with `password` first) and forgets
     * it locally; the page then wipes its vault.
     */
    deleteAccount(password: string): Promise<void>;
    /**
     * Deletes the backup (also done by `deleteAccount`).
     */
    deleteBackup(): Promise<void>;
    /**
     * Deletes one entry. Throws `notFound` when it is not there.
     */
    deleteCallLogEntry(id: CallId): void;
    /**
     * Delete for me: removes messages from this device only (the copy,
     * its search entry, its cached file, its notification not yet
     * shown). Nothing is sent and it cannot be undone. Returns how many
     * were removed; ids the conversation does not have are skipped.
     * Throws `invalid` for no id, `notFound` for an unknown
     * conversation, `notEditable` when one of ours has not left yet.
     */
    deleteLocal(id: ConversationId, messages: MessageId[]): number;
    denyFromCall(call: CallId, member: MemberRef): Promise<void>;
    deviceSettings(): DeviceSettings;
    /**
     * Diagnostic counters (no secret, no content).
     */
    diagnostics(): Diagnostics;
    /**
     * The versions of a message, oldest first: the original text, then
     * each edit. Rejects `notFound` for a message this conversation does
     * not have.
     */
    editHistory(id: ConversationId, message: MessageId): MessageVersion[];
    /**
     * Recently used emoji (most recent first, at most 24) and the skin
     * tone (0 default, 1 to 5).
     */
    emojiPrefs(): EmojiPrefs;
    /**
     * The conversation's disappearing-message timer as its menu shows
     * it (our last change, even before the feed orders it). Rejects
     * `notFound` for an unknown conversation.
     */
    expiryTimer(id: ConversationId): ExpiryTimer;
    /**
     * The root key sealed under `passphrase` (owner only).
     */
    exportChannelRootKey(channel: string, passphrase: string): Uint8Array;
    exportMediaBlobs(): MediaBlob[];
    /**
     * Pages of the message store changed since the last call: write each
     * `bytes` under (`conversation`, `index`) in the vault, delete the
     * entry when `bytes` is absent. Call it with `exportState()`.
     */
    exportMessagePages(): MessagePageBlob[];
    /**
     * State to persist (encrypt it before storing).
     */
    exportState(): Uint8Array;
    feedConnected(): boolean;
    /**
     * The verified feed as followed.
     */
    feedHeadView(): FeedHeadView;
    /**
     * Feed silence (ms) after which the worker reconnects: 16 min, since
     * the browser never shows the Poste's pings. Count the silence
     * across `syncFeed` calls: a frame arrived when
     * `diagnostics().feedCounts.frames` grew.
     */
    feedIdleTimeoutMs(): number;
    /**
     * A split view of the feed was seen and not acknowledged: the feed is
     * not followed until `acknowledgeFeedSplitView`.
     */
    feedSplitView(): boolean;
    /**
     * A tap on "Download" (or "Retry").
     */
    fetchAttachment(id: MessageId, part: MediaPart): void;
    /**
     * Fetches a contact's voice hello when the user plays it; resolves to
     * its `MediaId`, opened with `openMediaPiece`. Rejects `notFound` for
     * an unknown conversation or a contact without one, `invalid` when
     * the object is not the recording announced.
     */
    fetchVoiceHello(id: ConversationId): Promise<MediaId>;
    /**
     * Fingerprint of the identity key, for the devices of the household
     * only: contacts compare per-conversation safety numbers and
     * never see this key.
     */
    fingerprint(): string;
    /**
     * The oldest message not seen yet (see `markRead`): the "new
     * messages" divider goes above it. Undefined when nothing is unread.
     */
    firstUnread(id: ConversationId): MessageId | undefined;
    flushPending(): Promise<void>;
    /**
     * Follows the channel a link (`https://<server>/ch/#channel=<id>`) or
     * a bare id names; resolves to its id. `invalid` for a bad link or a
     * root key that does not match, `tooLarge` at 64 channels.
     */
    followChannel(link: string): Promise<string>;
    /**
     * The user-created channels followed, in the order they were followed.
     */
    followedChannels(): ChannelStatusView[];
    /**
     * Forgets a device removed from the household.
     */
    forgetHouseholdDevice(signature_key: Uint8Array): void;
    /**
     * Whether a message can be forwarded and what `forwardMessage` needs
     * for it: `{ file, thumbnail }`. `file`: its bytes are required and
     * it goes to one-to-one conversations only; `thumbnail`: it has a
     * preview, whose bytes may be given too. Rejects `notFound` (no such
     * message, its time is over, a conversation we are no longer in) or
     * `invalid` (not a text or a file: deleted, a poll, a timer line,
     * unsupported content; or a view-once file): hide "Forward".
     */
    forwardInfo(id: MessageId): ForwardInfo;
    /**
     * Forwards one message to 1 to 8 distinct conversations; resolves
     * with one `{ source, conversation, message }` per conversation, in
     * the order given. For a file pass `bytes` (its whole plaintext) and,
     * to keep its preview, `thumbnail`; for a text pass neither. To
     * forward several messages, call it once per message, oldest first.
     *
     * Everything is checked before anything is sent. Rejects `invalid`
     * (no target, a target twice, a message that cannot be forwarded, a
     * file without bytes, bytes with a text, a preview for a file that
     * has none), `tooLarge` (more than 8 targets, or more file copies
     * than the 16 uploads that may run at once), `notFound` (the message,
     * or a target that is not one of our conversations or a group we
     * left), `unauthorized` (bytes that are not the file's), `blocked`,
     * `conflict` (a locked group where we hold no role), `unsupported`
     * (a file for a group).
     */
    forwardMessage(id: MessageId, targets: ConversationId[], bytes?: Uint8Array | null, thumbnail?: Uint8Array | null): Promise<ForwardedMessage[]>;
    /**
     * Creates a client from the signed configuration (`signedConfig` of
     * `runtime-config.json`, base64-decoded) and the decrypted state.
     * Throws a `QxpError` when the configuration is refused (rollback,
     * expired, other log key, other configuration under the same number).
     */
    static fromSignedConfig(signed: Uint8Array, state?: Uint8Array | null): QxpClient;
    /**
     * The admin log, oldest first.
     */
    groupAdminLog(id: ConversationId): AdminLogEntry[];
    /**
     * Members banned from a group.
     */
    groupBans(id: ConversationId): MemberRef[];
    /**
     * The group id a joiner needs for `groupKeyPackage`.
     */
    groupId(id: ConversationId): Uint8Array;
    /**
     * The description and the image of a group (`image`: a media cache
     * entry for `openMedia`, absent while it is fetched; `groupChanged`
     * once it is), and whether we may change them. Throws `notFound`.
     */
    groupInfo(id: ConversationId): GroupInfoView;
    /**
     * Takes the invitations of the last ordered add, in the order of its
     * KeyPackages: hand each to its joiner.
     */
    groupInvitations(id: ConversationId): Uint8Array[];
    /**
     * Our open invite links (not revoked, expired or used up).
     */
    groupInviteLinks(id: ConversationId): InviteLinkView[];
    /**
     * Requests waiting for our decision.
     */
    groupJoinRequests(id: ConversationId): JoinRequestView[];
    /**
     * A KeyPackage to be added to the group `groupId` (a fresh contact
     * key and device leaf for that group only), carrying the name the
     * user chose for that group.
     */
    groupKeyPackage(group_id: Uint8Array, display_name: string): Uint8Array;
    /**
     * Groups of this client.
     */
    groupList(): GroupView[];
    /**
     * Names of the members and of former members the admin log names,
     * as `[member, name]` pairs.
     */
    groupLogNames(id: ConversationId): [MemberRef, string][];
    /**
     * Badges the members show in the group, verified now: `[member,
     * names]` pairs, members without any left out.
     */
    groupMemberBadges(id: ConversationId): [MemberRef, string[]][];
    /**
     * Words of the group's member list in the current epoch, for
     * members to compare out of band.
     */
    groupMemberListFingerprint(id: ConversationId): MemberListFingerprint;
    /**
     * The safety number shared with a group member (60 digits).
     */
    groupMemberSafetyNumber(id: ConversationId, who: MemberRef): string;
    /**
     * The same safety number as 8 words.
     */
    groupMemberSafetyWords(id: ConversationId, who: MemberRef): string[];
    /**
     * Members of a group with their roles.
     */
    groupMembers(id: ConversationId): GroupMemberView[];
    /**
     * The policy of the group's current epoch.
     */
    groupPolicy(id: ConversationId): GroupPolicyView;
    /**
     * Leaves the call: the Studio first, then the hang-up message.
     */
    hangUp(call: CallId): Promise<void>;
    /**
     * Stops showing a badge to this contact (a new profile without it).
     */
    hideBadge(id: ConversationId, badge: string): Promise<void>;
    /**
     * Stops showing a badge to the group.
     */
    hideGroupBadge(id: ConversationId, name: string): Promise<void>;
    /**
     * Adds a certified household device to a conversation; returns the
     * Welcome it joins with once the commit is ordered.
     */
    householdAddDevice(id: ConversationId, key_package: Uint8Array): Promise<Uint8Array>;
    /**
     * Certifies the keys a household device asked for; `requester` is its
     * household signature key. Returns the certificates payload.
     */
    householdCertify(requester: Uint8Array, request: Uint8Array): Promise<Uint8Array>;
    /**
     * The user's devices for the "my devices" page.
     */
    householdDevices(): HouseholdDeviceView[];
    /**
     * New device: the key requests for the conversations offered.
     */
    householdEnrol(offers: Uint8Array[]): Uint8Array[];
    /**
     * New device: takes the certificates and returns the KeyPackages.
     */
    householdEnrolled(certificates: Uint8Array): Uint8Array[];
    /**
     * Applies a transfer from another household device; returns how many
     * messages it carried.
     */
    householdImport(message: Uint8Array): Promise<number>;
    /**
     * New device: joins a conversation from its Welcome and
     * key-transparency state; returns the conversation.
     */
    householdJoin(welcome: Uint8Array, transparency: Uint8Array): ConversationId;
    /**
     * Device of the account, after `householdPairChoose`: adds the new
     * device to the household and sends its Welcome; `false` while its
     * KeyPackage is not written yet. `ownName` names this device.
     */
    householdLinkFinish(own_name: string): Promise<boolean>;
    /**
     * New device, after `householdPairConfirm`: `true` once it joined the
     * household (it then lists itself and the device of the account).
     */
    householdLinkJoined(own_name: string): Promise<boolean>;
    /**
     * Conversations offered to a new household device, one payload per
     * batch.
     */
    householdOffer(): Uint8Array[];
    /**
     * Authority device: the user picked code `index`; a wrong one ends
     * the pairing (`authFailed`).
     */
    householdPairChoose(index: number): Promise<void>;
    /**
     * New device: the code to show, once the authority device answered.
     */
    householdPairCode(): Promise<string | undefined>;
    /**
     * Authority device: the three codes to offer once the new device
     * answered; `undefined` while it has not.
     */
    householdPairCodes(): Promise<string[] | undefined>;
    /**
     * New device: the user saw the same code on both devices.
     */
    householdPairConfirm(): void;
    /**
     * New device: `true` once it joined the household group.
     */
    householdPairJoin(): Promise<boolean>;
    /**
     * Authority device: the new device's household KeyPackage, once
     * written.
     */
    householdPairKeyPackage(): Promise<Uint8Array | undefined>;
    /**
     * New device: uses the code typed by the user.
     */
    householdPairScan(code: string, name: string): Promise<void>;
    /**
     * Authority device: starts pairing a new device; returns the code to
     * show (at most three pairings in ten minutes).
     */
    householdPairStart(name: string): string;
    /**
     * Authority device: sends the household group's Welcome.
     */
    householdPairWelcome(welcome: Uint8Array): Promise<void>;
    /**
     * Household device: commits the new certificate of our leaf.
     */
    householdRecertified(id: ConversationId, granted: Uint8Array): Promise<void>;
    /**
     * Household device: the request for a new certificate of our leaf
     * after the contact key rotated.
     */
    householdRecertifyRequest(id: ConversationId): Uint8Array;
    /**
     * Certifies again, under the current contact key, the leaf a household
     * device holds in a conversation whose key rotated since; returns the
     * certificates payload.
     */
    householdRecertify(requester: Uint8Array, request: Uint8Array): Promise<Uint8Array>;
    /**
     * Device of the account: revokes device `id` (`HouseholdDeviceView.id`).
     * `foreignIdentity` on a device without the account's identity key,
     * `invalid` for this device, `notFound` for an unknown id.
     */
    householdRevoke(id: string): Promise<void>;
    /**
     * The household's Guichet session as a household message for the
     * other devices.
     */
    householdSession(): Uint8Array;
    /**
     * Uploads the address book, settings and last 7 days for a new
     * household device; returns the household message that points to it.
     * Paced (a random start within ten minutes, 2 MiB a minute) unless
     * `now`: the call returns once every chunk is up.
     */
    householdTransfer(source: string, now: boolean): Promise<Uint8Array>;
    /**
     * Key-transparency state of a conversation, sent with the Welcome of
     * a household device added to it.
     */
    householdTransparency(id: ConversationId): Uint8Array;
    /**
     * Loads one page blob written by `exportMessagePages` (every stored
     * page, after `new QxpClient`, before anything else).
     */
    importMessagePage(bytes: Uint8Array): void;
    /**
     * The messages of a conversation that came from another device of the
     * user when this one was linked (shown among the others, marked as
     * imported); `undefined` when none is kept.
     */
    importedHistory(id: ConversationId): ImportedHistoryView | undefined;
    /**
     * Invites contacts to a group: each gets the invitation in its
     * one-to-one conversation and joins with it.
     */
    inviteContactsToGroup(id: ConversationId, contacts: string[]): Promise<void>;
    isDirty(): boolean;
    isLoggedIn(): boolean;
    /**
     * Asks to join the group of an invite link; resolves to the group's
     * title. The group appears (`contactAdded`) once an admin accepts.
     */
    joinGroupByLink(link: string, display_name: string): Promise<string>;
    /**
     * Joins from an invitation made by `groupInvitations` of a member.
     */
    joinGroup(invitation: Uint8Array, name: string): Promise<ConversationId>;
    /**
     * Opens the voice room of a group (it never rings); resolves with its
     * call id. Then `connectCall`. A call that ends with `roomChanged` is
     * joined again the same way.
     */
    joinRoom(id: ConversationId): CallId;
    /**
     * Looks the peer's device certificates up now (maintenance also does
     * it at random times).
     */
    ktCheckPeerDevices(id: ConversationId): Promise<PeerDevices>;
    /**
     * Asks to leave a group; any member commits it.
     */
    leaveGroup(id: ConversationId): Promise<void>;
    /**
     * As `importMessagePage`, for a page of the vault: without `bytes`
     * when the vault could not open it. A page that cannot be read costs
     * its own messages only and is never written over; `storeRepairs()`
     * counts it.
     */
    loadMessagePage(id: ConversationId, index: number, bytes?: Uint8Array | null): void;
    /**
     * One vault blob of a stalled upload; `undefined` when the vault no
     * longer has it (the upload is given up). Rejects `notFound` once the
     * upload was cancelled or stopped: go on with the next one.
     */
    loadUploadPiece(id: MessageId, media: MediaId, piece: number, blob?: Uint8Array | null): void;
    login(login: string, password: string): Promise<void>;
    login_name(): string | undefined;
    /**
     * Background work: token refills at a random time,
     * queued deposits, gossip proofs. Call it every few seconds while the
     * client runs; cheap when nothing is due.
     */
    maintenance(): Promise<void>;
    /**
     * Marks a conversation read from the chat list. No read receipt is
     * sent, whatever the settings say.
     */
    markChatRead(id: ConversationId): void;
    /**
     * The conversation (one-to-one or group) is on screen up to `upTo`,
     * a message of someone else: it and what came before stop counting
     * as unread. With read receipts on, one receipt leaves a few seconds
     * later from `maintenance()`; nothing is sent with them off. Call it
     * only while the page is visible. Rejects `notFound` for an unknown
     * message, `invalid` for one of ours, `blocked` for a blocked contact.
     */
    markRead(id: ConversationId, up_to: MessageId): void;
    /**
     * How many entries the history keeps; the oldest gives way.
     */
    static maxCallLog(): number;
    /**
     * How many pinned messages a conversation shows.
     */
    static maxPins(): number;
    /**
     * Who has received and read one of our messages, with the time this
     * device learned it. Throws `notFound` for an unknown message,
     * `invalid` for a message of someone else.
     */
    messageInfo(id: ConversationId, message: MessageId): MessageInfo;
    /**
     * Messages of a conversation, oldest first.
     */
    messageList(id: ConversationId): MessageView[];
    /**
     * At most `limit` (1 to 200) messages older than `before` (the newest
     * when absent), oldest first.
     */
    messagePage(id: ConversationId, request: PageRequest): MessageView[];
    /**
     * Deletes messages for everyone, as a moderator.
     */
    moderatorDelete(id: ConversationId, targets: MessageId[]): Promise<void>;
    /**
     * Asks every other member to turn its microphone off (a request).
     */
    muteAllInCall(call: CallId): Promise<void>;
    /**
     * Mutes a member until `untilMs` (`null`: unmute). For "until
     * unmuted" pass `Number.MAX_SAFE_INTEGER`.
     */
    muteGroupMember(id: ConversationId, member: MemberRef, until_ms?: number | null): Promise<void>;
    /**
     * Creates a client from its JSON configuration and an optional state
     * previously returned by `exportState` (already decrypted).
     * Throws a `QxpError`: `invalid` for a malformed configuration,
     * `stateCorrupted` for a state that cannot be opened.
     */
    constructor(config_json: string, state?: Uint8Array | null);
    /**
     * The next instant of the grid `lastMs + k * periodMs` at which
     * `maintenance` has work, or the drawn time of a shaped send if that
     * comes first; `undefined` when logged out.
     */
    nextMaintenanceTick(last_ms: number, period_ms: number): number | undefined;
    /**
     * Time (ms) until the connection of the next slot opens (0 without a
     * feed connection). A `syncFeed` running then opens it; a worker that
     * pauses the feed resumes it by that time.
     */
    nextRotationMs(): number;
    /**
     * The next of our uploads whose bytes this session must read again, or
     * `undefined`. Call it before the transfers, store the state, then pass
     * every vault blob of `full`, then of `thumbnail`, in order, to
     * `loadUploadPiece`; then ask again.
     */
    nextStalledUpload(): StalledUpload | undefined;
    /**
     * Puts `emoji` first in the recently used list. Throws `invalid`
     * unless it is exactly one fully-qualified RGI emoji.
     */
    noteEmojiUsed(emoji: string): EmojiPrefs;
    /**
     * Records a device of the household by its household signature key.
     */
    noteHouseholdDevice(signature_key: Uint8Array, name: string, this_device: boolean): void;
    /**
     * Our one SDP offer to the media relay; its answer comes in a
     * `callRelay` event (`kind: "answer"`).
     */
    offerCallMedia(sdp: string): Promise<void>;
    /**
     * Asks the media relay for a media session over `transport`
     * (`"direct"` when left out, once the IP notice was shown, or
     * `"tor"`): TURN credentials come in a `callRelay` event
     * (`kind: "turn"`), the native stream token for `"tor"`.
     */
    openCallMedia(transport: CallTransport | undefined): Promise<void>;
    /**
     * Opens the reader connection (one subscription token): what was
     * posted since the last verified head comes first, then new posts
     * live. Rejects with `state` while a split view is not acknowledged.
     */
    openChannel(channel: string | undefined): Promise<void>;
    /**
     * The plaintext of piece `piece` of a `ready` part (or of a
     * downloading one, below `stream.readable`) from its vault blob, in
     * any order; pass `undefined` when the vault no longer has the blob
     * (the part can then be fetched again). Rejects `notFound` for a piece
     * not there yet: wait for the next `attachment` event.
     */
    openMediaPiece(id: MediaId, piece: number, blob?: Uint8Array | null): Uint8Array;
    /**
     * Pending deposits not yet seen in the verified feed.
     */
    pendingDeposits(): number;
    /**
     * Pins `message` for everyone in the conversation; pinning one
     * already pinned moves it first. One-to-one: both sides may pin and
     * the pin shows once the feed ordered it (`messageChanged`). Group:
     * owner, admins and moderators only (`canPinMessages`), shown at
     * once. Rejects `notFound` (conversation or message not here, or
     * deleted), `tooLarge` (`maxPins` messages pinned), `conflict` (our
     * role may not), `blocked`.
     */
    pinMessage(id: ConversationId, message: MessageId): Promise<void>;
    /**
     * The pinned messages of a conversation, the last pinned first, at
     * most `maxPins`. Read it again on `messageChanged`, `messageExpired`
     * and `groupChanged` of the conversation. Rejects `notFound` for an
     * unknown conversation.
     */
    pinnedMessages(id: ConversationId): MessageView[];
    /**
     * A poll with its tally (refresh on `pollUpdated`).
     */
    pollView(id: ConversationId, poll: MessageId): PollView;
    /**
     * Makes the next group's leaf ahead (about 1 s in WASM, one SLH-DSA
     * signature), so `createGroup` returns at once; call it when the user
     * starts making a group. No-op when one is ready for today.
     */
    prepareGroup(): void;
    /**
     * The group of an invite link, without asking to join: title, kind,
     * approval, uses and last day. Spends one read of the link's card.
     */
    previewGroupLink(link: string): Promise<GroupLinkPreview>;
    /**
     * Whether the user still has to choose a privacy profile on this
     * device, before any conversation is shown.
     */
    profileChoiceDue(): boolean;
    /**
     * Our profile; an expired status is absent. Badges are `badgeList`.
     */
    profile(): Profile;
    /**
     * The texts of one page blob, for an account whose state cannot be
     * opened (what can still be read is exported). Messages that have
     * disappeared since are left out.
     */
    static readableMessages(bytes: Uint8Array): ReadableMessage[];
    recoveryChangeSeen(): void;
    /**
     * What became of recovery words (`RecoveryChange`), to show until
     * `recoveryChangeSeen`; `undefined`: nothing.
     */
    recoveryChange(): RecoveryChange | undefined;
    /**
     * Checks the typed-back words (`answers[i]` = word at
     * `confirm[i]`), then registers the phrase after a fresh login with
     * `password`. A wrong word rejects with `invalid`; `conflict`:
     * nothing changed and these words open nothing. After a network error
     * call it again with the same words. `"waiting"`: accepted, they take
     * effect after 72 hours.
     */
    recoveryConfirm(password: string, answers: string[]): Promise<RecoveryConfirmed>;
    /**
     * Draws the first 24 recovery words (kept in memory only until
     * confirmed; a new call replaces them). Never replaces words the
     * account has.
     */
    recoveryGenerate(): RecoveryChallenge;
    /**
     * Logs in with the recovery words on any device (also a fresh one) and
     * sets `newPassword`; every other session of the account is revoked.
     * Wrong words or an unknown login reject with `unauthorized`.
     */
    recoveryLogin(login: string, words: string, new_password: string): Promise<void>;
    /**
     * Draws 24 words that replace the present ones once confirmed: only
     * when the user asked for it.
     */
    recoveryReplace(): RecoveryChallenge;
    /**
     * True while the account has no recovery words (after
     * registration): show the mandatory recovery setup first.
     */
    recoveryRequired(): boolean;
    /**
     * True while the server has not said whether the account has recovery
     * words: never show them as set. `maintenance` asks again.
     */
    recoveryUnknown(): boolean;
    /**
     * Withdraws tokens in advance (e.g. at a random time).
     */
    refillTokens(context: string, count: number): Promise<number>;
    /**
     * `invite`: the 32 bytes of a personal invitation. A server
     * that registers by invite only refuses a sign-up without a valid one
     * with `remote:3` (`unauthorized`).
     */
    register(login: string, password: string, display_name: string, invite?: Uint8Array | null): Promise<void>;
    /**
     * After a restore from the words: asks every contact of the backup
     * to take this device back in its conversation, under a new contact
     * key logged as our next generation. Returns how many were asked.
     */
    rejoinContacts(): Promise<number>;
    /**
     * Removes a contact and its conversation from this device.
     */
    removeContact(id: ConversationId): void;
    /**
     * Removes a member: the call moves to keys it does not get.
     */
    removeFromCall(call: CallId, member: MemberRef): Promise<void>;
    /**
     * Removes every device of a member.
     */
    removeGroupMember(id: ConversationId, member: MemberRef): Promise<void>;
    /**
     * How to show a received file of `kind` (from its manifest): the whole
     * plaintext for an image, the first segment for video or audio. The
     * claimed MIME type and name play no part.
     */
    renderDecision(kind: FileKind, bytes: Uint8Array): RenderDecision;
    /**
     * Asks the relay to take our screen in a call joined without video;
     * its answer comes in a `callRelay` event (`kind: "screen"`).
     */
    requestCallScreen(): Promise<void>;
    /**
     * Restores the backup of `words` (after `recoveryLogin` on a new
     * device): name, blocks, the address book to reconnect and, on a
     * device with no conversation yet, the identity key. Rejects with
     * `notFound` when there is no backup (backups then start), with
     * `unauthorized` when the words are neither the account's nor open one, and with
     * `rollback` when this device already saw a newer version.
     */
    restoreBackup(words: string): Promise<RestoredBackupView>;
    /**
     * Revokes an invite link.
     */
    revokeGroupInvite(id: ConversationId, invite: InviteId): Promise<void>;
    /**
     * New contact key in a conversation; the safety number changes.
     */
    rotateContactKey(contact_id: string): Promise<void>;
    /**
     * Rotates the household session (after removing a device); returns
     * the household message for the devices that stay.
     */
    rotateHouseholdSession(): Promise<Uint8Array>;
    safetyNumber(contact_id: string): string;
    /**
     * Text of this conversation's safety-number QR code (render it).
     */
    safetyQr(id: ConversationId): string;
    /**
     * This conversation's safety number as 8 words (4 per side, the same
     * on both devices): show them in two rows of 4.
     */
    safetyWords(id: ConversationId): string[];
    /**
     * This conversation's safety number in its three forms and the key it
     * is of, from one read.
     */
    safety(id: ConversationId): SafetyView;
    /**
     * Every starred message of every conversation, the newest first: the
     * "Saved messages" view. One deleted for everyone, expired or view once
     * leaves the list. Read it again on `messageChanged` and `messageExpired`.
     */
    savedMessages(): MessageView[];
    /**
     * Local search: matching messages kept on this device, newest
     * first, and conversations whose contact name matches. Nothing leaves
     * the device. Throws `invalid` for a query over 256 bytes or a limit
     * outside 1 to 200, `notFound` for an unknown conversation.
     */
    search(query: SearchQuery): SearchResults;
    /**
     * Chooses the layer of each received stream (absent layer: stop it).
     */
    selectLayers(choices: StreamLayer[]): Promise<void>;
    selfUpdate(contact_id: string): Promise<void>;
    /**
     * Sends a file (and, for an image or a video, a preview of at most
     * 15 344 bytes): resolves with the message id at once, before any
     * upload. Then call `transferStep` until it returns false.
     */
    sendAttachment(id: ConversationId, attachment: OutgoingAttachment, bytes: Uint8Array, thumbnail?: Uint8Array | null): MessageId;
    /**
     * Same as `offerCallMedia`, under its earlier name.
     */
    sendCallMediaOffer(sdp: string): Promise<void>;
    /**
     * Session data (SDP, ICE restart) to one member, or to all of them
     * when `to` is absent; at most 12 232 bytes.
     */
    sendCallSignal(payload: Uint8Array, to: CallPeer | undefined): Promise<void>;
    /**
     * Asks for the key of a call this device has none of
     * (`callHostView().mustAsk`); `admitted` follows once a host let us in.
     */
    sendJoinRequest(call: CallId): Promise<void>;
    /**
     * Shows a reaction to the other members, once.
     */
    sendReaction(reaction: CallReaction): Promise<void>;
    /**
     * As `send` for a text, marked silent; rejects `invalid` for any other
     * content.
     */
    sendSilently(id: ConversationId, content: OutgoingContent): Promise<MessageId>;
    /**
     * Sends a text; resolves with its message id (queued when offline or
     * without a token: the maintenance sends it). Kept until the web
     * client calls `send`.
     */
    sendTextTo(id: ConversationId, text: string): Promise<MessageId>;
    /**
     * Sends content; resolves with its message id (queued when offline or
     * without a token: the maintenance sends it).
     */
    send(id: ConversationId, content: OutgoingContent): Promise<MessageId>;
    /**
     * Sets our avatar, or removes it with `undefined`: a WebP of at most
     * 512 × 512 pixels that fits one object (59 376 bytes); its metadata
     * is removed here. Throws `invalid` for anything but a well-formed
     * WebP, `tooLarge` past 512 pixels or one object, `unsupported` for
     * metadata that cannot be removed.
     */
    setAvatar(image?: Uint8Array | null): void;
    /**
     * Arranges and colours our badges: at most 8, 3 beside the name,
     * colours 0 to 11. Throws `invalid` or `tooLarge` for anything else.
     */
    setBadgeLook(look: BadgeLook): void;
    /**
     * Sets our banner, or removes it with `undefined`, like `setAvatar`:
     * a WebP of at most 1 024 × 512 pixels in one object (59 376 bytes).
     * Throws as `setAvatar`, `tooLarge` past 1 024 × 512.
     */
    setBanner(image?: Uint8Array | null): void;
    /**
     * Rejects `invalid` for a value that is not `CallSelfView`.
     */
    setCallSelfView(view: CallSelfView): void;
    /**
     * Stores the flags of a conversation as given. Rejects `notFound`
     * for an unknown conversation, `invalid` for a nickname that is
     * empty, over 64 bytes, padded with spaces, holding a control
     * character, or set on a group.
     */
    setChatFlags(id: ConversationId, flags: ChatFlags): void;
    setConversationSettings(id: ConversationId, settings: ConversationSettings): void;
    /**
     * Rejects `invalid` when `mediaCacheMb` is outside 128 to 16 384.
     */
    setDeviceSettings(settings: DeviceSettings): void;
    /**
     * Throws `invalid` above 5.
     */
    setEmojiTone(tone: number): EmojiPrefs;
    /**
     * Sets the description (empty: none), at most 512 bytes. Rejects
     * `tooLarge`, `conflict` (our role may not manage the policy),
     * `notFound`.
     */
    setGroupDescription(id: ConversationId, description: string): Promise<void>;
    /**
     * Sets the image, or removes it with `undefined`: a WebP of at most
     * 512 × 512 pixels in one object, its metadata removed here; it is
     * put on the Poste before the change is sent. Rejects `conflict`
     * (checked first), `invalid`, `tooLarge`, `unsupported` as
     * `setAvatar`, and the Poste's errors.
     */
    setGroupImage(id: ConversationId, image?: Uint8Array | null): Promise<void>;
    /**
     * Marks a group member verified, or not, on this device.
     */
    setGroupMemberVerified(id: ConversationId, who: MemberRef, verified: boolean): void;
    /**
     * Changes the policy fields given in one commit (effective when the
     * feed orders it).
     */
    setGroupPolicy(id: ConversationId, change: GroupPolicyChange): Promise<void>;
    /**
     * Gives a member a role, or takes it back (`null`).
     */
    setGroupRole(id: ConversationId, member: MemberRef, role: GroupRole | null): Promise<void>;
    /**
     * Sets the disappearing-message timer of the group (one commit,
     * effective when the feed orders it).
     */
    setGroupTimer(id: ConversationId, timer: ExpiryTimer): Promise<void>;
    /**
     * Our microphone, camera, screen, deafened and hand flags, for the
     * other members.
     */
    setMediaState(media: MediaFlags): Promise<void>;
    /**
     * Call at start (before `connectFeed`) and on every change of
     * `navigator.connection`.
     */
    setNetwork(network: NetworkInfo): void;
    /**
     * The conversation shown to the user (`undefined`: none). Only its
     * typing indicator is followed (`typingChanged` events).
     */
    setOpenConversation(id: ConversationId | undefined): void;
    /**
     * Stores our profile; each contact receives it at its own random time
     * within 30 minutes. Throws `invalid` for a field over its bound
     * (name 64 characters, bio 190 bytes, pronouns 32, status text 64,
     * 4 links of at most 128 bytes, `https` only, with a name of at most
     * 80), an empty name, a status expiry not within the next 30 days, a
     * kind of block listed twice, a link name that reads like another
     * address or a value that is not a `Profile`. `blocks` stand in the
     * order of the page; give back the `unknown` ones and `layout` as
     * read. Without a `voice` block the voice hello is erased.
     */
    setProfile(profile: Profile): void;
    /**
     * Stars or unstars `message` on this device: nothing is sent, the other
     * members never see it and no group role is needed. `messageChanged`
     * tells the interface to draw the message again; persist the state and
     * the message pages after it, so the vault keeps the star. Throws
     * `notFound` for an unknown conversation or message, a message deleted
     * for everyone, a timer line or view-once content. A mark that changes
     * nothing is a no-op.
     */
    setSaved(id: ConversationId, message: MessageId, saved: boolean): void;
    /**
     * Stores the settings as given (switches changed after a profile keep
     * the profile). Rejects `invalid` for a value that is not `Settings`.
     */
    setSettings(settings: Settings): void;
    /**
     * Marks a contact verified after the user compared the safety number
     * of `key` (the one `safety` gave), or not verified (no key). Throws
     * `conflict` when the contact's key changed since: show the new
     * number.
     */
    setVerified(id: ConversationId, key: ContactKeyId | null): void;
    /**
     * Sets our voice hello, or removes it and its block with `undefined`:
     * a memo of `packVoice` of at most 15 s and exactly 48 wave heights.
     * A page without a `voice` block gets one, last. Throws `invalid` for
     * anything else, `tooLarge` past 15 s.
     */
    setVoiceHello(memo?: Uint8Array | null, waveform?: Uint8Array | null): void;
    settings(): Settings;
    /**
     * One page of a conversation's shared media of one kind, newest
     * first; `next` is the `before` of the older page. Deleted and
     * expired messages and view-once files are left out, and a
     * conversation this account is not in gives an empty page. Reads the
     * local message store only: nothing leaves the device and no link is
     * fetched. Throws `invalid` for a limit outside 1 to 100, `notFound`
     * when `before` is no longer a message of the conversation.
     */
    sharedMedia(query: SharedMediaQuery): SharedMediaPage;
    /**
     * Shows one of the account's badges (`badges()`, or `seniority`) to
     * this contact: a proof valid only in this conversation and from this
     * account's key in it, sent in a new profile. At most two badges per
     * conversation (`invalid` beyond); a badge the account does not hold
     * rejects with `notFound` or `unauthorized`.
     */
    showBadge(id: ConversationId, badge: string): Promise<void>;
    /**
     * Shows one of the account's badges to the group.
     */
    showGroupBadge(id: ConversationId, name: string): Promise<void>;
    /**
     * Badges this device shows to the contact (sorted names).
     */
    shownBadges(id: ConversationId): string[];
    /**
     * Badges this account shows in the group.
     */
    shownGroupBadges(id: ConversationId): string[];
    /**
     * Calls a group with a waiting room; only a host may (`conflict`
     * otherwise). Then `connectCall`.
     */
    startCallWithWaitingRoom(id: ConversationId, media: CallMedia): Promise<CallId>;
    /**
     * Calls a contact or a group; resolves with the call id once the invitation is
     * queued (it leaves with the send delay). Then `connectCall`.
     */
    startCall(id: ConversationId, media: CallMedia): Promise<CallId>;
    /**
     * Goes live in the connected call: our sound (track 0) and camera
     * (track 1, `video_layers` simulcast layers, 0 for none) under signed
     * manifests.
     */
    startLive(video_layers: number): Promise<void>;
    /**
     * Ends our broadcast; the call goes on.
     */
    stopLive(): void;
    /**
     * What loading the message pages repaired and lost.
     */
    storeRepairs(): StoreRepairs;
    /**
     * Processes the Studio until it is silent for `idle_ms`. Resolves
     * `"continue"`, or `"ended"` once the call ended (the membership is
     * closed then), or `"none"` without a membership.
     */
    syncCall(idle_ms: number): Promise<"continue" | "ended" | "none">;
    /**
     * Processes the feed until it is silent for `idle_ms`. Returns
     * `"continue"`, or `"reconnect"` (the connection was dropped; wait
     * `reconnectDelay(attempt)` then call `connectFeed`).
     */
    syncFeed(idle_ms: number): Promise<string>;
    /**
     * Events since the last call.
     */
    takeEvents(): ClientEvent[];
    /**
     * A thread, oldest first: its first message when still kept, then
     * every reply in it. Rejects `notFound` for an unknown conversation.
     */
    threadMessages(id: ConversationId, root: MessageId): MessageView[];
    /**
     * Adds our reaction `emoji` on `target`, or removes it when we have
     * it; resolves with whether it is ours now. Rejects `notFound` for a
     * message this conversation does not have, `invalid` for an emoji
     * outside the allow-list or a 65th distinct emoji on the message.
     */
    toggleReaction(id: ConversationId, target: MessageId, emoji: Emoji): Promise<boolean>;
    /**
     * Moves one chunk; resolves true while more work is ready. Drain
     * `takeEvents` between calls for the progress.
     */
    transferStep(): Promise<boolean>;
    /**
     * Call on every keystroke in the composer: sends a typing signal at
     * most every 3 s; resolves with whether one was sent (never in the
     * Maximum profile, never queued).
     */
    typing(id: ConversationId): Promise<boolean>;
    /**
     * Lifts bans.
     */
    unbanGroupMembers(id: ConversationId, members: MemberRef[]): Promise<void>;
    /**
     * Lifts a block (messages received meanwhile are gone).
     */
    unblock(id: ConversationId): void;
    unfollowChannel(channel: string): Promise<void>;
    /**
     * Unpins `message` for everyone in the conversation. Rejects as
     * `pinMessage`, without `tooLarge`.
     */
    unpinMessage(id: ConversationId, message: MessageId): Promise<void>;
    /**
     * Unseen messages of the contact in every conversation, in contact
     * order (for badges and the page title).
     */
    unreadCounts(): UnreadCount[];
    /**
     * Compares a scanned safety-number code with this conversation; a
     * match marks the contact verified, a mismatch is a failed check.
     */
    verifyQr(id: ConversationId, scanned: string): QrVerification;
    /**
     * Our voice hello as recorded (for `voiceFrames`), if any.
     */
    voiceHello(): Uint8Array | undefined;
    /**
     * Votes (`choices`: bit set of option indices), replacing our earlier
     * vote.
     */
    votePoll(id: ConversationId, poll: MessageId, choices: number): Promise<void>;
    /**
     * Reads the feed until something needs the worker, without polling:
     * `"quiet"` (frames came, the feed fell quiet: save and show the
     * events), `"maintenance"` (run `maintenance` now), `"woken"` (`wake`
     * resolved: a request waits), `"silent"` (nothing heard for
     * `feedIdleTimeoutMs`: close and reconnect) or `"reconnect"` (the
     * connection was dropped). `lastMaintenanceMs` and `periodMs`: the
     * grid on which the worker ran `maintenance` so far. An open channel
     * is read in the same wait: its posts end in `"quiet"` like frames,
     * and `"channel"` means its connection was closed (call `openChannel`
     * again after `reconnectDelay(attempt)`).
     */
    waitFeed(quiet_ms: number, last_maintenance_ms: number, period_ms: number, wake: Promise<any>): Promise<"quiet" | "maintenance" | "woken" | "silent" | "reconnect" | "channel">;
    /**
     * Joins the Studio of a call to watch a broadcast (Go Live): receive
     * only, and only frames under the broadcaster's verified manifests.
     */
    watchCall(call: CallId): Promise<void>;
    /**
     * Empties the cache; delete the blobs `exportMediaBlobs` then lists.
     */
    wipeMediaCache(): void;
}

/**
 * Path of an account's badges (`badge` absent) or of one of them.
 */
export function adminAccountBadgesPath(login: string, badge?: string | null): string;

/**
 * The four signed headers of one admin request, valid one minute. `key`
 * is the operator key as `base64 admin.key`; nothing keeps it.
 */
export function adminSign(key: string, method: string, path: string, body: Uint8Array): Record<string, string>;

/**
 * Silence after which a feed connection is dead (ms): a worker that
 * reconnects on silence must wait at least this long.
 */
export function feedIdleTimeoutMs(): number;

/**
 * Whether a picked image announces more pixels than may be decoded
 * (`MAX_IMAGE_PIXELS`); false for a format whose size is not read here.
 */
export function imageTooLarge(bytes: Uint8Array): boolean;

/**
 * Packs the frames of a voice memo: `frames` the encoder's chunks
 * concatenated, `lengths[i]` the byte length of chunk `i`. Rejects
 * `invalid` for a frame larger than the bitrate allows (the encoder was
 * not in constant-bitrate mode) or lengths that do not add up, `tooLarge`
 * past 15 minutes.
 */
export function packVoice(bitrate: VoiceBitrate, frames: Uint8Array, lengths: Uint8Array): Uint8Array;

/**
 * Protocol version spoken by this build.
 */
export function protocolVersion(): number;

/**
 * What a scanned QR code holds (invitation or safety number); unknown
 * payload versions throw `unsupported`, anything else `invalid`.
 */
export function qrDecode(text: string): QrContent;

/**
 * Backoff before the reconnection number `attempt` (ms).
 */
export function reconnectDelay(attempt: number): number;

/**
 * Whether typed words form a valid recovery phrase (24 words of the list,
 * checksum), checked locally before `recoveryLogin`.
 */
export function recoveryWordsValid(words: string): boolean;

/**
 * Returns the JPEG, PNG or WebP without EXIF (except its orientation),
 * XMP, IPTC, ICC profile, comments, text chunks or trailing data.
 * Rejects `unsupported` for any other format (re-encode it through a
 * canvas, or send it as a file after the notice) and `invalid` for a
 * broken image.
 */
export function stripMetadata(bytes: Uint8Array): Uint8Array;

/**
 * How long a `typingChanged` indicator stays shown without a new event.
 */
export function typingShowMs(): number;

/**
 * The frames of a voice memo (a `ready` part whose render policy is
 * `voiceMemo`), for `AudioDecoder`.
 */
export function voiceFrames(bytes: Uint8Array): VoiceFrames;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_callframes_free: (a: number, b: number) => void;
    readonly __wbg_qxpclient_free: (a: number, b: number) => void;
    readonly adminAccountBadgesPath: (a: number, b: number, c: number, d: number) => [number, number];
    readonly adminSign: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly callframes_counts: (a: number) => [number, number, number];
    readonly callframes_decryptFrom: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly callframes_encrypt: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly callframes_onStatement: (a: number, b: number, c: number) => [number, number];
    readonly callframes_takeStatements: (a: number) => [number, number, number];
    readonly feedIdleTimeoutMs: () => number;
    readonly imageTooLarge: (a: number, b: number) => number;
    readonly packVoice: (a: any, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly protocolVersion: () => number;
    readonly qrDecode: (a: number, b: number) => [number, number, number];
    readonly qxpclient_acceptCall: (a: number, b: number, c: number) => any;
    readonly qxpclient_acceptInvite: (a: number, b: number, c: number) => any;
    readonly qxpclient_acceptInviteCode: (a: number, b: number, c: number) => any;
    readonly qxpclient_acknowledgeChannelSplitView: (a: number, b: any) => [number, number];
    readonly qxpclient_acknowledgeFeedSplitView: (a: number) => void;
    readonly qxpclient_addGroupMembers: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_admitToCall: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_adoptHouseholdSession: (a: number, b: number, c: number) => any;
    readonly qxpclient_applyPrivacyProfile: (a: number, b: any) => [number, number, number];
    readonly qxpclient_attachmentState: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_avatar: (a: number) => [number, number];
    readonly qxpclient_backupEnabled: (a: number) => number;
    readonly qxpclient_backupNeedsWords: (a: number) => number;
    readonly qxpclient_backupNow: (a: number) => any;
    readonly qxpclient_badgeList: (a: number) => [number, number, number];
    readonly qxpclient_badgeLook: (a: number) => [number, number, number];
    readonly qxpclient_banGroupMembers: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_banner: (a: number) => [number, number];
    readonly qxpclient_block: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_callFrames: (a: number) => [number, number, number];
    readonly qxpclient_callHostView: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_callList: (a: number) => [number, number, number];
    readonly qxpclient_callLog: (a: number) => [number, number, number];
    readonly qxpclient_callSelfView: (a: number) => [number, number, number];
    readonly qxpclient_canPinMessages: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_cancelAttachment: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_cancelCall: (a: number, b: number, c: number) => any;
    readonly qxpclient_changePassword: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_channelAddModerator: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => any;
    readonly qxpclient_channelLink: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_channelModeratorKey: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_channelModerators: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_channelPost: (a: number, b: number, c: number, d: number, e: number, f: any) => any;
    readonly qxpclient_channelPosts: (a: number, b: any, c: number, d: any) => [number, number, number];
    readonly qxpclient_channelRetract: (a: number, b: number, c: number, d: number) => any;
    readonly qxpclient_channelRevokeModerator: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_channelRole: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_channelStatus: (a: number, b: any) => [number, number, number];
    readonly qxpclient_chatFlags: (a: number) => [number, number, number];
    readonly qxpclient_chatFlagsSync: (a: number) => [number, number, number, number];
    readonly qxpclient_checkFailed: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly qxpclient_checkMedia: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly qxpclient_checkRelease: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_clearCallLog: (a: number) => void;
    readonly qxpclient_clearHistory: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_clearRecentEmoji: (a: number) => [number, number, number];
    readonly qxpclient_closeChannel: (a: number) => any;
    readonly qxpclient_closeFeed: (a: number) => any;
    readonly qxpclient_closePoll: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_configOutdated: (a: number) => number;
    readonly qxpclient_configSeq: (a: number) => [number, number];
    readonly qxpclient_confirmKey: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly qxpclient_connectCall: (a: number, b: number, c: number) => any;
    readonly qxpclient_connectFeed: (a: number) => any;
    readonly qxpclient_contactBadgeStyles: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_contactBadges: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_contactList: (a: number) => [number, number, number];
    readonly qxpclient_contactProfile: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_conversationSettings: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_createChannel: (a: number, b: number, c: number, d: number, e: number, f: number) => any;
    readonly qxpclient_createGroup: (a: number, b: number, c: number, d: any) => [number, number, number];
    readonly qxpclient_createGroupInvite: (a: number, b: number, c: number, d: number, e: number, f: number) => any;
    readonly qxpclient_createInvite: (a: number) => any;
    readonly qxpclient_createInviteCode: (a: number) => any;
    readonly qxpclient_createPoll: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_decideJoinRequest: (a: number, b: number, c: number, d: number, e: number, f: number) => any;
    readonly qxpclient_declineCall: (a: number, b: number, c: number) => any;
    readonly qxpclient_deleteAccount: (a: number, b: number, c: number) => any;
    readonly qxpclient_deleteBackup: (a: number) => any;
    readonly qxpclient_deleteCallLogEntry: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_deleteLocal: (a: number, b: number, c: number, d: any) => [number, number, number];
    readonly qxpclient_denyFromCall: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_deviceSettings: (a: number) => [number, number, number];
    readonly qxpclient_diagnostics: (a: number) => [number, number, number];
    readonly qxpclient_editHistory: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly qxpclient_emojiPrefs: (a: number) => [number, number, number];
    readonly qxpclient_expiryTimer: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_exportChannelRootKey: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly qxpclient_exportMediaBlobs: (a: number) => [number, number, number];
    readonly qxpclient_exportMessagePages: (a: number) => [number, number, number];
    readonly qxpclient_exportState: (a: number) => [number, number, number, number];
    readonly qxpclient_feedConnected: (a: number) => number;
    readonly qxpclient_feedHeadView: (a: number) => [number, number, number];
    readonly qxpclient_feedIdleTimeoutMs: (a: number) => number;
    readonly qxpclient_feedSplitView: (a: number) => number;
    readonly qxpclient_fetchAttachment: (a: number, b: number, c: number, d: any) => [number, number];
    readonly qxpclient_fetchVoiceHello: (a: number, b: number, c: number) => any;
    readonly qxpclient_fingerprint: (a: number) => [number, number, number, number];
    readonly qxpclient_firstUnread: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_flushPending: (a: number) => any;
    readonly qxpclient_followChannel: (a: number, b: number, c: number) => any;
    readonly qxpclient_followedChannels: (a: number) => [number, number, number];
    readonly qxpclient_forgetHouseholdDevice: (a: number, b: number, c: number) => void;
    readonly qxpclient_forwardInfo: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_forwardMessage: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => any;
    readonly qxpclient_fromSignedConfig: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly qxpclient_groupAdminLog: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupBans: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupId: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_groupInfo: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupInvitations: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupInviteLinks: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupJoinRequests: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupKeyPackage: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly qxpclient_groupList: (a: number) => [number, number, number];
    readonly qxpclient_groupLogNames: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupMemberBadges: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupMemberListFingerprint: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupMemberSafetyNumber: (a: number, b: number, c: number, d: any) => [number, number, number, number];
    readonly qxpclient_groupMemberSafetyWords: (a: number, b: number, c: number, d: any) => [number, number, number, number];
    readonly qxpclient_groupMembers: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_groupPolicy: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_hangUp: (a: number, b: number, c: number) => any;
    readonly qxpclient_hideBadge: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_hideGroupBadge: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_householdAddDevice: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_householdCertify: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_householdDevices: (a: number) => [number, number, number];
    readonly qxpclient_householdEnrol: (a: number, b: any) => [number, number, number];
    readonly qxpclient_householdEnrolled: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_householdImport: (a: number, b: number, c: number) => any;
    readonly qxpclient_householdJoin: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly qxpclient_householdLinkFinish: (a: number, b: number, c: number) => any;
    readonly qxpclient_householdLinkJoined: (a: number, b: number, c: number) => any;
    readonly qxpclient_householdOffer: (a: number) => [number, number, number];
    readonly qxpclient_householdPairChoose: (a: number, b: number) => any;
    readonly qxpclient_householdPairCode: (a: number) => any;
    readonly qxpclient_householdPairCodes: (a: number) => any;
    readonly qxpclient_householdPairConfirm: (a: number) => [number, number];
    readonly qxpclient_householdPairJoin: (a: number) => any;
    readonly qxpclient_householdPairKeyPackage: (a: number) => any;
    readonly qxpclient_householdPairScan: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_householdPairStart: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_householdPairWelcome: (a: number, b: number, c: number) => any;
    readonly qxpclient_householdRecertified: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_householdRecertify: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_householdRecertifyRequest: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_householdRevoke: (a: number, b: number, c: number) => any;
    readonly qxpclient_householdSession: (a: number) => [number, number, number, number];
    readonly qxpclient_householdTransfer: (a: number, b: number, c: number, d: number) => any;
    readonly qxpclient_householdTransparency: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_importMessagePage: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_importedHistory: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_inviteContactsToGroup: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_isDirty: (a: number) => number;
    readonly qxpclient_isLoggedIn: (a: number) => number;
    readonly qxpclient_joinGroup: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_joinGroupByLink: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_joinRoom: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_ktCheckPeerDevices: (a: number, b: number, c: number) => any;
    readonly qxpclient_leaveGroup: (a: number, b: number, c: number) => any;
    readonly qxpclient_loadMessagePage: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly qxpclient_loadUploadPiece: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly qxpclient_login: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_login_name: (a: number) => [number, number];
    readonly qxpclient_maintenance: (a: number) => any;
    readonly qxpclient_markChatRead: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_markRead: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly qxpclient_maxCallLog: () => number;
    readonly qxpclient_maxPins: () => number;
    readonly qxpclient_messageInfo: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly qxpclient_messageList: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_messagePage: (a: number, b: number, c: number, d: any) => [number, number, number];
    readonly qxpclient_moderatorDelete: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_muteAllInCall: (a: number, b: number, c: number) => any;
    readonly qxpclient_muteGroupMember: (a: number, b: number, c: number, d: any, e: number, f: number) => any;
    readonly qxpclient_new: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly qxpclient_nextMaintenanceTick: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_nextRotationMs: (a: number) => number;
    readonly qxpclient_nextStalledUpload: (a: number) => [number, number, number];
    readonly qxpclient_noteEmojiUsed: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_noteHouseholdDevice: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly qxpclient_offerCallMedia: (a: number, b: number, c: number) => any;
    readonly qxpclient_openCallMedia: (a: number, b: number, c: number) => any;
    readonly qxpclient_openChannel: (a: number, b: any) => any;
    readonly qxpclient_openMediaPiece: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly qxpclient_pendingDeposits: (a: number) => number;
    readonly qxpclient_pinMessage: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_pinnedMessages: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_pollView: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly qxpclient_prepareGroup: (a: number) => [number, number];
    readonly qxpclient_previewGroupLink: (a: number, b: number, c: number) => any;
    readonly qxpclient_profile: (a: number) => [number, number, number];
    readonly qxpclient_profileChoiceDue: (a: number) => number;
    readonly qxpclient_readableMessages: (a: number, b: number) => [number, number, number];
    readonly qxpclient_recoveryChange: (a: number) => [number, number, number];
    readonly qxpclient_recoveryChangeSeen: (a: number) => void;
    readonly qxpclient_recoveryConfirm: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_recoveryGenerate: (a: number) => [number, number, number];
    readonly qxpclient_recoveryLogin: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => any;
    readonly qxpclient_recoveryReplace: (a: number) => [number, number, number];
    readonly qxpclient_recoveryRequired: (a: number) => number;
    readonly qxpclient_recoveryUnknown: (a: number) => number;
    readonly qxpclient_refillTokens: (a: number, b: number, c: number, d: number) => any;
    readonly qxpclient_register: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => any;
    readonly qxpclient_rejoinContacts: (a: number) => any;
    readonly qxpclient_removeContact: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_removeFromCall: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_removeGroupMember: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_renderDecision: (a: number, b: any, c: number, d: number) => [number, number, number];
    readonly qxpclient_requestCallScreen: (a: number) => any;
    readonly qxpclient_restoreBackup: (a: number, b: number, c: number) => any;
    readonly qxpclient_revokeGroupInvite: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_rotateContactKey: (a: number, b: number, c: number) => any;
    readonly qxpclient_rotateHouseholdSession: (a: number) => any;
    readonly qxpclient_safety: (a: number, b: number, c: number) => [number, number, number];
    readonly qxpclient_safetyNumber: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_safetyQr: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_safetyWords: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_savedMessages: (a: number) => [number, number, number];
    readonly qxpclient_search: (a: number, b: any) => [number, number, number];
    readonly qxpclient_selectLayers: (a: number, b: any) => any;
    readonly qxpclient_selfUpdate: (a: number, b: number, c: number) => any;
    readonly qxpclient_send: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_sendAttachment: (a: number, b: number, c: number, d: any, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly qxpclient_sendCallMediaOffer: (a: number, b: number, c: number) => any;
    readonly qxpclient_sendCallSignal: (a: number, b: number, c: number, d: number) => any;
    readonly qxpclient_sendJoinRequest: (a: number, b: number, c: number) => any;
    readonly qxpclient_sendReaction: (a: number, b: any) => any;
    readonly qxpclient_sendSilently: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_sendTextTo: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_setAvatar: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_setBadgeLook: (a: number, b: any) => [number, number];
    readonly qxpclient_setBanner: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_setCallSelfView: (a: number, b: any) => [number, number];
    readonly qxpclient_setChatFlags: (a: number, b: number, c: number, d: any) => [number, number];
    readonly qxpclient_setConversationSettings: (a: number, b: number, c: number, d: any) => [number, number];
    readonly qxpclient_setDeviceSettings: (a: number, b: any) => [number, number];
    readonly qxpclient_setEmojiTone: (a: number, b: number) => [number, number, number];
    readonly qxpclient_setGroupDescription: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_setGroupImage: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_setGroupMemberVerified: (a: number, b: number, c: number, d: any, e: number) => [number, number];
    readonly qxpclient_setGroupPolicy: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_setGroupRole: (a: number, b: number, c: number, d: any, e: any) => any;
    readonly qxpclient_setGroupTimer: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_setMediaState: (a: number, b: any) => any;
    readonly qxpclient_setNetwork: (a: number, b: any) => [number, number];
    readonly qxpclient_setOpenConversation: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_setProfile: (a: number, b: any) => [number, number];
    readonly qxpclient_setSaved: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly qxpclient_setSettings: (a: number, b: any) => [number, number];
    readonly qxpclient_setVerified: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly qxpclient_setVoiceHello: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly qxpclient_settings: (a: number) => [number, number, number];
    readonly qxpclient_sharedMedia: (a: number, b: any) => [number, number, number];
    readonly qxpclient_showBadge: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_showGroupBadge: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_shownBadges: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_shownGroupBadges: (a: number, b: number, c: number) => [number, number, number, number];
    readonly qxpclient_startCall: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_startCallWithWaitingRoom: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_startLive: (a: number, b: number) => any;
    readonly qxpclient_stopLive: (a: number) => [number, number];
    readonly qxpclient_storeRepairs: (a: number) => [number, number, number];
    readonly qxpclient_syncCall: (a: number, b: number) => any;
    readonly qxpclient_syncFeed: (a: number, b: number) => any;
    readonly qxpclient_takeEvents: (a: number) => [number, number, number];
    readonly qxpclient_threadMessages: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly qxpclient_toggleReaction: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => any;
    readonly qxpclient_transferStep: (a: number) => any;
    readonly qxpclient_typing: (a: number, b: number, c: number) => any;
    readonly qxpclient_unbanGroupMembers: (a: number, b: number, c: number, d: any) => any;
    readonly qxpclient_unblock: (a: number, b: number, c: number) => [number, number];
    readonly qxpclient_unfollowChannel: (a: number, b: number, c: number) => any;
    readonly qxpclient_unpinMessage: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly qxpclient_unreadCounts: (a: number) => [number, number, number];
    readonly qxpclient_verifyQr: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly qxpclient_voiceHello: (a: number) => [number, number];
    readonly qxpclient_votePoll: (a: number, b: number, c: number, d: number, e: number, f: number) => any;
    readonly qxpclient_waitFeed: (a: number, b: number, c: number, d: number, e: any) => any;
    readonly qxpclient_watchCall: (a: number, b: number, c: number) => any;
    readonly qxpclient_wipeMediaCache: (a: number) => void;
    readonly reconnectDelay: (a: number) => number;
    readonly recoveryWordsValid: (a: number, b: number) => number;
    readonly stripMetadata: (a: number, b: number) => [number, number, number, number];
    readonly typingShowMs: () => number;
    readonly voiceFrames: (a: number, b: number) => [number, number, number];
    readonly wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined_______true_: (a: number, b: number, c: any, d: any) => void;
    readonly wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue__core_37ee0ce0c4cd57d5___result__Result_____wasm_bindgen_ace4bba24f04f00f___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true_: (a: number, b: number, c: any) => void;
    readonly wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true__292: (a: number, b: number, c: any) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_destroy_closure: (a: number, b: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
