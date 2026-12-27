/**
 * Data for the development-only screenshot route `/screens/:name`: each
 * screen is a presentational component and the typed props it is shown
 * with. scripts/shoot-screens.mjs photographs them; nothing here reaches a
 * release build.
 */
import { defineAsyncComponent, h, type VNode } from "vue";
import { APPEARANCE_DEFAULTS, TEXT_SIZES, type AccentName, type Appearance, type MessageLayout, type ThemeMode } from "@/shell/theme";
import { ACCENT_SEEDS } from "@/design/accents.generated";
import type { PageId } from "@/features/settings/sections";
import type { AdminTab, BadgeCard, SettingsHomeView } from "@/features/settings/types";
import {
  barChart, call, campaign, check, darkMode, description, draw, group, lightMode, mic,
  notifications, palette, person, photoCamera, photoLibrary, schedule, workspacePremium,
} from "@/ui/icons/symbols";
import { chat as chatsPlace, home as kerPlace, people as peoplePlace, settings as settingsPlace } from "@/ui/icons/symbols";
import type { CardOption, ChoiceOption, ListTone, NavItem, SwatchOption } from "@/ui/m3/types";
import type { SymbolPaths } from "@/ui/icons/symbols";
import type { FrameText, Me } from "@/shell/appFrame";
import type { AttachmentView, ComposerContext, ConversationSummary, HeaderTrust, MemberView, MenuAction, MessageView, TimelineEvent, TrayItem } from "@/features/chat/types";
import type { ProfileView } from "@/features/profile/types";
import type { ProfileBlocks } from "@/features/profile/blocks";

import ProfilePileMock from "./ProfilePileMock.vue";
import type { ChatListShot } from "./ChatListShots.vue";
import type { CallPerson } from "@/features/calls/types";
import type { CallUiState } from "@/features/calls/callStore";
import { contactKeyId } from "@/qxp2/decode";
import type { ConnectedApp, OAuthAccount, OAuthApp } from "@/features/oauth/types";
import type { AddedBot, BotCard, BotCredentials, BotDraft, BotPlace, BotSummary } from "@/features/bots/types";
import type { AppBot, DevApp } from "@/features/devportal/types";
import { pileFixture } from "./pileFixtures";
import { actsScreens } from "./actsFixtures";
import { ARRIVAL_SCREENS } from "./arrivalFixtures";
import { LAYOUT_SHOTS, type LayoutShot } from "./layoutFixtures";

export interface SettingsSection {
  readonly id: string;
  readonly label: string;
  readonly icon: SymbolPaths;
  readonly tone: ListTone;
  readonly trailing?: string;
}

export interface SettingsFixture {
  readonly frame: ShellFixture;
  readonly home: SettingsHomeView;
  readonly page: PageId;
  readonly subject?: string;
  readonly appearance: Appearance;
  readonly badges: readonly BadgeCard[];
  readonly adminTab?: AdminTab;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: "chats", label: "Chats", icon: chatsPlace, badge: 3 },
  { id: "channels", label: "Kêr", icon: kerPlace },
  { id: "calls", label: "Calls", icon: call },
  { id: "people", label: "People", icon: peoplePlace },
  { id: "settings", label: "Settings", icon: settingsPlace, end: true },
];

/** Choice controls shown on the primitives sheet. */
export const CHOICES = {
  navLabel: "Main",
  navItems: NAV_ITEMS,
  value: { ...APPEARANCE_DEFAULTS },
  pane: {
    layoutLabel: "Message layout",
    layouts: [
      { value: "bubbles", label: "Bubbles" },
      { value: "lines", label: "Lines" },
    ] satisfies CardOption<MessageLayout>[],
    sample: { incoming: "Are we still on for 6?", outgoing: "Yes, see you there" },
    themeLabel: "Theme",
    themes: [
      { value: "system", label: "System", icon: check },
      { value: "light", label: "Light", icon: lightMode },
      { value: "dark", label: "Dark", icon: darkMode },
      { value: "time", label: "By time", icon: schedule },
    ] satisfies ChoiceOption<ThemeMode>[],
    accentLabel: "Accent colour",
    accents: (["blue", "graphite", "emerald", "rose", "amber"] as const).map((value) => ({ value, label: value[0]?.toUpperCase() + value.slice(1), color: ACCENT_SEEDS[value] ?? "" })) satisfies SwatchOption<AccentName>[],
    textSizeLabel: "Text size",
    textSizes: TEXT_SIZES,
    motionTitle: "Expressive motion",
    motionDetail: "Springy shapes and transitions. Off keeps motion short and calm.",
    languageLabel: "Language",
    languageValue: "English",
  },
};
export type ChoicesFixture = typeof CHOICES;

/** The first settings group, for the primitives sheet. */
export const SECTION_ROWS: readonly SettingsSection[] = [
  { id: "profile", label: "Profile", icon: person, tone: "primary" },
  { id: "badges", label: "Badges", icon: workspacePremium, tone: "tertiary", trailing: "5" },
  { id: "appearance", label: "Appearance", icon: palette, tone: "secondary" },
  { id: "notifications", label: "Notifications", icon: notifications, tone: "warning" },
];

export interface ShellFixture {
  readonly items: readonly NavItem[];
  readonly barItems: readonly NavItem[];
  readonly text: FrameText;
  readonly title: string;
  readonly rows: readonly { readonly name: string; readonly preview: string; readonly icon: SymbolPaths }[];
  readonly placeholder: string;
  readonly detailLabel: string;
}

const SHELL_TEXT: FrameText = { nav: "Main", newChat: "New chat", newChannel: "New channel" };

export const MY_PICTURE: Me = { name: "Mia", src: "", accent: "amber", status: "online" };

/** The frame alone: rail or bar, the list pane and the placeholder detail. */
export const SHELL: ShellFixture = {
  items: NAV_ITEMS,
  barItems: NAV_ITEMS.filter((item) => item.id !== "people"),
  text: SHELL_TEXT,
  title: "Chats",
  rows: [
    { name: "Ana Morel", preview: "You: Sending the slides tonight", icon: person },
    { name: "Design team", preview: "Ben: @Mia can you check the call layout?", icon: group },
    { name: "QxChat news", preview: "Server 0.9 is out: calls with screen sharing", icon: campaign },
    { name: "Noah Weber", preview: "You: See you at 6", icon: person },
  ],
  placeholder: "Choose a conversation.",
  detailLabel: "Details",
};

/** In a call: the green pill on the rail, the strip on a phone. */

const SETTINGS_HOME: SettingsHomeView = {
  name: "Mia Laurent",
  handle: "@mia",
  avatar: null,
  connected: true,
  badges: ["staff", "early", "bug_hunter", "seniority", "contributor"],
  devices: 3,
  checkup: { done: 3, total: 5, next: "backup" },
  developer: false,
  admin: 3,
};

const SETTINGS_FRAME: ShellFixture = { ...SHELL, title: "Settings" };

/** Settings with the Appearance pane (phones show the list). */
export const SETTINGS: SettingsFixture = {
  frame: SETTINGS_FRAME,
  home: SETTINGS_HOME,
  page: "appearance",
  appearance: { ...APPEARANCE_DEFAULTS },
  badges: [],
};

/** Settings → Badges: every badge of the set and its state. */
export const BADGES: SettingsFixture = {
  ...SETTINGS,
  page: "badges",
  badges: [
    { id: "staff", state: "shown", shownIn: 4 },
    { id: "seniority", state: "automatic", shownIn: 0 },
    { id: "mod", state: "notHeld", shownIn: 0 },
    { id: "system", state: "reserved", shownIn: 0 },
    { id: "early", state: "shown", shownIn: 2 },
    { id: "bug_hunter", state: "hidden", shownIn: 0 },
    { id: "contributor", state: "hidden", shownIn: 0 },
    { id: "bug_hunter_lvl_2", state: "notHeld", shownIn: 0 },
    { id: "artist", state: "notHeld", shownIn: 0 },
    { id: "vip", state: "notHeld", shownIn: 0 },
  ],
};

/** A section page: blocks, facts and the rows not in this version yet. */
export const SETTINGS_PRIVACY: SettingsFixture = { ...SETTINGS, page: "privacy", subject: "lock" };
export const SETTINGS_BACKUPS: SettingsFixture = { ...SETTINGS, page: "devices", subject: "words" };
export const SETTINGS_PROFILE: SettingsFixture = { ...SETTINGS, page: "profile" };
export const ADMIN: SettingsFixture = { ...SETTINGS, page: "admin" };
export const ADMIN_ACCESS: SettingsFixture = { ...ADMIN, adminTab: "access" };
export const ADMIN_REPORTS: SettingsFixture = { ...ADMIN, adminTab: "reports" };
export const ADMIN_AUDIT: SettingsFixture = { ...ADMIN, adminTab: "audit" };
export const ADMIN_BADGES: SettingsFixture = { ...ADMIN, adminTab: "badges" };

export interface ChatsFixture {
  readonly frame: ShellFixture;
  readonly conversations: readonly ConversationSummary[];
  readonly activeId: string | null;
  readonly network: "online" | "waiting" | "reconnecting";
  readonly loading: boolean;
  readonly rowActions: readonly MenuAction[];
  /** The open conversation; null shows the placeholder. */
  readonly conversation: ConversationFixture | null;
  /** A profile card over the conversation. */
  readonly profile: ProfileView | null;
}

export interface ConversationFixture {
  readonly name: string;
  readonly accent: MemberView["accent"];
  readonly trust: HeaderTrust;
  readonly mode: string;
  readonly badges: readonly string[];
  readonly messages: readonly MessageView[];
  readonly events: readonly TimelineEvent[];
  readonly intro: string;
  readonly typing: string;
  readonly placeholder: string;
  readonly tray: readonly TrayItem[];
  readonly trayOpen: boolean;
  /** The message whose details sheet is open. */
  readonly info: MessageView | null;
  readonly group: boolean;
  /** "6 members". */
  readonly status?: string;
  readonly unread?: number;
  readonly checkLabel?: string;
  readonly draft?: string;
  readonly context?: ComposerContext | null;
  /** A page before the first message, loaded by the button at the top. */
  readonly older?: readonly MessageView[];
}

const MINUTE = 60_000;
const at = (hours: number, minutes: number, daysAgo = 0): number => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
};
const row = (id: string, title: string, accent: ConversationSummary["accent"], lastText: string, lastAtMs: number, more: Partial<ConversationSummary> = {}): ConversationSummary => ({
  id, title, avatarSrc: "", accent, state: "active", verified: false, lastText, lastUnsupported: false, lastAttachment: null, lastAtMs, unread: 0, ...more,
});

const ANA: MemberView = { id: "ana", displayName: "Ana Morel", avatarSrc: "", accent: "blue" };
const ME: MemberView = { id: "me", displayName: "Mia", avatarSrc: "", accent: "amber" };
const BEN: MemberView = { id: "ben", displayName: "Ben Okafor", avatarSrc: "", accent: "teal" };
const LEO: MemberView = { id: "leo", displayName: "Léo Martin", avatarSrc: "", accent: "green" };
const SOFIA: MemberView = { id: "sofia", displayName: "Sofia Kowalska", avatarSrc: "", accent: "rose" };
const IVAN: MemberView = { id: "ivan", displayName: "Ivan Petrov", avatarSrc: "", accent: "olive" };
const msg = (id: string, author: MemberView, sentAtMs: number, body: MessageView["body"], more: Partial<MessageView> = {}): MessageView => ({
  id, author, own: author === ME, body, sentAtMs, status: author === ME ? "included" : "received", edited: false, editable: author === ME, deletable: false,
  reactions: [], replyTo: null, threadReplies: 0, ...more,
});
const text = (value: string): MessageView["body"] => ({ kind: "text", text: value, format: "plain" });
/** A photo stand-in: a flat-toned coast at dusk (sky, sun, two hills, sea, a boat), small enough to inline. */
const PREJOIN_SHOT = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200"><rect width="300" height="200" fill="#f2c48d"/><rect y="70" width="300" height="40" fill="#eaa877"/><circle cx="212" cy="96" r="22" fill="#fbe3b6"/><path d="M0 120 L60 84 L118 112 L170 78 L240 118 L300 98 V200 H0Z" fill="#5d6b5a"/><path d="M0 138 L80 112 L150 134 L220 108 L300 130 V200 H0Z" fill="#3f4d42"/><rect y="150" width="300" height="50" fill="#35586f"/><rect x="40" y="160" width="220" height="3" fill="#4d7590"/><rect x="70" y="176" width="160" height="3" fill="#4d7590"/><path d="M118 152 h36 l-6 8 h-24z" fill="#22303a"/><rect x="134" y="132" width="2" height="20" fill="#22303a"/><path d="M136 134 l14 16 h-14z" fill="#f6efe4"/></svg>',
)}`;

const TRAY: readonly TrayItem[] = [
  { id: "photo", label: "Photo or video", icon: photoLibrary, group: "media" },
  { id: "camera", label: "Camera", icon: photoCamera, group: "media" },
  { id: "file", label: "File", icon: description, group: "files" },
  { id: "poll", label: "Poll", icon: barChart, group: "interactive" },
  { id: "whiteboard", label: "Whiteboard", icon: draw, group: "interactive" },
  { id: "record", label: "Hold to record", icon: mic, group: "voice" },
];

const ANA_CHAT: ConversationFixture = {
  name: "Ana Morel",
  accent: "blue",
  trust: "verified",
  mode: "1 week",
  badges: [],
  messages: [
    msg("m1", ANA, at(10, 57), text("Did you get a chance to look at the new call screens?")),
    msg("m2", ANA, at(10, 58), text("The gallery feels much calmer than before"), {
      reactions: [{ emoji: "👍", count: 2, mine: false }, { emoji: "❤️", count: 1, mine: true }],
    }),
    msg("m3", ME, at(11, 1), text("Yes. Tiles no longer jump when someone talks. The ring changes shape instead.")),
    msg("m4", ME, at(11, 2), { kind: "attachment", attachment: { kind: "image", name: null, size: 48_000, full: { phase: "ready", show: "image", url: PREJOIN_SHOT }, preview: null } }),
    msg("m5", ANA, at(11, 14), { kind: "attachment", attachment: { kind: "voice", name: null, size: 41_872, full: { phase: "ready", show: "audio", url: null }, preview: null, durationMs: 42_000 } }),
    msg("m6", ME, at(14, 32), text("Sending the slides tonight"), {
      replyTo: { state: "text", messageId: "m2", author: "Ana", text: "The gallery feels much calmer than before", truncated: false },
      receipt: { tick: "read", seenBy: null },
    }),
  ],
  events: [{ id: "verified", atMs: at(11, 10), text: "You verified Ana in person · 11:10", tone: "success" }],
  intro: "Only you and Ana can read these messages. Not even the server.",
  typing: "Ana is typing",
  placeholder: "Message",
  tray: TRAY,
  trayOpen: false,
  info: null,
  group: false,
};

/** Edited messages with what can lie under or beside their footer: reactions, a thread, the next bubble. */
const EDITED_CHAT: ConversationFixture = {
  ...ANA_CHAT,
  messages: [
    msg("e1", ME, at(11, 1), text("an edit test"), { edited: true, receipt: { tick: "read", seenBy: null }, reactions: [{ emoji: "👍", count: 1, mine: false }], threadReplies: 2 }),
    msg("e2", ME, at(11, 2), text("ok"), { edited: true, receipt: { tick: "read", seenBy: null } }),
    msg("e3", ANA, at(11, 3), text("an edit test"), { edited: true }),
    msg("e4", ANA, at(11, 4), text("ok"), { edited: true, reactions: [{ emoji: "❤️", count: 1, mine: true }] }),
  ],
  events: [],
};

/** What waited too long for Ana's new key to be confirmed: a file, an edit and a delete. */
const CONVERSATION_LOST_CHAT: ConversationFixture = {
  ...ANA_CHAT,
  trust: "keyChanged",
  messages: [
    msg("l1", ANA, at(10, 58), text("When do we leave?")),
    msg("l2", ME, at(11, 1), text("At six, by the station"), { edited: true, notSent: "edit", receipt: { tick: "read", seenBy: null } }),
    msg("l3", ME, at(11, 2), { kind: "deleted" }, { notSent: "delete" }),
    msg("l4", ME, at(11, 14), { kind: "attachment", attachment: { kind: "file", name: "holiday plans.pdf", size: 248_000, full: { phase: "ready", show: "save", url: null }, preview: null } }, { notSent: "message" }),
    msg("l5", ME, at(11, 15), { kind: "attachment", attachment: { kind: "file", name: "tickets.pdf", size: 91_000, full: { phase: "ready", show: "save", url: null }, preview: null } }, { notSent: "maybeMessage" }),
  ],
  events: [],
  typing: "",
};

const SEEN = msg("g3", ME, at(14, 21), text("Looks good, the stage keeps its size now"), { receipt: { tick: "read", seenBy: [ANA, BEN, LEO] } });

/** A group: authors, "Seen by 3", and the list of who read it. */
const GROUP_CHAT: ConversationFixture = {
  ...ANA_CHAT,
  name: "Design team",
  accent: "amber",
  trust: "unverified",
  mode: "",
  messages: [
    msg("g1", BEN, at(14, 18), text("@Mia can you check the call layout?")),
    msg("g2", LEO, at(14, 20), text("The pre-join screen has the mic meter now")),
    SEEN,
  ],
  events: [],
  intro: "The server cannot read these messages.",
  status: "4 members",
  typing: "",
  placeholder: "Message",
  group: true,
};

const poll = (question: string, multi: boolean, options: readonly [string, readonly MemberView[]][], more: { closed?: boolean; canClose?: boolean } = {}): MessageView["body"] => {
  const voters = new Set(options.flatMap(([, who]) => who));
  return {
    kind: "poll",
    poll: {
      question, multi, closed: more.closed ?? false, canClose: more.canClose ?? false, totalVotes: voters.size, voted: voters.has(ME),
      options: options.map(([label, who]) => ({ label, votes: who.length, mine: who.includes(ME), voters: who })),
    },
  };
};

/** The four states: open before our vote (no results), our vote, our poll of several answers, closed. */
const POLL_CHAT: ConversationFixture = {
  ...GROUP_CHAT,
  messages: [
    msg("p1", BEN, at(13, 50), poll("Where do we climb on Saturday?", false, [["Fontainebleau", [ANA, LEO]], ["The indoor gym", [BEN]], ["Rest day", []]])),
    msg("p2", ANA, at(14, 2), poll("Which crag after lunch?", false, [["Fontainebleau", [ME, ANA, LEO, BEN, SOFIA]], ["The indoor gym", [IVAN]], ["Rest day", []]])),
    msg("p3", ME, at(14, 9), poll("What should we bring?", true, [["Rope", [ME, BEN]], ["Quickdraws", [ANA]], ["Crash pad", [ME]], ["Snacks", []]], { canClose: true })),
    msg("p4", LEO, at(14, 15), poll("Which date for the trip?", false, [["12 April", [ANA]], ["19 April", [ME, LEO, BEN]], ["26 April", []]], { closed: true })),
  ],
};

/** The approved chats list: unread, mention, muted, draft, verified and key-changed rows. */
export const CHATS: ChatsFixture = {
  frame: SHELL,
  conversations: [
    row("ana", "Ana Morel", "blue", "You: Sending the slides tonight", at(14, 32), { verified: true }),
    row("design", "Design team", "amber", "Ben: @Mia can you check the call layout?", at(14, 20), { kind: "group", unread: 4, mention: true }),
    row("leo", "Léo Martin", "green", "Voice message · 0:42", at(13, 5), { unread: 2 }),
    row("news", "QxChat news", "slate", "Server 0.9 is out: calls with screen sharing", at(11, 47), { kind: "channel", unread: 5, muted: true }),
    row("sofia", "Sofia Kowalska", "rose", "Thanks!", at(18, 2, 1), { keyChanged: true, draft: "I'll send the contract after" }),
    row("family", "Family", "teal", "Mum: Photo", at(9, 15, 1), { kind: "group" }),
    row("ivan", "Ivan Petrov", "olive", "Thanks, it works now", at(9, 15, 5) - 3 * MINUTE),
    row("noah", "Noah Weber", "amber", "You: See you at 6", at(17, 40, 6)),
  ],
  activeId: "ana",
  network: "online",
  loading: false,
  rowActions: [
    { id: "pin", label: "Pin" },
    { id: "mute", label: "Mute", children: [{ id: "1h", label: "For 1 hour" }, { id: "8h", label: "For 8 hours" }, { id: "1w", label: "For 1 week" }, { id: "always", label: "Always" }] },
    { id: "unread", label: "Mark as unread" },
    { id: "archive", label: "Archive" },
    { id: "delete", label: "Delete chat", danger: true, separated: true },
  ],
  conversation: ANA_CHAT,
  profile: null,
};

const ANA_PROFILE: ProfileView = {
  displayName: "Ana Morel",
  pronouns: "she/her",
  description: "Product designer: calls, prototypes, **too much coffee**. Ask me about the new call screens, I have opinions.",
  customStatus: "Heads down until 17:00",
  links: [{ label: "ana-morel.design", url: "https://ana-morel.design" }],
  avatarSrc: "",
  bannerSrc: "",
  accent: "blue",
  badges: ["staff", "early", "artist"],
  activity: { kind: "game", name: "Factorio", startedAt: Date.now() - 42 * MINUTE },
  verified: true,
};

/** The profile card: a popover by the header on desktop, a half-height sheet on a phone. */
export const PROFILE: ChatsFixture = { ...CHATS, conversation: ANA_CHAT, profile: ANA_PROFILE };

/** Every block a profile can hold. */
const ALL_BLOCKS: ProfileBlocks = {
  links: [{ label: "Portfolio", url: "https://ana.example/work" }, { label: "", url: "https://notes.example/ana" }],
  badges: ["early"],
  voice: { state: "ready", seconds: 7, peaks: Array.from({ length: 48 }, (_, i) => 18 + ((i * 29) % 70)) },
  localTime: "14:36",
};
export const PROFILE_FULL: ChatsFixture = { ...PROFILE, profile: { ...ANA_PROFILE, status: "idle", customStatus: "Deep in the call screens until Friday, answers may be slow but they do come", colour: 0x2e6f5e, badges: ["early"], more: ALL_BLOCKS } };

/** A banner stand-in of the given shape, small enough to inline. */
const banner = (w: number, h: number): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#35586f"/><circle cx="75%" cy="40%" r="18%" fill="#fbe3b6"/></svg>`)}`;

export const PROFILE_BANNER: ChatsFixture = { ...PROFILE, profile: { ...ANA_PROFILE, bannerSrc: banner(1280, 451) } };

/** A recorded note as long as they come: 64 bars, more than an hour, a speed button (a group, so the avatar narrows the bubble). */
const longNote: MessageView["body"] = { kind: "attachment", attachment: { kind: "voice", name: null, size: 41_872, full: { phase: "ready", show: "voice", url: "data:audio/wav;base64," }, preview: null, durationMs: 3_723_000, waveform: Array.from({ length: 64 }, (_, i) => (i * 37) % 256) } };

export const VOICE_NOTE: ChatsFixture = { ...CHATS, conversation: { ...GROUP_CHAT, messages: [msg("v1", BEN, at(14, 18), longNote), msg("v2", ME, at(14, 21), longNote)] } };

/** Bubbles that hold a picture, a voice note or a file: both sides, with a reply, reactions, edit and receipt marks. */
const picture: MessageView["body"] = { kind: "attachment", attachment: { kind: "image", name: null, size: 48_000, full: { phase: "ready", show: "image", url: PREJOIN_SHOT }, preview: null } };
const file: MessageView["body"] = { kind: "attachment", attachment: { kind: "file", name: "minutes.pdf", size: 48_000, full: { phase: "remote" }, preview: null } };
const quote = { state: "text" as const, messageId: "b0", author: "Ana", text: "A quoted line long enough to make its bubble wider than the picture it answers with, so it wraps", truncated: false };
const reactions = [{ emoji: "👍", count: 2, mine: false }, { emoji: "❤️", count: 1, mine: true }];
export const BUBBLE_MEDIA: ChatsFixture = {
  ...CHATS,
  conversation: {
    ...GROUP_CHAT,
    messages: [
      msg("b1", ME, at(14, 1), picture, { receipt: { tick: "read", seenBy: [ANA, BEN, LEO] }, edited: true }),
      msg("b2", BEN, at(14, 2), picture, { reactions, threadReplies: 3 }),
      msg("b3", ME, at(14, 3), picture, { replyTo: quote }),
      msg("b4", BEN, at(14, 4), longNote),
      msg("b5", ME, at(14, 5), longNote, { receipt: { tick: "read", seenBy: null }, reactions }),
      msg("b6", BEN, at(14, 6), file),
      msg("b7", ME, at(14, 7), file, { receipt: { tick: "read", seenBy: null }, edited: true }),
    ],
  },
};

/**
 * A conversation of 1 000 messages over ten days, every 10th with an
 * animated emoji (perf.browser.test.ts: node count, append, animations).
 */
export const LONG: ChatsFixture = {
  ...CHATS,
  conversation: {
    ...ANA_CHAT,
    events: [],
    typing: "",
    // Every tenth message is emoji only: those animate, an emoji inside text does not.
    messages: Array.from({ length: 1000 }, (_, i) =>
      msg(`l${i}`, i % 3 === 0 ? ME : ANA, at(9, 0, 10 - Math.floor(i / 100)) + (i % 100) * 5 * MINUTE, text(i % 10 === 0 ? "🎉" : `Message ${i}: the stage keeps its size whoever speaks.`))
    ),
  },
};

/** Two messages: the history is shorter than the window. */
const SHORT_CHAT: ConversationFixture = { ...ANA_CHAT, events: [], messages: ANA_CHAT.messages.slice(0, 2) };
export const CHAT_SHORT: ChatsFixture = { ...CHATS, conversation: SHORT_CHAT };
export const CHAT_SHORT_QUIET: ChatsFixture = { ...CHATS, conversation: { ...SHORT_CHAT, typing: "" } };
export const CHAT_SHORT_OLDER: ChatsFixture = { ...CHATS, conversation: { ...SHORT_CHAT, older: (LONG.conversation?.messages ?? []).slice(0, 30) } };
const LONG_MESSAGES = LONG.conversation?.messages ?? [];
const LONG_OLDER: ChatsFixture = { ...LONG, conversation: { ...SHORT_CHAT, messages: LONG_MESSAGES.slice(-200), older: LONG_MESSAGES.slice(-300, -200) } };
export const CHAT_EMPTY: ChatsFixture = { ...CHATS, conversation: { ...SHORT_CHAT, messages: [], intro: "", typing: "" } };
export const CHAT_UNREAD: ChatsFixture = { ...CHATS, conversation: { ...SHORT_CHAT, messages: (LONG.conversation?.messages ?? []).slice(-60), unread: 30 } };

/** The open conversation; on a phone it replaces the list. */
export const CONVERSATION: ChatsFixture = { ...CHATS, conversation: ANA_CHAT };

/** The composer's tray open: a popover on desktop, a sheet on a phone. */
export const COMPOSER_TRAY: ChatsFixture = { ...CHATS, conversation: { ...ANA_CHAT, trayOpen: true } };

/** A group message's readers. */
export const SEEN_BY: ChatsFixture = { ...CHATS, activeId: "design", conversation: { ...GROUP_CHAT, info: SEEN } };

/** A group with the four poll states. */
export const GROUP_POLL: ChatsFixture = { ...CHATS, activeId: "design", conversation: POLL_CHAT };

/** No chat yet: the pile of ways to meet someone. */
export const CHATS_EMPTY: ChatsFixture = { ...CHATS, conversations: [], activeId: null, conversation: null };

/** Cold start with nothing cached: skeleton rows. */
export const CHATS_LOADING: ChatsFixture = { ...CHATS, conversations: [], activeId: null, network: "reconnecting", loading: true, conversation: null };

/** The words the primitives screen shows, by role. */
export const PRIMITIVES = {
  title: "Primitives",
  buttons: "Buttons",
  save: "Save",
  send: "Send",
  delete: "Delete",
  leave: "Leave",
  edit: "Edit",
  more: "More",
  choice: "Choice group",
  cards: "Selectable cards",
  chips: "Filter chips",
  all: "All",
  unread: "Unread",
  groups: "Groups",
  list: "Segmented list",
  receipts: "Read receipts",
  slider: "Slider",
  swatches: "Swatches",
  menu: "Menu",
  mute: "Mute",
  mute1h: "For 1 hour",
  mute8h: "For 8 hours",
  muteAlways: "Until I turn it back on",
  feedback: "Loading and progress",
  loading: "Loading",
  uploading: "Uploading",
  fab: "Floating action buttons",
  newChat: "New chat",
  newGroup: "New group",
  newChannel: "New channel",
  close: "Close",
  toolbar: "Floating toolbar",
  call: "Call controls",
  mic: "Microphone",
  camera: "Camera",
  share: "Share screen",
  navigation: "Navigation",
  appBar: "Top app bar",
  back: "Back",
  sheet: "Open a sheet",
  sheetTitle: "Delete this chat?",
  sheetBody: "Messages are removed from this device. The other members keep theirs.",
  cancel: "Cancel",
} as const;
export type PrimitivesText = typeof PRIMITIVES;

/** Verification sheet, with fixture words for the screenshot only. */
export interface VerifyFixture {
  name: string;
  verified: boolean;
  code: string;
  digits: string;
  words: readonly string[] | null;
}
export const VERIFY: VerifyFixture = {
  name: "Ana Morel",
  verified: false,
  code: "QXSN:AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI",
  digits: "052914738201846593027461985302714869305218476093128475601938",
  words: ["harbor", "velvet", "tundra", "glimpse", "cobalt", "ripple", "meadow", "lantern"],
};
export const VERIFY_DIGITS: VerifyFixture = { ...VERIFY, verified: true, words: null };

/** Call screens (CallRoom). Host controls and the waiting room are adapter fixtures. */
const callPerson = (id: string, name: string, accent: AccentName, more: Partial<CallPerson> = {}): CallPerson => ({ id, name, accent, stream: null, muted: false, speaking: false, trust: "auto", poor: false, ...more });
const CALL_BASE = {
  status: "", endedText: "", timer: "24:13", verified: true, refused: "", network: "good" as const, presenter: null,
  microphone: false, camera: true, hasCamera: true, canShare: true, docked: false, compact: false,
  host: { host: false, waiting: [] },
  trust: "auto" as const,
};
const GROUP_PEOPLE: CallPerson[] = [
  callPerson("ana", "Ana Morel", "blue", { speaking: true, trust: "verified" }),
  callPerson("ben", "Ben Dubois", "amber"),
  callPerson("leo", "Léo Martin", "emerald", { muted: true, trust: "verified" }),
  callPerson("sofia", "Sofia Kowalska", "rose", { poor: true, trust: "changed" }),
  callPerson("noah", "Noah Weber", "graphite", { muted: true }),
  callPerson("ivan", "Ivan Petrov", "blue"),
];
const SELF = callPerson("self", "You", "amber", { muted: true, trust: "verified", face: { name: ME.displayName, src: "" } });
export const CALL_ONE = { ...CALL_BASE, title: "Ana Morel", timer: "12:04", people: [callPerson("ana", "Ana Morel", "blue", { speaking: true, trust: "verified" })], self: SELF, trust: "verified" as const };
export const CALL_GROUP = {
  ...CALL_BASE, title: "Design team", people: GROUP_PEOPLE, self: SELF, peopleShown: true, trust: "changed" as const,
  host: { host: true, waiting: [{ id: contactKeyId("F".repeat(43)), name: "Fay", accent: "amber", trust: "auto" as const }] },
};
export const CALL_SHARE = {
  ...CALL_BASE, title: "Design team", people: GROUP_PEOPLE, self: SELF,
  shared: callPerson("screen-ben", "Ben Dubois's screen", "amber", { screen: true }),
};
/** We share our screen, without its sound. */
export const CALL_SPEAKER = {
  ...CALL_BASE, title: "Design team", people: GROUP_PEOPLE, self: SELF, sharing: true,
  notice: "This browser shares your screen without its sound.",
};
/** Screen sharing: the sheet in each step and option set, the banner, the viewer's tools, notices and problems. */
const SHARE_OPTIONS = { source: "monitor", preset: "1080p30", hint: "text", audio: false } as const;
const SHARE_BASE = { ...CALL_BASE, title: "Design team", people: GROUP_PEOPLE, self: SELF, screen: SHARE_OPTIONS };
const SHARE_SHEET = { ...SHARE_BASE, shareShown: true };
const SHARE_PREVIEW = { ...SHARE_SHEET, screenPicked: true };
const SHARE_LIVE = { ...SHARE_BASE, sharing: true };
const VIEWER_SCREEN = (view?: { fill?: boolean; zoom?: number }) => ({ ...SHARE_BASE, shared: callPerson("screen-ben", "Ben Dubois's screen", "amber", { screen: true, ...(view ? { screenView: view } : {}) }) });
export const SHARE_SCREENS = {
  "share-sheet-setup": SHARE_SHEET,
  "share-sheet-source-window": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, source: "window" } },
  "share-sheet-source-browser": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, source: "browser" } },
  "share-sheet-preset-720p30": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, preset: "720p30" } },
  "share-sheet-preset-1080p60": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, preset: "1080p60" } },
  "share-sheet-preset-1440p60": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, preset: "1440p60" } },
  "share-sheet-preset-native": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, preset: "native" } },
  "share-sheet-hint-motion": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, hint: "motion" } },
  "share-sheet-audio-on": { ...SHARE_SHEET, screen: { ...SHARE_OPTIONS, audio: true } },
  "share-sheet-preview": SHARE_PREVIEW,
  "share-sheet-switch": { ...SHARE_PREVIEW, sharing: true },
  "share-sheet-live": { ...SHARE_LIVE, shareShown: true },
  "share-sheet-problem-denied": { ...SHARE_SHEET, screenProblem: "denied" as const },
  "share-banner": { ...SHARE_LIVE, title: "Ana Morel", people: [GROUP_PEOPLE[0] as CallPerson] },
  "share-banner-lowered": { ...SHARE_LIVE, screen: { ...SHARE_OPTIONS, preset: "1080p60" }, screenTier: 1_000 },
  "share-presenter": { ...SHARE_LIVE, people: GROUP_PEOPLE },
  "share-viewer": VIEWER_SCREEN(),
  "share-viewer-fill": VIEWER_SCREEN({ fill: true }),
  "share-viewer-zoomed": VIEWER_SCREEN({ zoom: 2 }),
  "share-ended": { ...SHARE_BASE, screenEnded: "Ben Dubois stopped sharing" },
  "share-problem-denied": { ...SHARE_BASE, screenProblem: "denied" as const },
  "share-problem-lost": { ...SHARE_BASE, screenProblem: "lost" as const },
  "share-problem-refused": { ...SHARE_BASE, screenProblem: "refused" as const },
  "share-problem-failed": { ...SHARE_BASE, screenProblem: "failed" as const },
  "share-reconnecting": { ...SHARE_LIVE, network: "reconnecting" as const },
  "share-poor": { ...SHARE_LIVE, network: "poor" as const, screenTier: 1_000 },
} as const;
/** A photo and a voice note, from announced to here. */
const COMING = [{ phase: "scheduled" }, { phase: "downloading", percent: 40 }, { phase: "failed", failure: "missing" }] as const;
export const ATTACHMENT_PHASES: AttachmentView[] = [
  ...[...COMING, { phase: "ready", show: "image", url: PREJOIN_SHOT } as const].map((full) => ({ kind: "image" as const, name: null, size: 48_000, full, preview: null })),
  ...[...COMING, { phase: "ready", show: "voice", url: null } as const].map((full) => ({ kind: "voice" as const, name: null, size: 48_000, full, preview: null, durationMs: 42_000 }))
];

/** Forty-eight people, nobody but us, our own call before an answer, and the ends of a call. */
export const CALL_CROWD = { ...CALL_GROUP, peopleShown: false, trust: "auto" as const, people: Array.from({ length: 48 }, (_, n) => ({ ...(GROUP_PEOPLE[n % GROUP_PEOPLE.length] as CallPerson), id: `p${n}`, trust: "auto" as const, speaking: n === 0 })) };
export const CALL_SIX = { ...CALL_CROWD, people: GROUP_PEOPLE.map((p) => ({ ...p, trust: "auto" as const })) };
export const CALL_ALONE = { ...CALL_GROUP, peopleShown: false, people: [], trust: undefined };
export const CALL_OUT = { ...CALL_ONE, timer: "", status: "Ringing…", trust: undefined, verified: false, hasCamera: false, canShare: false, microphone: true, people: [callPerson("ana", "Ana Morel", "blue")] };
export const CALL_NO_ANSWER = { ...CALL_OUT, endedText: "Ana Morel did not answer.", again: true };
export const CALL_OVER = { ...CALL_ONE, endedText: "Ana Morel hung up." };
export const CALL_BROKEN = { ...CALL_OUT, failed: true, endedText: "The microphone or camera could not be opened. Allow them for this site, then try again." };
/** 1:1 with the self view moved to the top start corner. */
export const CALL_ONE_MOVED = { ...CALL_ONE, selfView: { hidden: false, corner: "topStart" as const } };
/** 1:1 with the self view in the two other corners, and hidden. */
export const CALL_ONE_TOP_END = { ...CALL_ONE, selfView: { hidden: false, corner: "topEnd" as const } };
export const CALL_ONE_BOTTOM_START = { ...CALL_ONE, selfView: { hidden: false, corner: "bottomStart" as const } };
export const CALL_ONE_HIDDEN = { ...CALL_ONE, selfView: { hidden: true, corner: "bottomEnd" as const } };
export const CALL_MINI = { ...CALL_ONE, docked: true };

/** The call store's state before a call: a video call, microphone on, two devices of each kind to choose from. */
const CALL_STATE: CallUiState = {
  phase: "prejoin", call: null, conversation: null, video: true, microphone: true, camera: true, peerVerified: false, peerRefused: false,
  ended: null, support: "ok", problem: null, missed: [], network: "good", activeSinceMs: null, peer: null,
  group: false, participants: [], presenting: false, screenNoAudio: false, screenProblem: null,
  screen: { source: "monitor", preset: "1080p30", hint: "text", audio: false }, screenPicked: false, screenTier: null, screenEnded: null, layout: "gallery", pinned: null, selfView: { hidden: false, corner: "bottomEnd" },
  microphones: [{ id: "mic-1", label: "Built-in microphone" }, { id: "mic-2", label: "USB headset" }],
  cameras: [{ id: "cam-1", label: "Built-in camera" }, { id: "cam-2", label: "USB camera" }],
  microphoneId: "mic-1", cameraId: "cam-1", host: null, waitingRoom: false,
};
export const CALL_PREJOIN = { name: "Ana Morel", status: "", state: CALL_STATE };
/** A picture of one flat colour, to stand on a tile of that colour. */
const flat = (fill: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${fill}"/></svg>`)}`;
const pictured = (id: string, name: string, fill: string, more: Partial<CallPerson> = {}): CallPerson => callPerson(id, name, "blue", { face: { name, src: flat(fill) }, ...more });
/** Pictures on their tiles: white, black, saturated, everyone speaking or muted, one without a picture. */
const PICTURED: CallPerson[] = [
  pictured("white", "Ana Morel", "#ffffff", { speaking: true, trust: "verified" }),
  pictured("black", "Ben Dubois", "#000000", { speaking: true, muted: true }),
  pictured("red", "Léo Martin", "#e00000", { speaking: true, trust: "changed" }),
  pictured("blue", "Sofia Kowalska", "#0060ff", { muted: true, poor: true }),
  callPerson("plain", "Noah Weber", "rose", { muted: true }),
];
export const CALL_FACES = { ...CALL_BASE, title: "Design team", people: PICTURED, self: SELF, trust: "auto" as const };
/** The same, with somebody kept in the large place. */
export const CALL_FACES_STRIP = { ...CALL_FACES, presenter: "blue" };

export const CALL_INCOMING = { src: flat("#2f5f73"), name: "Ana Morel", status: "Ana Morel is calling with video", state: { ...CALL_STATE, phase: "incoming" as const } };

/** "Sign in with QxChat": an app, the account answering, and the apps already connected. */
const svg = (body: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">${body}</svg>`)}`;
/** A flat stand-in for a profile photo: a figure on a sand wall. */
const MIA_PICTURE = svg('<rect width="96" height="96" fill="#d9b48a"/><circle cx="48" cy="40" r="17" fill="#5a3b2a"/><path d="M14 96c4-22 18-32 34-32s30 10 34 32z" fill="#2f5f73"/>');
/** The bot's picture: a wave on deep water. */
const TIDE_PICTURE = svg('<rect width="96" height="96" fill="#1f5a73"/><path d="M0 58c12-10 24-10 36 0s24 10 36 0 18-8 24-4v42H0z" fill="#e7f1f4"/><path d="M0 70c12-8 24-8 36 0s24 8 36 0 18-6 24-3" stroke="#1f5a73" stroke-width="5" fill="none"/>');

export const OAUTH_APP: OAuthApp = { name: "Plume Notes", host: "notes.example" };
export const OAUTH_ACCOUNT: OAuthAccount = { name: "Mia Laurent", handle: "@mia", avatarSrc: MIA_PICTURE, accent: "amber", pronouns: "she/her" };
const DAY_MS = 86_400_000;
export const OAUTH_NOW = Date.UTC(2026, 10, 9, 12);
const dayOf = (y: number, m: number, d: number): number => Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
const weeksAgo = (n: number): number => Math.floor(OAUTH_NOW / (7 * DAY_MS)) - n;
export const CONNECTED_APPS: readonly ConnectedApp[] = [
  { id: "plume", name: "Plume Notes", claims: ["sub", "name"], createdDay: dayOf(2026, 10, 14), lastUsedWeek: weeksAgo(0) },
  { id: "forge", name: "Forgejo at git.example", claims: ["sub", "name", "picture", "pronouns"], createdDay: dayOf(2026, 9, 2), lastUsedWeek: weeksAgo(1) },
  { id: "tides", name: "Iroise tide tables", claims: ["sub"], createdDay: dayOf(2026, 9, 20), lastUsedWeek: weeksAgo(3) },
];
const KER_FIXTURE: SettingsFixture = { ...SETTINGS, page: "devices" };

/** Bots: one being created, the ones you run, where they are added. */
export const BOT_DRAFT: BotDraft = {
  name: "Tide Bot",
  description: "Tide times and coefficients for the ports of Brittany, from the SHOM tables.",
  avatarSrc: TIDE_PICTURE,
  bannerSrc: "",
  commands: [
    { name: "tide", description: "High and low tide for a port today" },
    { name: "week", description: "The next seven days for a port" },
    { name: "help", description: "What the bot can do" },
  ],
};
export const BOT_CREDENTIALS: BotCredentials = { botId: "bot_7f3k9q2m4x", token: "qxb1.R2tq8Vn0cLw5HsXe3pYd7aJmZ4uK9fQb6TgN1oWi" };
export const MY_BOTS: readonly BotSummary[] = [
  { id: "tide", name: "Tide Bot", avatarSrc: TIDE_PICTURE, accent: "teal", certified: true, places: 4 },
  { id: "rota", name: "Rota", avatarSrc: "", accent: "copper", certified: false, places: 1 },
];
export const TIDE_CARD: BotCard = {
  id: "tide",
  name: "Tide Bot",
  avatarSrc: TIDE_PICTURE,
  accent: "teal",
  certified: true,
  description: BOT_DRAFT.description,
  commands: BOT_DRAFT.commands,
  requests: ["read", "send", "react", "delete", "mute"],
};
const FINISTERE_ROOMS = [
  { id: "general", name: "General" },
  { id: "races", name: "Races and results" },
  { id: "boats", name: "Boats for sale" },
  { id: "crew", name: "Crew wanted" },
  { id: "weather", name: "Weather and tides" },
];
const PLACE_NAMES: readonly [string, BotPlace["kind"]][] = [
  ["Finistère sailing", "ker"], ["Brest sailors", "channel"], ["Saturday crew", "group"], ["Rade de Brest regatta", "channel"],
  ["Morgat harbour", "group"], ["Crozon divers", "ker"], ["Iroise kayak", "group"], ["Camaret fishing", "channel"],
  ["Ouessant ferry news", "channel"], ["Plougonvelin swimmers", "group"], ["Le Conquet sea school", "ker"], ["Aber Wrac'h moorings", "group"],
  ["Landéda paddle", "group"], ["Douarnenez classic boats", "ker"], ["Audierne lifeboat friends", "channel"], ["Glénan sailing alumni", "group"],
  ["Concarneau dock talk", "channel"], ["Bénodet yacht club", "ker"], ["Loctudy anglers", "group"], ["Penmarc'h surf report", "channel"],
  ["Quimper rowing", "group"], ["Morlaix bay sailing", "ker"], ["Roscoff ferry crew", "group"], ["Carantec sea scouts", "group"],
  ["Lannion river club", "channel"], ["Perros-Guirec dinghies", "group"], ["Trégastel tide pools", "group"], ["Paimpol schooners", "ker"],
  ["Bréhat walkers", "group"], ["Saint-Malo ramparts run", "channel"], ["Cancale oyster market", "group"], ["Dinard regatta week", "channel"],
  ["Erquy dive buddies", "group"], ["Lorient ocean racing", "ker"], ["Groix island news", "channel"], ["Quiberon sand yachts", "group"],
  ["Belle-Île crossing", "group"], ["Vannes gulf sailing", "ker"], ["Arradon moorings", "group"], ["La Trinité match racing", "channel"],
];
const ACCENT_CYCLE = ["teal", "blue", "amber", "green", "slate", "copper", "olive", "rose"] as const;
export const ADMIN_PLACES: readonly BotPlace[] = PLACE_NAMES.map(([name, kind], i) => ({
  id: `p${i}`,
  name,
  kind,
  accent: ACCENT_CYCLE[i % ACCENT_CYCLE.length] ?? "blue",
  activeAtMs: OAUTH_NOW - i * 5 * 3_600_000,
  ...(i === 0 ? { rooms: FINISTERE_ROOMS } : {}),
}));
export const DIRECTORY_BOTS: readonly BotCard[] = [
  TIDE_CARD,
  { ...TIDE_CARD, id: "rota", name: "Rota", avatarSrc: "", accent: "copper", certified: false, description: "Shares out chores and crew turns, and reminds people the day before.", commands: [{ name: "rota", description: "Who is on next" }] },
  { ...TIDE_CARD, id: "poll", name: "Quick Poll", avatarSrc: "", accent: "blue", certified: true, description: "Polls with anonymous answers, closed at a time you set.", commands: [{ name: "poll", description: "Start a poll" }] },
  { ...TIDE_CARD, id: "fx", name: "Euro rates", avatarSrc: "", accent: "olive", certified: false, description: "Daily exchange rates from the European Central Bank.", commands: [{ name: "fx", description: "Rate for a currency" }] },
];
const CONTACTS_FIXTURE: SettingsFixture = { ...SETTINGS, page: "devices" };
export const KER_BOTS: readonly AddedBot[] = [
  { bot: TIDE_CARD, rooms: [FINISTERE_ROOMS[0], FINISTERE_ROOMS[4]].filter((r) => r !== undefined), permissions: ["read", "send", "react"] },
  { bot: { ...TIDE_CARD, id: "rota", name: "Rota", avatarSrc: "", accent: "copper", certified: false, description: "", commands: [], requests: ["read", "send", "delete", "mute"] }, rooms: FINISTERE_ROOMS.slice(0, 3), permissions: ["read", "send", "delete", "mute"] },
];

const TIDE: MemberView = { id: "tide", displayName: "Tide Bot", avatarSrc: TIDE_PICTURE, accent: "teal", badges: ["bot", "bot_certified"] };
const SAILING_CHAT: ConversationFixture = {
  ...GROUP_CHAT,
  name: "Brest sailors",
  accent: "teal",
  messages: [
    msg("s1", BEN, at(9, 12), text("Anyone out on Saturday morning?")),
    msg("s2", LEO, at(9, 14), text("/tide brest")),
    msg("s3", TIDE, at(9, 14), text("Brest, Saturday 14 November\nHigh tide 06:58 (6.9 m) and 19:21 (6.7 m)\nLow tide 13:10 (1.1 m) · coefficient 92")),
    msg("s4", ME, at(9, 20), text("Then we leave at 8, the ebb takes us out")),
  ],
  intro: "Only the members of Brest sailors can read these messages. Not even the server.",
};
const SAILING_ROW = row("sailing", "Brest sailors", "teal", "Tide Bot: Brest, Saturday 14 November", at(9, 20), { kind: "channel" });
export const BOT_CHAT: ChatsFixture = { ...CHATS, conversations: [SAILING_ROW, ...CHATS.conversations], activeId: "sailing", conversation: SAILING_CHAT };
const tideProfile = (certified: boolean): ProfileView => ({
  displayName: "Tide Bot",
  pronouns: "",
  description: BOT_DRAFT.description,
  customStatus: "",
  links: [],
  avatarSrc: TIDE_PICTURE,
  bannerSrc: "",
  accent: "teal",
  badges: certified ? ["bot", "bot_certified"] : ["bot"],
  activity: null,
  verified: false,
  bot: { commands: BOT_DRAFT.commands },
});

/** Developer portal: one person's apps on a test server. */
const ISSUER = "https://chat.example";
/** A flat stand-in for an app icon: a quill on paper. */
const PLUME_ICON = svg('<rect width="96" height="96" fill="#f3ead8"/><path d="M70 14C46 22 30 44 26 74l6 2c6-22 18-40 38-52z" fill="#2e5b4f"/><path d="M26 74l-4 10 8-6z" fill="#2e5b4f"/>');
const TIDE_BOT: AppBot = { id: "tide", name: "Tide Bot", handle: "@tidebot", avatarSrc: TIDE_PICTURE, certified: true, places: 4 };
const PLUME_APP: DevApp = {
  id: "plume", name: "Plume Notes", iconSrc: PLUME_ICON, description: "Notes that sync between your devices, end to end encrypted.", clientId: "app_3NfX8kq2Wv",
  signIn: true, type: "confidential", alg: "ML-DSA-65", redirects: ["https://notes.example/callback", "example.notes:/callback", "https://*.notes.example/callback"],
  profile: true, users: "100-999", privacyUrl: "https://notes.example/privacy", termsUrl: "https://notes.example/terms", createdDay: dayOf(2026, 10, 2), bot: null,
  keys: [
    { id: "k1", kind: "clientSecret", end: "uAg", createdDay: dayOf(2026, 10, 2) },
    { id: "k2", kind: "registration", end: "1Ge", createdDay: dayOf(2026, 10, 2) },
  ],
};
const TIDE_APP: DevApp = {
  ...PLUME_APP, id: "tide", name: "Iroise tides", iconSrc: TIDE_PICTURE, description: "Tide tables for the ports of Brittany.", clientId: "app_T1d3Bq7rWm", signIn: false, type: "public", alg: "RS256",
  redirects: ["http://127.0.0.1/callback"], users: "1000-9999", createdDay: dayOf(2026, 7, 14), bot: TIDE_BOT,
  keys: [{ id: "k3", kind: "botToken", end: "1oWi", createdDay: dayOf(2026, 9, 30) }],
};
export const DEV_APPS: readonly DevApp[] = [
  PLUME_APP,
  TIDE_APP,
  { ...PLUME_APP, id: "sync", name: "plume-sync", iconSrc: "", description: "", clientId: "app_Q8rT2mZ5cY", type: "public", alg: "RS256", users: "<10", bot: null },
  { ...PLUME_APP, id: "ferry", name: "Ferry bookings", iconSrc: "", clientId: "app_F3rRy9xQpL", users: "10-99", bot: null },
];
const PORTAL_CHANGES = [
  { day: "6 Nov 2026", text: "ID tokens can be signed with ML-DSA-65." },
  { day: "28 Oct 2026", text: "Bot invite links can be single use." },
  { day: "14 Oct 2026", text: "Rotated secrets can keep working for up to 7 days." },
];
const PORTAL_BOTS = [{ bot: TIDE_BOT, app: TIDE_APP.name }, { bot: { ...TIDE_BOT, id: "rota", name: "Rota", handle: "@rota", avatarSrc: "", certified: false, places: 1 }, app: "Rota" }];
const NOW_DAY = dayOf(2026, 11, 9);
const portalApp = (app: DevApp, more: Record<string, unknown> = {}) => (): VNode => h(DevPortalMock, { page: "apps" }, () => h(AppDetail, { app, issuer: ISSUER, nowDay: NOW_DAY, ...more }));

const AttachmentBody = defineAsyncComponent(() => import("@/features/chat/AttachmentBody.vue"));
const CallMock = defineAsyncComponent(() => import("./CallMock.vue"));
const CallPhaseMock = defineAsyncComponent(() => import("./CallPhaseMock.vue"));
const KeyBannerMock = defineAsyncComponent(() => import("./KeyBannerMock.vue"));
const KeyQuestionMock = defineAsyncComponent(() => import("./KeyQuestionMock.vue"));
const CallAnswerMock = defineAsyncComponent(() => import("./CallAnswerMock.vue"));
const Sheet = defineAsyncComponent(() => import("@/ui/m3/Sheet.vue"));
const MemberListCheck = defineAsyncComponent(() => import("@/features/rooms/MemberListCheck.vue"));
const VerifyMock = defineAsyncComponent(() => import("./VerifyMock.vue"));
const SettingsMock = defineAsyncComponent(() => import("./SettingsMock.vue"));
const PrimitivesScreen = defineAsyncComponent(() => import("./PrimitivesScreen.vue"));
const ShellMock = defineAsyncComponent(() => import("./ShellMock.vue"));
const ChatsMock = defineAsyncComponent(() => import("./ChatsMock.vue"));
const ChatListShots = defineAsyncComponent(() => import("./ChatListShots.vue"));
const chatList = (shot: ChatListShot) => (): VNode => h(ChatListShots, { shot });
const LayoutShots = defineAsyncComponent(() => import("./LayoutShots.vue"));
const layout = (shot: LayoutShot) => (): VNode => h(LayoutShots, { shot });
const OAuthBackdrop = defineAsyncComponent(() => import("@/features/oauth/OAuthBackdrop.vue"));
const OAuthSignIn = defineAsyncComponent(() => import("@/features/oauth/OAuthSignIn.vue"));
const OAuthConsent = defineAsyncComponent(() => import("@/features/oauth/OAuthConsent.vue"));
const OAuthStatus = defineAsyncComponent(() => import("@/features/oauth/OAuthStatus.vue"));
const OAuthAnonymous = defineAsyncComponent(() => import("@/features/oauth/OAuthAnonymous.vue"));
const OAuthQr = defineAsyncComponent(() => import("@/features/oauth/OAuthQr.vue"));
const OAuthDisclosure = defineAsyncComponent(() => import("@/features/oauth/OAuthDisclosure.vue"));
const ConsentReceipts = defineAsyncComponent(() => import("@/features/oauth/ConsentReceipts.vue"));
const ConnectedApps = defineAsyncComponent(() => import("@/features/oauth/ConnectedApps.vue"));
const MyBots = defineAsyncComponent(() => import("@/features/bots/MyBots.vue"));
const BotForm = defineAsyncComponent(() => import("@/features/bots/BotForm.vue"));
const BotCredentialsPage = defineAsyncComponent(() => import("@/features/bots/BotCredentials.vue"));
const AddBotFlow = defineAsyncComponent(() => import("@/features/bots/AddBotFlow.vue"));
const BotDirectory = defineAsyncComponent(() => import("@/features/bots/BotDirectory.vue"));
const BotInviteLanding = defineAsyncComponent(() => import("@/features/bots/BotInviteLanding.vue"));
const KerBots = defineAsyncComponent(() => import("@/features/bots/KerBots.vue"));
const DevPortalMock = defineAsyncComponent(() => import("./DevPortalMock.vue"));
const PortalHome = defineAsyncComponent(() => import("@/features/devportal/PortalHome.vue"));
const PortalApps = defineAsyncComponent(() => import("@/features/devportal/PortalApps.vue"));
const NewAppSheet = defineAsyncComponent(() => import("@/features/devportal/NewAppSheet.vue"));
const PortalBots = defineAsyncComponent(() => import("@/features/devportal/PortalBots.vue"));
const InviteGenerator = defineAsyncComponent(() => import("@/features/devportal/InviteGenerator.vue"));
const AppSecrets = defineAsyncComponent(() => import("@/features/devportal/AppSecrets.vue"));
const AppDetail = defineAsyncComponent(() => import("@/features/devportal/AppDetail.vue"));
const PortalDocs = defineAsyncComponent(() => import("@/features/devportal/PortalDocs.vue"));
const VaultShots = defineAsyncComponent(() => import("./VaultShots.vue"));
const PASSKEY = { credentialId: new Uint8Array([1]), prfSalt: new Uint8Array(32) };
const vault = (props: object) => (): VNode => h(VaultShots, { fixture: SETTINGS_PRIVACY, vault: {}, ...props });
const AddSomeone = defineAsyncComponent(() => import("@/shell/AddSomeone.vue"));
/** "Add someone" with no server: what it is asked to join is kept for the tests. */
const ADD_ACTIONS = {
  invite: () => Promise.resolve("https://chat.example/#/join?invite=Vb7Qm2xT9pLr4Zc8Hn5Ws3"),
  makeCode: () => new Promise<never>(() => undefined),
  useCode: () => Promise.resolve(),
  join: (text: string) => (Reflect.set(window, "__joined", text), Promise.resolve("done" as const)),
};
const KerInviteMock = defineAsyncComponent(() => import("./ker/KerInviteMock.vue"));
const KerHomeMock = defineAsyncComponent(() => import("./ker/KerHomeMock.vue"));
const KerSettingsMock = defineAsyncComponent(() => import("./ker/KerSettingsMock.vue"));

export const SCREENS = {
  ...actsScreens({ at, msg, text, ME, ANA, BEN, LEO, SOFIA, IVAN, CHATS, ANA_CHAT, GROUP_CHAT }),
  primitives: (): VNode => h(PrimitivesScreen, { text: PRIMITIVES, sections: SECTION_ROWS, choices: CHOICES }),
  settings: (): VNode => h(SettingsMock, { fixture: SETTINGS }),
  appearance: (): VNode => h(SettingsMock, { fixture: SETTINGS, detailOpen: true }),
  badges: (): VNode => h(SettingsMock, { fixture: BADGES, detailOpen: true }),
  "settings-privacy": (): VNode => h(SettingsMock, { fixture: SETTINGS_PRIVACY, detailOpen: true }),
  "vault-none": vault({}),
  "vault-first-passphrase": vault({ open: "passphrase" }),
  "vault-passphrase": vault({ vault: { passphrase: true } }),
  "vault-change-passphrase": vault({ vault: { passphrase: true }, open: "passphrase" }),
  "vault-wrong": vault({ vault: { passphrase: true, failures: 1 }, open: "passphrase", wrong: true }),
  "vault-last-try": vault({ vault: { passphrase: true, maxFailures: 5, failures: 4 }, open: "passphrase", wrong: true }),
  "vault-add-passkey": vault({ vault: { passphrase: true }, open: "passkey" }),
  "vault-remove-passphrase": vault({ vault: { passphrase: true }, open: "remove" }),
  "vault-both": vault({ vault: { passphrase: true, webauthn: PASSKEY, maxFailures: 10 } }),
  "vault-passkey-only": vault({ vault: { webauthn: PASSKEY } }),
  "vault-locked": vault({ lock: true, vault: { locked: true, passphrase: true, webauthn: PASSKEY } }),
  "recovery-words-loading": (): VNode => h(defineAsyncComponent(() => import("@/shell/RecoverySetup.vue"))),
  "profile-choice": (): VNode => h(defineAsyncComponent(() => import("@/shell/ProfileChoice.vue"))),
  "settings-backups": (): VNode => h(SettingsMock, { fixture: SETTINGS_BACKUPS, detailOpen: true }),
  "settings-profile": (): VNode => h(SettingsMock, { fixture: SETTINGS_PROFILE, detailOpen: true }),
  admin: (): VNode => h(SettingsMock, { fixture: ADMIN, detailOpen: true }),
  "admin-access": (): VNode => h(SettingsMock, { fixture: ADMIN_ACCESS, detailOpen: true }),
  "admin-badges": (): VNode => h(SettingsMock, { fixture: ADMIN_BADGES, detailOpen: true }),
  "admin-reports": (): VNode => h(SettingsMock, { fixture: ADMIN_REPORTS, detailOpen: true }),
  "admin-audit": (): VNode => h(SettingsMock, { fixture: ADMIN_AUDIT, detailOpen: true }),
  shell: (): VNode => h(ShellMock, { fixture: SHELL }),
  chats: (): VNode => h(ChatsMock, { fixture: CHATS }),
  "chats-empty": (): VNode => h(ChatsMock, { fixture: CHATS_EMPTY }),
  "chats-empty-link": (): VNode => h(ChatsMock, { fixture: CHATS_EMPTY, pile: pileFixture("link") }),
  "chats-empty-scan": (): VNode => h(ChatsMock, { fixture: CHATS_EMPTY, pile: pileFixture("scan") }),
  "chats-empty-code": (): VNode => h(ChatsMock, { fixture: CHATS_EMPTY, pile: pileFixture("code") }),
  "chats-empty-offline": (): VNode => h(ChatsMock, { fixture: CHATS_EMPTY, pile: pileFixture("qr", false) }),
  "chats-loading": (): VNode => h(ChatsMock, { fixture: CHATS_LOADING }),
  ...(Object.fromEntries(Object.entries(LAYOUT_SHOTS).map(([name, shot]) => [name, layout(shot)])) as Record<keyof typeof LAYOUT_SHOTS, () => VNode>),
  "chatlist-list": chatList("list"),
  "chatlist-list-long": chatList("list-long"),
  "chatlist-list-offline": chatList("list-offline"),
  "chatlist-archived": chatList("archived"),
  "chatlist-menu": chatList("menu"),
  "chatlist-menu-pinned": chatList("menu-pinned"),
  "chatlist-menu-group": chatList("menu-group"),
  "chatlist-nickname": chatList("nickname"),
  "chatlist-nickname-filled": chatList("nickname-filled"),
  "chatlist-nickname-invalid": chatList("nickname-invalid"),
  "chatlist-nickname-progress": chatList("nickname-progress"),
  "chatlist-nickname-error": chatList("nickname-error"),
  "chatlist-clear": chatList("clear"),
  "chatlist-clear-progress": chatList("clear-progress"),
  "chatlist-clear-error": chatList("clear-error"),
  "chatlist-delete": chatList("delete"),
  "chatlist-delete-progress": chatList("delete-progress"),
  "chatlist-delete-error": chatList("delete-error"),
  "chatlist-leave": chatList("leave"),
  conversation: (): VNode => h(ChatsMock, { fixture: CONVERSATION, detailOpen: true }),
  "conversation-long": (): VNode => h(ChatsMock, { fixture: LONG, detailOpen: true }),
  "conversation-long-older": (): VNode => h(ChatsMock, { fixture: LONG_OLDER, detailOpen: true }),
  "composer-tray": (): VNode => h(ChatsMock, { fixture: COMPOSER_TRAY, detailOpen: true }),
  "seen-by": (): VNode => h(ChatsMock, { fixture: SEEN_BY, detailOpen: true }),
  "group-poll": (): VNode => h(ChatsMock, { fixture: GROUP_POLL, detailOpen: true }),
  profile: (): VNode => h(ChatsMock, { fixture: PROFILE, detailOpen: true }),
  "profile-banner": (): VNode => h(ChatsMock, { fixture: PROFILE_BANNER, detailOpen: true }),
  "profile-full": (): VNode => h(ChatsMock, { fixture: PROFILE_FULL, detailOpen: true }),
  "profile-pile": (): VNode => h(ProfilePileMock, { blocks: ALL_BLOCKS }),
  "chat-short": (): VNode => h(ChatsMock, { fixture: CHAT_SHORT, detailOpen: true }),
  "chat-short-quiet": (): VNode => h(ChatsMock, { fixture: CHAT_SHORT_QUIET, detailOpen: true }),
  "chat-short-older": (): VNode => h(ChatsMock, { fixture: CHAT_SHORT_OLDER, detailOpen: true }),
  "chat-empty": (): VNode => h(ChatsMock, { fixture: CHAT_EMPTY, detailOpen: true }),
  "chat-unread": (): VNode => h(ChatsMock, { fixture: CHAT_UNREAD, detailOpen: true }),
  "bubble-media": (): VNode => h(ChatsMock, { fixture: BUBBLE_MEDIA, detailOpen: true }),
  "voice-note": (): VNode => h(ChatsMock, { fixture: VOICE_NOTE, detailOpen: true }),
  "member-list-check": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(Sheet, { open: true, title: "Design team", detent: "full" }, () => h(MemberListCheck, { fingerprint: { words: VERIFY.words?.slice(0, 6) ?? [], epoch: 3 } }))),
  verify: (): VNode => h(VerifyMock, { chats: CONVERSATION, fixture: VERIFY }),
  "conversation-lost": (): VNode => h(ChatsMock, { fixture: { ...CHATS, conversation: CONVERSATION_LOST_CHAT }, detailOpen: true }),
  "verify-changed": (): VNode => h(VerifyMock, { chats: CONVERSATION, fixture: VERIFY, changedAgain: true }),
  "chat-edited": (): VNode => h(ChatsMock, { fixture: { ...CHATS, conversation: EDITED_CHAT }, detailOpen: true }),
  "key-changed": (): VNode => h(KeyBannerMock, { chats: { ...CHATS, conversation: { ...ANA_CHAT, trust: "keyChanged", events: [] } }, name: ANA_CHAT.name }),
  "check-failed": (): VNode => h(KeyBannerMock, { chats: { ...CHATS, conversation: { ...ANA_CHAT, trust: "checkFailed", events: [] } }, name: ANA_CHAT.name, failed: true }),
  "key-question": (): VNode => h(KeyQuestionMock, { chats: CONVERSATION, name: VERIFY.name }),
  "key-question-call": (): VNode => h(KeyQuestionMock, { chats: CONVERSATION, name: VERIFY.name, room: CALL_ONE }),
  "call-key-changed": (): VNode => h(CallMock, { chats: CONVERSATION, room: { ...CALL_ONE, trust: "changed", keyChanged: true } }),
  "verify-digits": (): VNode => h(VerifyMock, { chats: CONVERSATION, fixture: VERIFY_DIGITS }),
  "call-one": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_ONE }),
  "call-group": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_GROUP }),
  "call-share": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_SHARE }),
  ...Object.fromEntries(Object.entries(SHARE_SCREENS).map(([name, room]) => [name, (): VNode => h(CallMock, { chats: CONVERSATION, room, fake: true })])),
  "call-answer": (): VNode => h(CallAnswerMock, { chats: CONVERSATION, ...CALL_INCOMING, room: CALL_ONE }),
  "call-faces": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_FACES }),
  "call-faces-strip": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_FACES_STRIP }),
  "call-speaker": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_SPEAKER }),
  "call-one-moved": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_ONE_MOVED }),
  "call-one-top-end": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_ONE_TOP_END }),
  "call-one-bottom-start": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_ONE_BOTTOM_START }),
  "call-one-hidden": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_ONE_HIDDEN }),
  "attachment-phases": (): VNode => h("div", { class: "app-frame", "data-sheet": "chat", style: { inlineSize: "300px", display: "grid", gridTemplate: "none / 300px", gap: "12px", justifyItems: "start", blockSize: "auto", overflow: "visible" } }, ATTACHMENT_PHASES.map((attachment) => h(AttachmentBody, { attachment, own: false }))),
  "call-crowd": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_CROWD }),
  "call-six": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_SIX }),
  "call-alone": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_ALONE }),
  "call-out": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_OUT }),
  "call-no-answer": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_NO_ANSWER }),
  "call-over": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_OVER }),
  "call-broken": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_BROKEN }),
  "call-incoming-voice": (): VNode => h(CallPhaseMock, { chats: CONVERSATION, ...CALL_INCOMING, status: "Ana Morel is calling", state: { ...CALL_INCOMING.state, video: false } }),
  "call-mini": (): VNode => h(CallMock, { chats: CONVERSATION, room: CALL_MINI }),
  "call-prejoin": (): VNode => h(CallPhaseMock, { chats: CONVERSATION, ...CALL_PREJOIN }),
  "call-incoming": (): VNode => h(CallPhaseMock, { chats: CONVERSATION, ...CALL_INCOMING }),
  signin: (): VNode => h(OAuthBackdrop, null, () => h(OAuthSignIn, { app: OAUTH_APP, account: OAUTH_ACCOUNT, switchable: true, appLink: "qxchat://oauth/consent?req=Zq3x9aR7mT2vK8pL" })),
  consent: (): VNode => h(OAuthBackdrop, null, () => h(OAuthConsent, { app: OAUTH_APP, account: OAUTH_ACCOUNT, profile: true })),
  "consent-picked": (): VNode => h(OAuthBackdrop, null, () => h(OAuthConsent, { app: OAUTH_APP, account: OAUTH_ACCOUNT, profile: true, chosen: ["name", "pronouns"] })),
  returning: (): VNode => h(OAuthBackdrop, null, () => h(OAuthStatus, { kind: "returning", app: OAUTH_APP })),
  "error-unknown-app": (): VNode => h(OAuthBackdrop, null, () => h(OAuthStatus, { kind: "unknown_client" })),
  "error-bad-redirect": (): VNode => h(OAuthBackdrop, null, () => h(OAuthStatus, { kind: "bad_redirect" })),
  "oidc-anonymous": (): VNode => h(OAuthBackdrop, null, () => h(OAuthAnonymous, { app: OAUTH_APP })),
  "oidc-registry": (): VNode => h(OAuthBackdrop, null, () => h(OAuthConsent, { app: OAUTH_APP, account: OAUTH_ACCOUNT, profile: true, registry: { since: "2 October 2026", witnesses: 3 } })),
  "oidc-registry-failed": (): VNode => h(OAuthBackdrop, null, () => h(OAuthStatus, { kind: "unlisted" })),
  "oidc-receipts": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => h(ConsentReceipts, { receipts: [
    { id: "r1", app: "Plume Notes", claims: ["sub", "name"], day: "14 Oct 2026", signed: true },
    { id: "r2", app: "Forgejo at git.example", claims: ["sub", "name", "picture", "pronouns"], day: "2 Sep 2026", signed: true },
    { id: "r3", app: "Penn ar Bed ferries", claims: ["sub"], day: "21 Jun 2026", signed: true },
  ] })),
  "oidc-qr": (): VNode => h(OAuthBackdrop, null, () => h(OAuthQr, { side: "computer", app: OAUTH_APP, code: "482913", qr: "qxchat://oauth/qr#s=Zq3x9aR7mT2vK8pLx4Wd" })),
  "oidc-qr-phone": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(OAuthQr, { side: "phone", app: OAUTH_APP, code: "482913", browser: "Firefox on Linux", claims: ["sub", "name"] })),
  "oidc-disclosure": (): VNode => h(OAuthBackdrop, null, () => h(OAuthDisclosure, { app: { name: "Harbour co-op", host: "coop.example" }, account: OAUTH_ACCOUNT, organisation: "Brest Sailing Association" })),
  "connected-apps": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => h(ConnectedApps, { apps: CONNECTED_APPS, nowMs: OAUTH_NOW })),
  "revoke-app": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => h(ConnectedApps, { apps: CONNECTED_APPS, nowMs: OAUTH_NOW, confirming: "forge" })),
  "my-bots": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => h(MyBots, { bots: MY_BOTS })),
  "bot-create": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => [h(MyBots, { bots: MY_BOTS }), h(BotForm, { open: true, initial: BOT_DRAFT })]),
  "bot-credentials": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => [h(MyBots, { bots: MY_BOTS }), h(BotCredentialsPage, { open: true, bot: BOT_DRAFT.name, credentials: BOT_CREDENTIALS })]),
  "bot-add": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(AddBotFlow, { open: true, bot: TIDE_CARD, places: ADMIN_PLACES })),
  "bot-add-where": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(AddBotFlow, { open: true, bot: TIDE_CARD, places: ADMIN_PLACES, start: { step: "where" } })),
  "bot-add-rooms": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(AddBotFlow, { open: true, bot: TIDE_CARD, places: ADMIN_PLACES, start: { step: "rooms", placeId: "p0" } })),
  "bot-add-perms": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(AddBotFlow, { open: true, bot: TIDE_CARD, places: ADMIN_PLACES, start: { step: "perms", placeId: "p0", rooms: ["general", "weather"] } })),
  "bot-add-custom": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(AddBotFlow, { open: true, bot: TIDE_CARD, places: ADMIN_PLACES, start: { step: "perms", placeId: "p0", rooms: ["general", "weather"], preset: "custom", permissions: ["read", "send", "delete"] } })),
  "bot-add-confirm": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(AddBotFlow, { open: true, bot: TIDE_CARD, places: ADMIN_PLACES, start: { step: "confirm", placeId: "p0", rooms: ["general", "weather"], preset: "readReply" } })),
  "bot-add-none": (): VNode => h(ChatsMock, { fixture: CHATS }, () => h(AddBotFlow, { open: true, bot: TIDE_CARD, places: [], start: { step: "where" } })),
  "bot-directory": (): VNode => h(SettingsMock, { fixture: CONTACTS_FIXTURE, detailOpen: true }, () => h(BotDirectory, { bots: DIRECTORY_BOTS })),
  "bot-directory-add": (): VNode => h(SettingsMock, { fixture: CONTACTS_FIXTURE, detailOpen: true }, () => [h(BotDirectory, { bots: DIRECTORY_BOTS }), h(AddBotFlow, { open: true, bot: TIDE_CARD, places: ADMIN_PLACES })]),
  "bot-invite": (): VNode => h(BotInviteLanding, { bot: TIDE_CARD, places: ADMIN_PLACES, appLink: "qxchat://bot/tide#k=Vb7Qm2xT9pLr4Zc8" }),
  "ker-bots": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => h(KerBots, { ker: "Finistère sailing", bots: KER_BOTS })),
  "ker-bots-remove": (): VNode => h(SettingsMock, { fixture: KER_FIXTURE, detailOpen: true }, () => h(KerBots, { ker: "Finistère sailing", bots: KER_BOTS, confirming: "rota" })),
  "bot-profile": (): VNode => h(ChatsMock, { fixture: { ...BOT_CHAT, profile: tideProfile(false) }, detailOpen: true }),
  "bot-profile-certified": (): VNode => h(ChatsMock, { fixture: { ...BOT_CHAT, profile: tideProfile(true) }, detailOpen: true }),
  "bot-message": (): VNode => h(ChatsMock, { fixture: BOT_CHAT, detailOpen: true }),
  "devportal-home": (): VNode => h(DevPortalMock, { page: "home" }, () => h(PortalHome, { apps: DEV_APPS, bots: PORTAL_BOTS.map((b) => b.bot), changes: PORTAL_CHANGES })),
  "devportal-home-new": (): VNode => h(DevPortalMock, { page: "home" }, () => h(PortalHome, { apps: [], bots: [], changes: PORTAL_CHANGES })),
  "devportal-apps": (): VNode => h(DevPortalMock, { page: "apps" }, () => h(PortalApps, { apps: DEV_APPS })),
  "devportal-apps-empty": (): VNode => h(DevPortalMock, { page: "apps" }, () => h(PortalApps, { apps: [] })),
  "devportal-new-app": (): VNode => h(DevPortalMock, { page: "apps" }, () => [h(PortalApps, { apps: DEV_APPS }), h(NewAppSheet, { open: true, initial: "Harbour log" })]),
  "devportal-app-general": portalApp(PLUME_APP),
  "devportal-app-signin": portalApp(PLUME_APP, { tab: "signin" }),
  "devportal-app-bot": portalApp(TIDE_APP, { tab: "bot" }),
  "devportal-app-nobot": portalApp(PLUME_APP, { tab: "bot" }),
  "devportal-app-keys": portalApp(PLUME_APP, { tab: "keys" }),
  "devportal-app-rotate": portalApp(PLUME_APP, { tab: "keys", rotating: PLUME_APP.keys[0] }),
  "devportal-secrets": (): VNode => h(DevPortalMock, { page: "apps" }, () => [h(AppDetail, { app: PLUME_APP, issuer: ISSUER, nowDay: NOW_DAY, tab: "keys" }), h(AppSecrets, { open: true, app: "Plume Notes", clientId: "app_3NfX8kq2Wv", clientSecret: "qxs1.9fKc2LmQ8vRt4WzX7bNp0sHj3dYe6uAg", registrationToken: "qxr1.Tq7Zp2Lk9Vn4Xc8Rm3Bw6Hs0Fd5Jy1Ge" })]),
  "devportal-app-danger": portalApp(TIDE_APP, { tab: "danger" }),
  "devportal-app-delete": portalApp(TIDE_APP, { tab: "danger", confirming: "delete" }),
  "devportal-invite": (): VNode => h(DevPortalMock, { page: "bots" }, () => h(InviteGenerator, { bot: TIDE_BOT, origin: ISSUER, inviteKey: "Vb7Qm2xT9pLr4Zc8", requests: TIDE_CARD.requests })),
  "devportal-bots": (): VNode => h(DevPortalMock, { page: "bots" }, () => h(PortalBots, { bots: PORTAL_BOTS })),
  "devportal-bots-empty": (): VNode => h(DevPortalMock, { page: "bots" }, () => h(PortalBots, { bots: [] })),
  "devportal-docs": (): VNode => h(DevPortalMock, { page: "docs" }, () => h(PortalDocs, { issuer: ISSUER, clientId: "app_3NfX8kq2Wv", redirect: "https://notes.example/callback" })),
  // Kêr: fixtures in ker/kerFixtures.ts.
  // "Add someone", its first choice.
  "add-someone": (): VNode => h("div", [h(ShellMock, { fixture: SHELL }), h(AddSomeone, { actions: ADD_ACTIONS, initialLink: "" })]),
  "ker-invite": (): VNode => h(KerInviteMock),
  "ker-home": (): VNode => h(KerHomeMock),
  "ker-settings": (): VNode => h(KerSettingsMock),
  ...ARRIVAL_SCREENS,
} satisfies Record<string, () => VNode>;

export type ScreenName = keyof typeof SCREENS;
export const isScreenName = (name: string): name is ScreenName => Object.hasOwn(SCREENS, name);
