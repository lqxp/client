/** One request of every operation, each with all its optional fields, and the decoder as the tests of its arguments use it. Test only. */
import { accountId, callId, contactKeyId, conversationId, decodeRequest, isEmoji, mediaId, messageId } from "../decode";
import type { Emoji, Op, Operations } from "../protocol";

const CONTACT = conversationId("contact_1");
const OTHER_CONTACT = conversationId("contact_2");
const GROUP = conversationId("group_1");
const MESSAGE = messageId("message_1");
const OTHER_MESSAGE = messageId("message_2");
const MEMBER = contactKeyId("k".repeat(43));
const MEDIA = mediaId("media_1");
const CALL = callId("c".repeat(43));
const ACCOUNT = accountId("0123456789abcdef0123456789abcdef");
const CHANNEL = "A".repeat(43);
const IMAGE = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

function emoji(value: string): Emoji {
  if (!isEmoji(value)) throw new Error("not an RGI emoji");
  return value;
}

const THUMBS_UP = emoji("👍");

export const EXAMPLES: { [K in Op]: Operations[K]["args"] } = {
  init: {
    config: {
      guichetUrl: "wss://guichet.example",
      posteRpcUrl: "wss://poste.example/rpc",
      posteFeedUrl: "wss://poste.example/feed",
      vitrineUrl: "https://vitrine.example",
      guichetStatic: "AA==",
      posteStatic: "AA==",
      checkpointKey: "AA==",
      logKey: "AA==",
      issuer: "guichet.example",
      origin: "poste.example",
      feedId: 7,
      inviteBase: "https://app.example/#/join?invite=",
      witnesses: ["AA=="],
      witnessThreshold: 1,
      decoyLabels: 3,
      gapAlarmMs: 600_000,
      maxWatchLabels: 4096
    },
    signedConfig: new Uint8Array([1, 2, 3])
  },
  snapshot: {},
  "account.register": { login: "alice", password: "secret", displayName: "Alice", invite: new Uint8Array(32) },
  "account.login": { login: "alice", password: "secret" },
  "account.logout": {},
  "account.changePassword": { current: "old", next: "new" },
  "account.delete": { password: "secret" },
  "recovery.generate": {},
  "recovery.replace": {},
  "recovery.confirm": { password: "secret", answers: ["abandon", "ability", "able"] },
  "recovery.changeSeen": {},
  "recovery.check": { words: "abandon ability able" },
  "recovery.login": { login: "alice", words: "abandon ability able", newPassword: "new" },
  "invites.create": {},
  "invites.accept": { link: "https://app.example/#/join?invite=AAAAAAAAAAAAAAAAAAAA" },
  "invites.createCode": {},
  "invites.acceptCode": { code: "0A1C-XY29" },
  "backup.now": {},
  "backup.restore": { words: "abandon ability able" },
  "conversations.page": { contact: CONTACT, before: MESSAGE, limit: 50 },
  "conversations.thread": { contact: CONTACT, root: MESSAGE },
  "conversations.send": {
    contact: CONTACT,
    content: { type: "text", body: "hello", format: "markdown", replyTo: MESSAGE, mentions: [MEMBER], everyone: true },
    silent: true
  },
  "conversations.toggleReaction": { contact: CONTACT, target: MESSAGE, emoji: THUMBS_UP },
  "emoji.prefs": { use: THUMBS_UP, tone: 3, clear: true },
  "conversations.editHistory": { contact: CONTACT, message: MESSAGE },
  "conversations.selfUpdate": { contact: CONTACT },
  "conversations.markRead": { contact: CONTACT, upTo: MESSAGE },
  "chatFlags.set": { contact: CONTACT, flags: { pinned: true, archived: true, markedUnread: true, nickname: "Bobby" } },
  "chatFlags.markRead": { contact: CONTACT },
  "chatFlags.clearHistory": { contact: CONTACT },
  "attachments.send": { contact: CONTACT, draft: { kind: "file", mime: "application/pdf", name: "report.pdf", bytes: new Uint8Array([1, 2, 3]) } },
  "attachments.state": { message: MESSAGE },
  "attachments.fetch": { message: MESSAGE, part: "thumbnail" },
  "attachments.cancel": { message: MESSAGE },
  "attachments.open": { media: MEDIA, pieces: 2 },
  "attachments.voice": { media: MEDIA, pieces: 2 },
  "media.usage": {},
  "media.wipe": {},
  "media.shared": { conversation: CONTACT, kind: "files", before: MESSAGE, limit: 100 },
  "contacts.rotateKey": { contact: CONTACT },
  "conversations.deleteForEveryone": { contact: CONTACT, target: MESSAGE },
  "profile.avatar": {},
  "profile.setAvatar": { image: IMAGE },
  "profile.contactAvatar": { contact: CONTACT },
  "profile.banner": {},
  "profile.setBanner": { image: IMAGE },
  "profile.contactBanner": { contact: CONTACT },
  "settings.get": {},
  "settings.set": {
    settings: { profile: "maximum", typing: false, readReceipts: true, defaultTimer: "day1", autoDownload: "never", notify: "off", voiceBitrate: "kbps24" }
  },
  "settings.applyProfile": { profile: "maximum" },
  "settings.setDevice": { device: { notificationsEnabled: true, mediaCacheMb: 500, doNotDisturbUntilMs: 1_800_000_000_000 } },
  "settings.conversation": { contact: CONTACT },
  "settings.setConversation": { contact: CONTACT, settings: { typing: false, mutedUntilMs: 1_800_000_000_000, profile: "nameOnly", notifyDetail: "senderAndText" } },
  "channel.posts": { before: 9, limit: 50, channel: CHANNEL },
  "channel.status": { channel: CHANNEL },
  "channel.open": { channel: CHANNEL },
  "channel.close": {},
  "channel.acknowledgeSplitView": { channel: CHANNEL },
  "channel.followed": {},
  "channel.follow": { link: "https://app.example/#/channel?id=abc" },
  "channel.unfollow": { channel: CHANNEL },
  "channel.create": { name: "News", description: "Announcements", listed: true },
  "channel.link": { channel: CHANNEL },
  "channel.role": { channel: CHANNEL },
  "channel.post": { channel: CHANNEL, text: "hello", replyTo: 4 },
  "channel.retract": { channel: CHANNEL, index: 4 },
  "channel.moderatorKey": { channel: CHANNEL },
  "channel.moderators": { channel: CHANNEL },
  "channel.addModerator": { channel: CHANNEL, key: "moderator-key", name: "Bob" },
  "channel.revokeModerator": { channel: CHANNEL, moderator: "moderator-key" },
  "channel.exportRootKey": { channel: CHANNEL, passphrase: "a long passphrase" },
  "contacts.safetyNumber": { contact: CONTACT },
  "contacts.setVerified": { contact: CONTACT, key: MEMBER },
  "contacts.confirmKey": { contact: CONTACT, key: MEMBER },
  "contacts.checkFailed": { contact: CONTACT, key: MEMBER },
  "contacts.safety": { contact: CONTACT },
  "contacts.verifyQr": { contact: CONTACT, scanned: "QXSN:AQ" },
  "contacts.block": { contact: CONTACT },
  "contacts.unblock": { contact: CONTACT },
  "contacts.remove": { contact: CONTACT },
  "contacts.decodeQr": { text: "QXSN:AQ" },
  "contacts.badges": { contact: CONTACT },
  "contacts.setBadge": { contact: CONTACT, badge: "early", shown: true },
  "conversations.setOpen": { contact: CONTACT },
  "conversations.typing": { contact: CONTACT },
  "release.check": { version: "1.2.3", manifestSha256: "a".repeat(64) },
  diagnostics: {},
  "feed.reconnect": { reason: "visibility" },
  "feed.acknowledgeSplitView": {},
  "vault.unlockPassphrase": { passphrase: "secret" },
  "vault.unlockWebAuthn": { secret: new Uint8Array(32).fill(1) },
  "vault.lock": {},
  "vault.readable": {},
  "vault.setPassphrase": { passphrase: "secret", current: null },
  "vault.setWebAuthn": { credentialId: new Uint8Array([1, 2]), prfSalt: new Uint8Array(32).fill(2), secret: new Uint8Array(32).fill(3), current: { kind: "passphrase", passphrase: "secret" } },
  "vault.removeProtection": { kind: "webauthn", current: null },
  "vault.setAutoLock": { minutes: 15 },
  "vault.setMaxFailures": { max: 10 },
  "accounts.switch": { account: ACCOUNT },
  "accounts.add": {},
  "calls.start": { contact: CONTACT, media: { audio: true, video: true } },
  "calls.accept": { call: CALL },
  "calls.decline": { call: CALL },
  "calls.hangUp": { call: CALL },
  "calls.openMedia": {},
  "calls.offer": { sdp: "v=0\r\n" },
  "calls.setMedia": { media: { microphone: true, camera: true, screen: true, deafened: false } },
  "calls.setTier": { tier: 1000 },
  "groups.prepare": {},
  "admin.connect": { url: "https://admin.example", key: "admin-key" },
  "admin.accountBadges": { login: "alice" },
  "admin.grant": { login: "alice", badge: "early" },
  "admin.revoke": { login: "alice", badge: "early" },
  "groups.create": { name: "Hikers", kind: "community" },
  "groups.join": { link: "https://app.example/#/join?group=abc", name: "Alice" },
  "groups.preview": { link: "https://app.example/#/join?group=abc" },
  "groups.invite": { group: GROUP, uses: 3, approval: true, days: 7 },
  "groups.detail": { group: GROUP },
  "groups.image": { group: GROUP },
  "groups.change": {
    group: GROUP,
    change: { kind: "policy", change: { join: "approval", locked: true, slowModeSeconds: 30, memberCap: 100, callsEnabled: true, callsAdminsOnly: false } }
  },
  "polls.create": { group: GROUP, poll: { question: "Where?", options: ["Here", "There"], multi: true, closesAtDay: 20_000 } },
  "polls.vote": { group: GROUP, poll: MESSAGE, choices: 3 },
  "polls.close": { group: GROUP, poll: MESSAGE },
  "polls.view": { group: GROUP, poll: MESSAGE },
  "profile.get": {},
  "profile.set": {
    profile: {
      displayName: "Alice",
      bio: "Hiking and photography",
      pronouns: "she/her",
      accent: 0x12abef,
      status: { kind: "doNotDisturb", text: "Outside", expiresAtMs: 1_800_000_000_000 },
      blocks: [{ kind: "links", links: [{ url: "https://alice.example", name: "Site" }, { url: "https://photos.example" }] }, { kind: "timeZone", zone: "Europe/Paris" }]
    }
  },
  "profile.contact": { contact: CONTACT },
  "calls.frameCounts": {},
  "calls.statement": { message: new Uint8Array([0, 0, 0, 1, 2, 3]) },
  "calls.slotOwner": { slot: 2, owner: 7 },
  "calls.startWaiting": { contact: GROUP, media: { audio: true, video: true } },
  "calls.hostView": { call: CALL },
  "calls.connect": { call: CALL },
  "calls.joinRequest": { call: CALL },
  "calls.admit": { call: CALL, member: MEMBER },
  "calls.deny": { call: CALL, member: MEMBER },
  "calls.muteAll": { call: CALL },
  "calls.remove": { call: CALL, member: MEMBER },
  "conversations.forwardInfo": { message: MESSAGE },
  "conversations.forward": { message: MESSAGE, targets: [CONTACT, OTHER_CONTACT] },
  "pins.pin": { conversation: CONTACT, message: MESSAGE },
  "pins.unpin": { conversation: CONTACT, message: MESSAGE },
  "pins.list": { conversation: CONTACT },
  "saved.set": { conversation: CONTACT, message: MESSAGE, saved: true },
  "saved.list": {},
  "callLog.list": {},
  "callLog.delete": { call: CALL },
  "callLog.clear": {},
  "conversations.deleteLocal": { contact: CONTACT, messages: [MESSAGE, OTHER_MESSAGE] },
  "conversations.messageInfo": { contact: CONTACT, message: MESSAGE },
  "maintenance.now": {},
  "search.messages": { text: "hello", conversation: CONTACT, limit: 30, offset: 60 },
  "devices.list": {},
  "devices.revoke": { device: "device_1" },
  "devices.pairStart": { name: "Laptop" },
  "devices.pairCodes": {},
  "devices.pairChoose": { index: 2 },
  "devices.pairFinish": { name: "Laptop" },
  "devices.pairScan": { code: "ABCD-EFGH", name: "Phone" },
  "devices.pairCode": {},
  "devices.pairConfirm": {},
  "devices.pairJoined": { name: "Phone" },
  "calls.view": { call: CALL },
  "calls.screen": {},
  "calls.setScreenTier": { tier: 2500, fps: 60 },
  "calls.selfView": {},
  "calls.setSelfView": { view: { hidden: true, corner: "bottomEnd" } },
  "devices.imported": { contact: CONTACT },
  "groups.memberSafety": { group: GROUP, member: MEMBER },
  "groups.setVerified": { group: GROUP, member: MEMBER, verified: true },
  "groups.shownBadges": { group: GROUP },
  "groups.setBadge": { group: GROUP, badge: "early", shown: true }
};

/** Decodes a request that names the account shown (none), and answers with the rest of it: what these tests are about. */
export function decodeShown(value: unknown) {
  const given = typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
  const req = decodeRequest(typeof value === "object" && value !== null && !Array.isArray(value) ? { account: null, onScreen: null, ...value } : value);
  if (!req || !("account" in req) || "account" in given) return req;
  const { account, ...rest } = req;
  if (account !== null) throw new Error("another account than the one named");
  if (!("onScreen" in rest)) return rest;
  const { onScreen, ...bare } = rest;
  if (onScreen !== null) throw new Error("another chat than the one named");
  return bare;
}
