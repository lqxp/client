/**
 * Fixture data for the Kêr screenshots: an invite preview,
 * the Kêr strip with a Kêr home, and the Kêr settings overview. Development
 * only, like the rest of src/ui/testing: nothing here reaches a release build.
 */
import { argbFromHex, Hct, hexFromArgb } from "@material/material-color-utilities";
import { call, campaign, chat, event, group, mic, settings, tag, volumeUp } from "@/ui/icons/symbols";
import type { SymbolPaths } from "@/ui/icons/symbols";
import type { NavItem } from "@/ui/m3/types";
import type { FrameText } from "@/shell/appFrame";

/**
 * The QxChat Kêr symbol: a hall with
 * a house on each side. The badge draws it with a mask on the 24 grid; here
 * it is one path on the 960 grid, holes wound the other way, so the nav
 * draws it like any other sign.
 */
export const kerSymbol: SymbolPaths = (() => {
  const d =
    "M480 -880L736 -624L736 -489.6L556 -309.6L556 -80L536 -80L536 -296L522 -330L488 -344L472 -344L438 -330L424 -296L424 -80L404 -80L404 -309.6L224 -489.6L224 -624Z" +
    "M420 -576A60 60 0 1 0 540 -576A60 60 0 1 0 420 -576Z" +
    "M32 -288L192 -448L352 -288L352 -80L32 -80ZM144 -256L144 -160L240 -160L240 -256Z" +
    "M608 -288L768 -448L928 -288L928 -80L608 -80ZM720 -256L720 -160L816 -160L816 -256Z";
  return { outlined: d, filled: d };
})();

export const KER_NAV: readonly NavItem[] = [
  { id: "chats", label: "Chats", icon: chat, badge: 3 },
  { id: "ker", label: "Kêr", icon: kerSymbol, badge: 2 },
  { id: "channels", label: "Channels", icon: campaign },
  { id: "calls", label: "Calls", icon: call },
  { id: "people", label: "People", icon: group },
  { id: "settings", label: "Settings", icon: settings, end: true },
];
export const KER_BAR = KER_NAV.filter((item) => item.id !== "people");
export const KER_TEXT: FrameText = { nav: "Main", newChat: "New chat", newChannel: "New channel" };

/** A Kêr's own icon: made-up flat shapes, as an admin would upload them. */
export type KerArt = "menhir" | "waves" | "pipes" | "words" | "pad" | "dawn";

export interface KerSummary {
  readonly id: string;
  readonly name: string;
  readonly art: KerArt;
  readonly unread?: boolean;
  readonly mentions?: number;
  readonly voice?: number;
  readonly verified?: boolean;
}

const KORRIGANED: KerSummary = { id: "korriganed", name: "Korriganed", art: "menhir", mentions: 2, voice: 4 };
const AOD: KerSummary = { id: "aod", name: "Kelc'h an Aod", art: "waves", unread: true, verified: true };
export const MY_KERS: readonly KerSummary[] = [
  KORRIGANED,
  AOD,
  { id: "bagad", name: "Bagad Enez Vaz", art: "pipes", voice: 2 },
  { id: "brezhoneg", name: "Brezhoneg bemdez", art: "words", unread: true },
  { id: "retro", name: "Kerne Retro", art: "pad" },
  { id: "surf", name: "Tarzh an Deiz surf", art: "dawn" },
];

/**
 * A role's colour is an anchor: the name takes the same hue at
 * tone 40 on light surfaces and tone 80 on dark ones, which keeps 4.5:1.
 */
export interface RoleTone {
  readonly light: string;
  readonly dark: string;
}
const tone = (seed: string): RoleTone => {
  const hct = Hct.fromInt(argbFromHex(seed));
  const at = (t: number) => hexFromArgb(Hct.from(hct.hue, Math.min(hct.chroma, 48), t).toInt());
  return { light: at(40), dark: at(80) };
};

export interface Role {
  readonly name: string;
  readonly colour: string | null;
  readonly members: number;
  readonly note: string;
}

export const ROLES: readonly Role[] = [
  { name: "Penn-bras", colour: "#b3402a", members: 3, note: "Admins · every right" },
  { name: "Gward", colour: "#0f7b6c", members: 6, note: "Moderators · bans, slow mode, pins" },
  { name: "Penn-strollad", colour: "#c27c0e", members: 11, note: "Raid leads · Stage speakers" },
  { name: "Kaner", colour: "#1f6fbf", members: 4, note: "Casters · Stage, Go Live" },
  { name: "Robot", colour: "#5f7380", members: 2, note: "Bots · post in #lan-signup" },
  { name: "Ezel", colour: null, members: 454, note: "Everyone · text and voice" },
];
export const roleTone = (role: string): RoleTone | null => {
  const colour = ROLES.find((r) => r.name === role)?.colour;
  return colour ? tone(colour) : null;
};

export interface Person {
  readonly name: string;
  readonly accent: string;
  readonly role?: string;
  readonly speaking?: boolean;
}

export type RoomKind = "text" | "voice" | "stage" | "announcements" | "event";
export const ROOM_ICON: Readonly<Record<RoomKind, SymbolPaths>> = { text: tag, voice: volumeUp, stage: mic, announcements: campaign, event };

export interface Room {
  readonly name: string;
  readonly kind: RoomKind;
  readonly unread?: number;
  readonly dot?: boolean;
  readonly detail?: string;
  readonly people?: readonly Person[];
  readonly more?: number;
  readonly selected?: boolean;
}

export interface Category {
  readonly name: string;
  readonly open: boolean;
  readonly rooms: readonly Room[];
}

const P = {
  maelys: { name: "Maëlys Le Gall", accent: "rose", role: "Penn-bras" },
  erwan: { name: "Erwan Kerhervé", accent: "blue", role: "Penn-strollad", speaking: true },
  soazig: { name: "Soazig Morvan", accent: "green", role: "Gward" },
  gwenn: { name: "Gwenn Tanguy", accent: "amber" },
  yann: { name: "Yann Le Bihan", accent: "teal", role: "Kaner" },
  nolwenn: { name: "Nolwenn Caradec", accent: "copper" },
  loic: { name: "Loïc Abgrall", accent: "olive" },
} as const satisfies Record<string, Person>;

const CATEGORIES: readonly Category[] = [
  {
    name: "Info",
    open: true,
    rooms: [
      { name: "announcements", kind: "announcements", dot: true, selected: true },
        ],
  },
  {
    name: "Kaozeal",
    open: true,
    rooms: [
      { name: "kaozeal", kind: "text", unread: 12 },
      { name: "lan-signup", kind: "text", unread: 3 },
      { name: "strategy", kind: "text" },
        ],
  },
  {
    name: "Voice",
    open: true,
    rooms: [
      { name: "Taol-kreiz", kind: "voice", people: [P.erwan, P.maelys, P.soazig, P.gwenn] },
      { name: "Raid night", kind: "voice", detail: "2 in call" },
        ],
  },
  {
    name: "Events",
    open: true,
    rooms: [
      { name: "Kerne cup final", kind: "stage", detail: "Live · 3 speakers · 96 listening" },
      { name: "LAN Landerneau", kind: "event", detail: "Sat 22 Nov · 38 going" },
    ],
  },
];

export const HOME = {
  ker: KORRIGANED,
  bucket: "201–500 members",
  invite: "Invite",
  more: "More",
  strip: "Your Kêrs",
  add: "Join or create a Kêr",
  pinned: {
    where: "Pinned in announcements",
    text: "LAN at Ti ar Vro, Landerneau, Saturday 22 November from 14:00. Bring your own screen. Sign up in #lan-signup by Thursday.",
    readBy: "Read by about 410",
  },
  picks: {
    title: "Your picks: what do you play?",
    body: "Each pick opens its rooms. Change them any time.",
    options: [
      { label: "Strategy", on: true },
      { label: "Shooters", on: false },
      { label: "Racing", on: true },
      { label: "Retro", on: true },
    ],
  },
  categories: CATEGORIES,
};

export interface Post {
  readonly author: Person;
  readonly time: string;
  readonly text: string;
  readonly readBy: string;
  readonly pinned?: boolean;
}

export const ANNOUNCEMENTS = {
  title: "announcements",
  subtitle: "Penn-bras post here. Everyone reads.",
  pinnedLabel: "Pinned",
  footnote: "Estimated from 32 members picked at random",
  closed: "Only Penn-bras can post in this room.",
  posts: [
    {
      author: P.maelys,
      time: "Tuesday 18:42",
      pinned: true,
      text: "LAN at Ti ar Vro, Landerneau, Saturday 22 November from 14:00. Bring your own screen. We have the tables, power strips and the wifi. Sign up in #lan-signup by Thursday, so we know how many crêpes to order.",
      readBy: "Read by about 410",
    },
    {
      author: P.yann,
      time: "Monday 21:05",
      text: "The Kerne cup final is on the Stage this Friday at 20:30. Erwan and I cast, Soazig runs the bracket. Ask the finalists a question in the room.",
      readBy: "Read by about 380",
    },
    {
      author: P.maelys,
      time: "2 November",
      text: "New rule: no links to cheats or cracked games, in any room. Gward will remove them and say why.",
      readBy: "Read by about 455",
    },
  ] satisfies Post[],
};

export const INVITE = {
  sheet: "Kêr invite",
  ker: AOD,
  seal: "Verified Kêr",
  bucket: "51–200 members",
  description: "Breton dance and music association in Lannilis. Weekly classes, a fest-noz every month, kan ha diskan on Thursdays. Beginners welcome.",
  rulesTitle: "Rules",
  rules: [
    "Be kind to beginners. Everyone danced their first gavotte once.",
    "Photos of members only with their consent.",
    "Fest-noz dates go in #deizioù, not in the chat.",
  ],
  allRules: "Read all 5 rules",
  hint: "Have QxChat installed? Open this invite there.",
  openApp: "Open in the app",
  getApp: "Get the app",
  join: "Join",
  listTitle: "Kêr",
  voice: (n: number) => `${n} in voice`,
  empty: "Choose a Kêr.",
};

export const SETTINGS = {
  title: "Korriganed settings",
  back: "Back",
  sections: ["Overview", "General", "Rooms and categories", "Roles", "Onboarding and rules", "Invites", "Moderation", "Bots", "Directory", "Partners", "Admin log", "Danger zone"],
  roles: { title: "Roles", add: "New role", hoisted: "Shown apart in the member list", people: (n: number) => (n === 1 ? "1 member" : `${n} members`) },
  rooms: {
    title: "Rooms",
    summary: "8 of 48 rooms, in 4 categories",
    admins: "Admins are in every room, and members can see that.",
    add: "New room",
    rows: [
      { name: "Info", rooms: "announcements", icon: campaign },
      { name: "Kaozeal", rooms: "kaozeal · lan-signup · strategy", icon: tag },
      { name: "Voice", rooms: "Taol-kreiz · Raid night", icon: volumeUp },
      { name: "Events", rooms: "Kerne cup final · LAN Landerneau", icon: event },
    ],
  },
  invites: {
    title: "Invites",
    approval: "Ask before letting people in",
    approvalDetail: "An admin or a Gward approves each request.",
    waiting: "3 people waiting",
    waitingDetail: "Bleunvenn, Kristen and Ronan accepted the rules.",
    approveAll: "Approve all",
    copy: "Copy link",
    links: [
      { name: "Main link", detail: "Until revoked · 312 joins" },
      { name: "LAN flyer", detail: "Ends 30 November · 41 joins" },
    ],
  },
};
