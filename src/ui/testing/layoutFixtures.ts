/** What the core answers to LayoutShots.vue: people, two groups, calls and messages. Development only. */
import type { CallLogEntry, ContactView, GroupDetail, GroupMemberView, GroupRole, GroupView, MessageView, SharedMediaItem, Snapshot } from "@/qxp2/protocol";
import { callId, contactKeyId, conversationId, inviteId, messageId } from "@/qxp2/decode";
import { NEVER, refuse, settingsAnswers, type Handlers } from "./fakeWorker";

export interface LayoutShot {
  /** Pressed in turn once the app is drawn. */
  readonly open?: readonly string[];
  /** The people, calls and groups there are: all, or none. */
  readonly empty?: boolean;
  /** Long names. */
  readonly long?: boolean;
  /** Our role in the first group. */
  readonly role?: GroupRole | null;
  /** The core answers no reading (`wait`), refuses each change (`refuse`) or every one after the first (`tired`). */
  readonly core?: "wait" | "refuse" | "tired";
  /** The key of this person changed. */
  readonly alarm?: string;
  /** Two hundred people in the first group. */
  readonly crowd?: boolean;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Noon today or later, so that "an hour ago" stays today. */
const now = Date.now();
const at = (days: number, hour: number, minute: number): number => {
  const day = new Date(now - days * DAY);
  return Math.min(now - MINUTE, new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime());
};
const id = (n: number, size: number): string => String.fromCharCode(65 + (n % 26), 65 + Math.floor(n / 26)) + "A".repeat(size - 2);
const chat = (n: number) => conversationId(`c-${n}`);
const key = (n: number) => contactKeyId(id(n, 43));

const NAMES = ["Ana Morel", "Léo Martin", "Sofia Kowalska", "Noah Weber", "Ivan Petrov", "Lucía Ortega", "Gwenn Tanguy", "Soazig Morvan"];
const LONG = ["Maëlys-Rozenn Le Gall de Kerhervé", "LeVraiKorriganDuFinistèreNordEtDuSud", "Bureau de l’association des parents d’élèves"];
export const GROUP = conversationId("g-1");
const GROUP_2 = conversationId("g-2");

const names = (shot: LayoutShot): string[] => (shot.long ? [...LONG, ...NAMES.slice(3)] : NAMES);

const people = (shot: LayoutShot): ContactView[] =>
  shot.empty ? [] : names(shot).map((displayName, n) => ({ conversation: chat(n), displayName, verified: n % 2 === 0 && displayName !== shot.alarm, blocked: n === 4, state: "active", keyChanged: displayName === shot.alarm, keyChangedMs: undefined, checkFailed: false, createdMs: at(20 + n, 9, 0) }));

const groups = (shot: LayoutShot): GroupView[] => {
  const base = { kind: "community", timer: "off", members: shot.crowd ? 200 : 6, devices: 8, epoch: 12, removed: false, locked: false, slowModeS: 0 } as const;
  const role = shot.role === undefined ? "owner" : shot.role;
  return shot.empty ? [] : [{ ...base, conversation: GROUP, name: shot.long ? "Le grand week-end des anciens de la fanfare" : "LAN in Brest", ...(role ? { ownRole: role } : {}) }, { ...base, conversation: GROUP_2, name: "Saturday ride", members: 3 }];
};

const voice = { audio: true, video: false, screen: false };
const video = { audio: true, video: true, screen: false };
function callLog(): CallLogEntry[] {
  const rows: [number, "incoming" | "outgoing", typeof voice, CallLogEntry["end"]["reason"], number, number, Partial<CallLogEntry>?][] = [
    [0, "incoming", video, "cancelled", at(0, 14, 12), 0, { missed: true }],
    [1, "outgoing", voice, "hungUp", at(0, 11, 30), 754_000],
    [2, "incoming", voice, "remoteHungUp", at(0, 9, 5), 61_000, { expiresMs: now + HOUR }],
    [3, "incoming", video, "remoteHungUp", at(1, 21, 48), 3_725_000],
    [0, "outgoing", voice, "hungUp", at(1, 19, 20), 258_000],
    [5, "incoming", voice, "cancelled", at(1, 18, 2), 0, { missed: true }],
    [6, "outgoing", voice, "noAnswer", at(1, 12, 15), 0],
    [4, "incoming", voice, "declined", at(3, 20, 31), 0],
    [0, "incoming", video, "hungUp", at(4, 21, 5), 905_000],
    [7, "incoming", voice, "answeredElsewhere", at(5, 10, 9), 0],
    [0, "outgoing", voice, "noAnswer", at(14, 20, 11), 0],
  ];
  const calls: CallLogEntry[] = rows.map(([who, direction, media, reason, startedMs, durationMs, more], n) => ({ id: callId(id(n, 43)), conversation: chat(who), direction, media, end: { reason } as CallLogEntry["end"], startedMs, answered: durationMs > 0, durationMs, missed: false, ...more }));
  return [...calls, { id: callId(id(20, 43)), conversation: GROUP, direction: "incoming" as const, media: voice, end: { reason: "hungUp" } as CallLogEntry["end"], startedMs: at(15, 18, 0), answered: true, durationMs: 1_500_000, missed: false }].sort((a, b) => b.startedMs - a.startedMs);
}

const WORDS = ["Did you see the new version?", "It is really clean", "yes", "when do you send it?", "tonight, around eight", "we need one more power strip"];
function thread(conversation: MessageView["conversation"], from: number, count = 14): MessageView[] {
  return Array.from({ length: count }, (_, n): MessageView => ({
    id: messageId(id(from + n, 22)), conversation, author: n % 3 === 2 ? "me" : { peer: { leaf: 1 + (n % 4), contactKey: key(1 + (n % 4)) } },
    content: { type: "text", body: WORDS[n % WORDS.length] ?? "" }, sentAtMs: at(0, 8, 0) - (count - n) * 9 * MINUTE,
    status: "read", delivery: { state: "included", seq: undefined }, edited: false, reactions: [], pinned: false, saved: false, threadReplies: 0,
  }));
}

function detail(shot: LayoutShot): GroupDetail {
  const role = shot.role === undefined ? "owner" : shot.role;
  const member = (n: number, displayName: string, more: Partial<GroupMemberView> = {}): GroupMemberView => ({ member: key(n), displayName, devices: 1, leaves: [n], me: false, verified: false, ...more });
  const list = names(shot);
  return {
    members: [
      member(0, "Mia", { me: true, ...(role ? { role } : {}) }),
      member(1, list[0] ?? "", { role: role === "owner" ? "admin" : "owner", verified: true }),
      member(2, list[1] ?? "", { role: "moderator" }),
      member(3, list[2] ?? "", { mutedUntilMs: now + HOUR }),
      member(4, list[3] ?? ""),
      member(5, list[5] ?? "", { verified: true }),
      ...(shot.crowd ? Array.from({ length: 194 }, (_, n) => member(10 + n, `Guest ${n + 1}`)) : []),
    ],
    policy: { kind: "community", join: "approval", locked: false, slowModeSeconds: 0, memberCap: 250, timer: "week1", bans: 1, callsEnabled: true, callsAdminsOnly: false } as unknown as GroupDetail["policy"],
    requests: role ? [{ request: "r1", displayName: "Nolwenn Caradec", invite: inviteId(id(1, 22)) }, { request: "r2", displayName: "Yann Le Bihan", invite: inviteId(id(1, 22)) }] : [],
    links: role ? [{ invite: inviteId(id(1, 22)), uses: 25, used: 4, approval: true, expiresDay: Math.floor(now / DAY) + 5 }] : [],
    about: { description: "One night, one room, everybody brings a cable.", image: null, hasImage: false, mayEdit: role === "owner" || role === "admin" },
    bans: [key(9)],
    log: [{ atMs: at(1, 18, 0), actor: key(0), action: { banned: { member: key(9) } } }, { atMs: at(2, 9, 0), actor: key(1), action: "settingsChanged" }],
    names: [[key(9), "Someone Else"]],
    badges: [],
    fingerprint: { words: ["harbor", "velvet", "copper", "window", "marble", "sailor"], epoch: 12 },
  };
}

export function layoutSnapshot(shot: LayoutShot): Snapshot {
  return {
    loggedIn: true, login: "Mia", fingerprint: null, contacts: people(shot), pending: 0, feed: { initialized: true, epoch: 1, firstSeq: 0, treeSize: 1 }, badges: [], recoveryRequired: false, backupEnabled: true,
    configSeq: null, configOutdated: false, feedSplitView: false, channel: null, unread: [], chatFlags: [], groups: groups(shot),
    vault: { account: null, locked: false, unreadable: null, refused: null, repairs: { repaired: 0, lostMessages: 0, unreadablePages: 0 }, passphrase: false, webauthn: null, autoLockMinutes: null, maxFailures: null, failures: 0, accounts: [] },
  };
}

export function layoutAnswers(shot: LayoutShot): Handlers {
  let log = shot.empty ? [] : callLog();
  let info = detail(shot);
  let prefs: { recent: string[]; tone: number } = { recent: ["😂", "👍", "❤️", "🎮", "🔥"], tone: 0 };
  const all = [...thread(chat(0), 0), ...thread(GROUP, 30, 40)];
  /** The files, links and photos of Ana's chat and of the first group. */
  const shelf = (conversation: string, kind: string): SharedMediaItem[] => {
    const base = all.filter((m) => m.conversation === conversation).slice(0, 5).reverse();
    if (kind === "links") return base.slice(0, 2).map((m, n) => ({ message: { ...m, content: { type: "text", body: "https://example.org/plan" } }, links: n ? ["https://example.org/plan", "https://example.org/map"] : ["https://example.org/a/long/address/that/does/not/end/on/one/line/of/the/list"] }));
    const file = { files: "file", media: "image", voice: "voice" }[kind] as "file" | "image" | "voice";
    return base.map((m, n) => ({ message: { ...m, sentAtMs: m.sentAtMs - n * 12 * DAY, content: { type: "attachment", kind: file, size: 640_000 + n * 900_000, expiresMs: now + 90 * DAY, hasThumbnail: false, ...(file === "file" ? { name: `room-plan-${n + 1}.pdf` } : {}), ...(file === "voice" ? { durationMs: 7_000 + n * 60_000 } : {}) } }, links: [] }));
  };
  const change = (what: { kind: string; request?: string; member?: string; invite?: string; description?: string; change?: Partial<GroupDetail["policy"]> }): unknown => {
    if (shot.core === "refuse" || (shot.core === "tired" && sent.length > 1)) return refuse("unauthorized");
    if (what.kind === "decide") info = { ...info, requests: info.requests.filter((r) => r.request !== what.request) };
    if (what.kind === "remove" || what.kind === "ban") info = { ...info, members: info.members.filter((m) => m.member !== what.member) };
    if (what.kind === "revokeLink") info = { ...info, links: info.links.filter((l) => l.invite !== what.invite) };
    if (what.kind === "policy") info = { ...info, policy: { ...info.policy, ...what.change } };
    if (what.kind === "description") info = { ...info, about: { ...info.about, description: what.description ?? null } };
    return layoutSnapshot(shot);
  };
  const sent: unknown[] = [];
  Reflect.set(window, "coreChanges", sent);
  return {
    ...settingsAnswers(),
    snapshot: layoutSnapshot(shot),
    "callLog.list": () => (shot.core === "wait" ? NEVER : log),
    "callLog.delete": ({ call }: { call: string }) => void (log = log.filter((e) => e.id !== call)),
    "callLog.clear": () => void (log = []),
    "conversations.page": ({ contact, before }: { contact: string; before: string | null }) => (before ? [] : all.filter((m) => m.conversation === contact)),
    "conversations.setOpen": true,
    "conversations.typing": true,
    "conversations.markRead": layoutSnapshot(shot),
    "settings.conversation": { typing: true },
    "groups.detail": () => (shot.core === "wait" ? NEVER : structuredClone(info)),
    "groups.change": (request: { change: { kind: string } }) => (sent.push(request.change), change(request.change)),
    "groups.invite": () => (shot.core === "refuse" ? refuse("unauthorized") : "https://chat.example/#/join?group=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"),
    "groups.shownBadges": [],
    "groups.prepare": null,
    "groups.create": () => (shot.core === "wait" ? NEVER : shot.core === "refuse" ? refuse("network") : GROUP),
    "pins.list": [],
    "saved.list": [],
    "media.shared": ({ conversation, kind }: { conversation: string; kind: string }) => ({ items: shelf(conversation, kind) }),
    "search.messages": ({ text, conversation, offset }: { text: string; conversation: string | null; offset: number }) => (shot.core === "wait" ? NEVER : shot.core === "refuse" ? refuse("internal") : { messages: offset ? [] : all.filter((m) => (!conversation || m.conversation === conversation) && m.content.type === "text" && m.content.body.toLowerCase().includes(text.toLowerCase())) }),
    "emoji.prefs": ({ use, tone }: { use: string | null; tone: number | null }) => (prefs = { recent: use ? [use, ...prefs.recent.filter((e) => e !== use)] : prefs.recent, tone: tone ?? prefs.tone }),
    "calls.selfView": { hidden: false, mirror: true },
  };
}

const CHAT_GROUP = "#conversation-g-1";
const GROUP_PAGE = [CHAT_GROUP, "[data-group-header] .conversation-header__info"];
const CALLS = "[data-place=calls]";
const PEOPLE = "[data-place=people]";
export const LAYOUT_SHOTS = {
  "app-chats": {},
  "app-calls": { open: [CALLS] },
  "app-calls-empty": { open: [CALLS], empty: true },
  "app-calls-long": { open: [CALLS], long: true },
  "app-calls-wait": { open: [CALLS], core: "wait" },
  "callhist-empty": { open: [CALLS], empty: true },
  "callhist-list": { open: [CALLS] },
  "callhist-missed": { open: [CALLS, "[data-call-open]", "[data-call-with=missed] button"] },
  "callhist-timer": { open: [CALLS, "li:nth-child(3) > [data-call-open]", "[data-call-with] button"] },
  "callhist-clear": { open: [CALLS, "[data-call-history-clear]"] },
  "app-people": { open: [PEOPLE] },
  "app-people-alarm": { open: [PEOPLE], alarm: "Ana Morel" },
  "app-calls-alarm": { open: [CALLS], alarm: "Ana Morel" },
  "app-people-empty": { open: [PEOPLE], empty: true },
  "app-people-long": { open: [PEOPLE], long: true },
  "app-emoji": { open: ["#conversation-c-0", ".composer [aria-haspopup=dialog]"] },
  "app-group-chat": { open: [CHAT_GROUP] },
  "app-chats-wait": { core: "wait" },
  "app-chats-refuse": { core: "refuse" },
  "app-group": { open: GROUP_PAGE },
  "app-group-member": { open: GROUP_PAGE, role: null },
  "app-group-long": { open: GROUP_PAGE, long: true },
  "app-group-wait": { open: GROUP_PAGE, core: "wait" },
  "app-group-tired": { open: GROUP_PAGE, core: "tired" },
  "app-group-crowd": { open: GROUP_PAGE, crowd: true },
  "app-group-refuse": { open: GROUP_PAGE, core: "refuse" },
} satisfies Record<string, LayoutShot>;
