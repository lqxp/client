/**
 * Screens for the screenshot harness:
 * forward, forwarded mark, pins, ticks, "Not sent yet", message info, delete
 * for me, Markdown, message search. `actsScreens` is called from
 * screenFixtures.ts with its helpers (a plain import would be circular).
 * `ACTS_STEPS` is what a person does on each screen before the picture
 * (actsShots.browser.test.ts). Development only.
 */
import { defineAsyncComponent, h, type VNode } from "vue";
import type { ChatsFixture } from "./screenFixtures";
import type { ConversationFixture } from "./screenFixtures";
import type { ContactView, ErrorCode, GroupView } from "@/qxp2/protocol";
import type { MemberView, MessageView } from "@/features/chat/types";
import type { VoiceNoteState } from "@/features/voice/useVoiceNote";
import { NEVER, refuse, type Handlers } from "./fakeWorker";

export interface ActsSpec {
  fixture: ChatsFixture;
  calls?: Handlers;
  contacts?: ContactView[];
  groups?: GroupView[];
  /** conversation id -> contact key -> name (what a group's members called themselves). */
  names?: Record<string, Record<string, string>>;
  group?: GroupView | null;
  detailOpen?: boolean;
  pinned?: boolean;
  pinsFull?: boolean;
  forward?: MessageView;
  info?: MessageView;
  search?: boolean | "all";
  undo?: boolean;
  refused?: ErrorCode;
  voice?: Partial<VoiceNoteState>;
}

export type Step = readonly ["click" | "rclick" | "fill" | "wait" | "clickn", string, (string | number)?];

const ActsMock = defineAsyncComponent(() => import("./ActsMock.vue"));

export interface ActsHelpers {
  at: (hours: number, minutes: number, daysAgo?: number) => number;
  msg: (id: string, author: MemberView, sentAtMs: number, body: MessageView["body"], more?: Partial<MessageView>) => MessageView;
  text: (value: string) => MessageView["body"];
  ME: MemberView;
  ANA: MemberView;
  BEN: MemberView;
  LEO: MemberView;
  SOFIA: MemberView;
  IVAN: MemberView;
  CHATS: ChatsFixture;
  ANA_CHAT: ConversationFixture;
  GROUP_CHAT: ConversationFixture;
}

/** A contact key as the core writes it: 43 characters of base64url. */
const key = (name: string): string => `${name}_`.repeat(43).slice(0, 43);
const MINUTE = 60_000;

export const ACTS_STEPS: Record<string, readonly Step[]> = {};
/** Every screen of this file, filled when `actsScreens` runs. */
export const ACTS_NAMES: string[] = [];
const steps = (name: string, ...list: Step[]): string => {
  ACTS_STEPS[name] = list;
  return name;
};
const MSG = '[data-message-id="m2"]';

export function actsScreens(x: ActsHelpers) {
  const { at, msg, text, ME, ANA, BEN, LEO } = x;
  const now = Date.now();

  /* ---- seeds ---- */
  const contact = (id: string, name: string, more: Partial<ContactView> = {}): ContactView => ({ conversation: id as ContactView["conversation"], displayName: name, verified: false, blocked: false, state: "active", keyChanged: false, keyChangedMs: undefined, checkFailed: false, createdMs: now - 9e8, ...more });
  const group = (id: string, name: string, ownRole?: GroupView["ownRole"], kind: GroupView["kind"] = "community"): GroupView => ({
    conversation: id as GroupView["conversation"], name, kind, timer: "off", members: 12, devices: 14, epoch: 3, removed: false, locked: false, slowModeS: 0, ...(ownRole ? { ownRole } : {}),
  });
  const CONTACTS = [contact("c-ana", "Ana Morel"), contact("c-leo", "Léo Martin"), contact("c-sofia", "Sofia Kowalska"), contact("c-noah", "Noah Weber"), contact("c-ivan", "Ivan Petrov"), contact("c-blocked", "Blocked Person", { blocked: true })];
  const GROUPS = [group("g-design", "Design team", "moderator"), group("g-family", "Family", undefined, "classic")];
  const MANY = Array.from({ length: 11 }, (_, i) => contact(`c-n${i}`, ["Ana Morel", "Léo Martin", "Sofia Kowalska", "Noah Weber", "Ivan Petrov", "Mia Laurent", "Ben Okafor", "Chloé Bernard", "Tomás Silva", "Yara Haddad", "Priya Nair"][i] ?? `Chat ${i}`));
  const LONG_NAMES = [
    contact("c-l1", "Alexandrina Wilhelmina Konstantinopoulos-Fitzgerald of the Eastern Harbour Sailing Association"),
    contact("c-l2", "Ana Morel"),
  ];
  const MEMBERS = ["Ben Okafor", "Léo Martin", "Sofia Kowalska", "Ivan Petrov", "Chloé Bernard", "Tomás Silva", "Yara Haddad", "Priya Nair", "Noah Weber", "Ana Morel"];
  const NAMES = { "c-ana": Object.fromEntries(MEMBERS.map((n) => [key(n.split(" ")[0] ?? n), n])) };

  /* ---- core messages (what the worker answers; decoded like the real ones) ---- */
  const core = (id: string, who: string, body: string, ms: number, more: Record<string, unknown> = {}) => ({
    id, conversation: "c-ana", author: who === "me" ? "me" : { peer: { leaf: 1, contactKey: key(who) } },
    content: { type: "text", body }, sentAtMs: ms, status: "read", delivery: { state: "included" }, edited: false, pinned: true, saved: false, threadReplies: 0, reactions: [], ...more,
  });
  const voice = (id: string, ms: number) => core(id, "Ana", "", ms, { content: { type: "attachment", kind: "voice", size: 41_872, expiresMs: ms + 9e9, hasThumbnail: false } });
  const PIN_TEXTS = [
    "Dinner is at 20:00 at the harbour, bring the contract", "The new call screens are approved", "Wi-Fi: the password is on the fridge", "Stand-up moved to 10:30",
    "Release 0.9 on Thursday", "Slides are in the shared folder", "Parking is full, take the tram", "Ana is off on Friday", "Retro notes are pinned here", "Do not forget to verify each other",
  ];
  const pinsOf = (n: number) => PIN_TEXTS.slice(0, n).map((body, i) => core(`pin${i}`, i % 2 ? "Ana" : "me", body, at(9, i)));
  const LONG_TEXT = "Sending the slides tonight, after the call with the Brest harbour office, together with the revised contract, the tide tables for the whole of next week and the photos from the boat, so nobody has to ask twice";

  /* ---- conversation fixtures ---- */
  const conv = (messages: readonly MessageView[], over: Partial<ChatsFixture> = {}, convOver: Partial<ConversationFixture> = {}): ChatsFixture => ({
    ...x.CHATS, ...over, conversation: { ...x.ANA_CHAT, events: [], typing: "", messages, ...convOver },
  });
  const BASE = [
    msg("m1", ANA, at(10, 57), text("Did you get a chance to look at the new call screens?")),
    msg("m2", ANA, at(10, 58), text("The gallery feels much calmer than before")),
    msg("m3", ME, at(11, 1), text("Yes. Tiles no longer jump when someone talks."), { receipt: { tick: "read", seenBy: null } }),
  ];
  const groupConv = (messages: readonly MessageView[]): ChatsFixture => ({ ...x.CHATS, activeId: "design", conversation: { ...x.GROUP_CHAT, messages } });
  const GROUP_BASE = [msg("g1", BEN, at(14, 18), text("@Mia can you check the call layout?")), msg("m2", LEO, at(14, 20), text("The pre-join screen has the mic meter now"))];
  const own = (id: string, ms: number, body: string, tick: "sending" | "sent" | "delivered" | "read", more: Partial<MessageView> = {}) =>
    msg(id, ME, ms, text(body), { status: tick === "sending" ? "queued" : tick === "sent" ? "sent" : "included", receipt: { tick, seenBy: null }, ...more });

  const a = (spec: ActsSpec) => (): VNode => h(ActsMock, { spec: { contacts: CONTACTS, groups: GROUPS, names: NAMES, ...spec } });
  const FWD = msg("m2", ANA, at(10, 58), text("The gallery feels much calmer than before"));
  const info = { file: false, thumbnail: false };
  const copy = (n: number) => Array.from({ length: n }, (_, i) => ({ source: "m2", conversation: `c-n${i}`, message: `copy${i}` }));
  const pick = (...n: number[]): Step[] => n.map((i) => ["clickn", "[data-forward-target]", i] as const);
  const send: Step = ["click", "[data-forward-send]"];
  const forwardScreen = (name: string, spec: Partial<ActsSpec>, ...s: Step[]): [string, () => VNode] => [steps(name, ...s), a({ fixture: conv(BASE), forward: FWD, ...spec })];

  /* ---- receipts info ---- */
  const infoOf = (m: MessageView, recipients: object[]) => ({ message: m.id, status: m.status === "queued" ? "sending" : "read", sentAtMs: m.sentAtMs, recipients });
  const OWN_INFO = own("m3", at(11, 1), "Yes. Tiles no longer jump when someone talks.", "read");
  const t0 = at(11, 1);
  const GROUP_OWN = msg("g3", ME, at(14, 21), text("Looks good, the stage keeps its size now"), {
    receipt: { tick: "read", seenBy: MEMBERS.map((n, i) => ({ id: n, displayName: n, avatarSrc: "", accent: (["blue", "teal", "green", "rose", "olive"] as const)[i % 5] ?? "blue" })) },
  });

  /* ---- Markdown ---- */
  const md = (name: string, body: string, ...s: Step[]): [string, () => VNode] => [
    steps(name, ...s),
    a({ fixture: conv([BASE[0] as MessageView, msg("m2", ME, at(11, 5), { kind: "text", text: body, format: "markdown" }, { receipt: { tick: "read", seenBy: null } })]) }),
  ];
  const CODE = "```ts\n// Ticks come from the core\nexport function tickOf(m: Message): Tick {\n  const n: number = 42;\n  if (m.status === \"queued\") return \"sending\";\n  return `read ${n} times` + (m.pinned ? \" and pinned\" : \"\");\n}\n```\n```rust\nfn main() {\n    let key = \"x\".repeat(64);\n    println!(\"{key} a very long line that goes on and on and on and on and on and on and on\");\n}\n```";
  const TABLE = "| Feature | State | Where it runs | Owner | Notes about the long column |\n|:--|:-:|--:|---|---|\n| Forward | done | web and app | acts | up to 8 chats at once, files never to groups |\n| Pins | done | web and app | acts | 10 per chat, groups need moderator |\n| Search | done | on this device | md | paged by 30 |";

  /* ---- search ---- */
  const hit = (i: number, who: string, body: string, conversation = "c-ana") => core(`s${i}`, who, body, now - i * 3_600_000 * 7, { conversation, pinned: false });
  const hitsFor = (n: number, word: string, conversation = "c-ana") => Array.from({ length: n }, (_, i) => hit(i, i % 3 === 0 ? "me" : "Ana", `Message ${i}: the ${word} is ready, ${i % 2 ? "see you at six" : "slides tonight"}`, conversation));
  const searchCalls = (total: number, word = "slides"): Handlers => ({
    "search.messages": (args: Record<string, unknown>) => {
      const offset = Number(args["offset"]);
      const limit = Number(args["limit"]);
      return { messages: hitsFor(total, word).slice(offset, offset + limit) };
    },
  });
  const SEARCH_IN = "[data-msg-search-input]";
  const voiceBody = (waveform: number[]): MessageView["body"] => ({
    kind: "attachment",
    attachment: { kind: "voice", name: null, size: 41_872, full: { phase: "ready", show: "voice", url: null }, preview: null, durationMs: 7_000, waveform },
  });
  const chatsFor = (name: string, calls: Handlers, query: string, over: Partial<ActsSpec> = {}): [string, () => VNode] => [
    steps(name, ["fill", SEARCH_IN, query], ["wait", "", 700]),
    a({ fixture: { ...x.CHATS, conversation: null, activeId: null }, search: "all", calls, detailOpen: false, ...over }),
  ];
  const sheetSearch = (name: string, calls: Handlers, query: string, ...more: Step[]): [string, () => VNode] => [
    steps(name, ...(query ? ([["fill", SEARCH_IN, query], ["wait", "", 700]] as Step[]) : []), ...more),
    a({ fixture: conv(BASE), search: true, calls, detailOpen: false }),
  ];

  const entries: [string, () => VNode][] = [
    /* forward sheet */
    forwardScreen("forward-populated", { calls: { "conversations.forwardInfo": info } }, ...pick(0, 2)),
    forwardScreen("forward-empty", { contacts: [], groups: [], calls: { "conversations.forwardInfo": info } }),
    forwardScreen("forward-loading", { calls: { "conversations.forwardInfo": NEVER } }),
    forwardScreen("forward-refused", { calls: { "conversations.forwardInfo": refuse("notFound") } }),
    forwardScreen("forward-error", { calls: { "conversations.forwardInfo": refuse("internal") } }),
    forwardScreen("forward-file-not-here", { forward: msg("m4", ME, at(11, 2), { kind: "attachment", attachment: { kind: "file", name: "contract.pdf", size: 48_000, full: { phase: "remote" }, preview: null } }), calls: { "conversations.forwardInfo": { file: true, thumbnail: false } } }),
    forwardScreen("forward-max", { contacts: MANY, groups: [], calls: { "conversations.forwardInfo": info } }, ...pick(0, 1, 2, 3, 4, 5, 6, 7)),
    forwardScreen("forward-long-names", { contacts: LONG_NAMES, groups: [], calls: { "conversations.forwardInfo": info } }, ...pick(0)),
    forwardScreen("forward-sending", { calls: { "conversations.forwardInfo": info, "conversations.forward": NEVER } }, ...pick(0, 1), send, ["wait", "", 300]),
    forwardScreen("forward-success", { calls: { "conversations.forwardInfo": info, "conversations.forward": copy(2) } }, ...pick(0, 1), send, ["wait", "", 600]),
    forwardScreen("forward-refused-send", { calls: { "conversations.forwardInfo": info, "conversations.forward": refuse("tooLarge") } }, ...pick(0, 1), send, ["wait", "", 400]),

    /* forwarded mark */
    ["forwarded-mark", a({ fixture: conv([msg("f1", ANA, at(10, 57), text("Dinner is at 20:00 at the harbour"), { forwarded: true }), msg("f2", ME, at(11, 1), text("Thanks, passing it on"), { forwarded: true, receipt: { tick: "read", seenBy: null } }), msg("f3", ANA, at(11, 3), text("Not forwarded, for contrast"))]) })],
    ["forwarded-long", a({ fixture: conv([msg("f1", ANA, at(10, 57), text(LONG_TEXT), { forwarded: true }), msg("f2", ME, at(11, 1), text(LONG_TEXT), { forwarded: true, receipt: { tick: "delivered", seenBy: null } })]) })],

    /* pinned bar */
    ["pinned-bar-none", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": [] } })],
    ["pinned-bar-one", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": pinsOf(1) } })],
    ["pinned-bar-several", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": pinsOf(3) } })],
    [steps("pinned-bar-next", ["click", "[data-pinned-bar]"]), a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": pinsOf(3) } })],
    ["pinned-bar-ten", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": pinsOf(10) } })],
    ["pinned-bar-long", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": [core("pin0", "Ana", LONG_TEXT, at(9, 0))] } })],
    ["pinned-bar-voice", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": [voice("pin0", at(9, 0))] } })],
    ["pinned-bar-loading", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": NEVER } })],
    ["pinned-bar-error", a({ fixture: conv(BASE), pinned: true, calls: { "pins.list": refuse("notFound") } })],
    ["pinned-bar-full", a({ fixture: conv(BASE), pinned: true, pinsFull: true, calls: { "pins.list": pinsOf(10) } })],
    ["pinned-mark", a({ fixture: conv([BASE[0] as MessageView, msg("m2", ANA, at(10, 58), text("The gallery feels much calmer than before"), { pinned: true })]), pinned: true, calls: { "pins.list": pinsOf(1) } })],

    /* pin / unpin action in the message menu */
    [steps("pin-menu-direct", ["rclick", MSG]), a({ fixture: conv(BASE) })],
    [steps("pin-menu-unpin", ["rclick", MSG]), a({ fixture: conv([BASE[0] as MessageView, msg("m2", ANA, at(10, 58), text("The gallery feels much calmer than before"), { pinned: true })]) })],
    [steps("pin-menu-group-moderator", ["rclick", MSG]), a({ fixture: groupConv(GROUP_BASE), group: group("g-design", "Design team", "moderator") })],
    [steps("pin-menu-group-member", ["rclick", MSG]), a({ fixture: groupConv(GROUP_BASE), group: group("g-design", "Design team") })],

    /* ticks */
    ...(["sending", "sent", "delivered", "read"] as const).map((tick): [string, () => VNode] => [`ticks-${tick}`, a({ fixture: conv([BASE[0] as MessageView, BASE[1] as MessageView, own("m3", at(11, 1), "Yes. Tiles no longer jump when someone talks.", tick), own("m4", at(11, 2), "And the ring changes shape instead", tick)]) })]),
    ["ticks-group-seen", a({ fixture: groupConv([...GROUP_BASE, GROUP_OWN]) })],

    /* not sent yet */
    ["not-sent-minutes", a({ fixture: conv([...BASE.slice(0, 2), own("m3", now - 3 * MINUTE, "Sending the slides tonight", "sending")]) })],
    ["not-sent-hours", a({ fixture: conv([...BASE.slice(0, 2), own("m3", now - 135 * MINUTE, "Sending the slides tonight", "sending")]) })],
    ["not-sent-long", a({ fixture: conv([...BASE.slice(0, 2), own("m3", now - 7 * MINUTE, LONG_TEXT, "sending")]) })],
    [steps("not-sent-menu", ["rclick", '[data-message-id="m3"]']), a({ fixture: conv([...BASE.slice(0, 2), own("m3", now - 3 * MINUTE, "Sending the slides tonight", "sending")]) })],
    ["not-sent-offline", a({ fixture: conv([...BASE.slice(0, 2), own("m3", now - 3 * MINUTE, "Sending the slides tonight", "sending")], { network: "waiting" }) })],
    ["sending-recent", a({ fixture: conv([...BASE.slice(0, 2), own("m3", now - 5_000, "Sending the slides tonight", "sending")]) })],

    /* message info */
    ["info-sent", a({ fixture: conv(BASE), info: OWN_INFO, calls: { "conversations.messageInfo": infoOf(OWN_INFO, [{ delivered: false, read: false }]) } })],
    ["info-delivered", a({ fixture: conv(BASE), info: OWN_INFO, calls: { "conversations.messageInfo": infoOf(OWN_INFO, [{ delivered: true, read: false, deliveredAtMs: t0 + 4_000 }]) } })],
    ["info-read", a({ fixture: conv(BASE), info: OWN_INFO, calls: { "conversations.messageInfo": infoOf(OWN_INFO, [{ delivered: true, read: true, deliveredAtMs: t0 + 4_000, readAtMs: t0 + 95_000 }]) } })],
    ["info-loading", a({ fixture: conv(BASE), info: OWN_INFO, calls: { "conversations.messageInfo": NEVER } })],
    ["info-error", a({ fixture: conv(BASE), info: OWN_INFO, calls: { "conversations.messageInfo": refuse("notFound") } })],
    ["info-group-many", a({ fixture: groupConv([...GROUP_BASE, GROUP_OWN]), info: GROUP_OWN, calls: { "conversations.messageInfo": infoOf(GROUP_OWN, MEMBERS.map((n, i) => ({ member: key(n.split(" ")[0] ?? n), delivered: true, read: i < 7, deliveredAtMs: t0 + i * 1_000, ...(i < 7 ? { readAtMs: t0 + 60_000 + i * 9_000 } : {}) }))) } })],
    [steps("info-menu", ["rclick", '[data-message-id="m3"]']), a({ fixture: conv(BASE) })],

    /* delete for me */
    ["delete-undo", a({ fixture: conv(BASE.slice(0, 2)), undo: true })],
    ["delete-refused", a({ fixture: conv([...BASE.slice(0, 2), own("m3", now - 5_000, "Still sending", "sending")]), refused: "notEditable" })],
    [steps("delete-menu", ["rclick", MSG]), a({ fixture: conv(BASE) })],

    /* voice notes */
    ["voice-held", a({ fixture: conv(BASE), voice: { phase: "held", ms: 1_650, levels: [0.1, 0.5, 0.9, 0.4] } })],
    ["voice-cancelling", a({ fixture: conv(BASE), voice: { phase: "held", ms: 1_650, willCancel: true, levels: [0.1, 0.5, 0.9, 0.4] } })],
    ["voice-locked", a({ fixture: conv(BASE), voice: { phase: "locked", ms: 4_200, levels: [0.1, 0.5, 0.9, 0.4] } })],
    ["voice-confirm", a({ fixture: conv(BASE), voice: { phase: "locked", ms: 8_000, confirming: true } })],
    ["voice-denied", a({ fixture: conv(BASE), voice: { phase: "denied" } })],
    ["voice-unsupported", a({ fixture: conv(BASE), voice: { phase: "unsupported" } })],
    ["voice-error", a({ fixture: conv(BASE), voice: { phase: "error" } })],
    ["voice-limit", a({ fixture: conv(BASE), voice: { phase: "locked", ms: 900_000, atLimit: true } })],
    ["voice-playback", a({ fixture: conv([msg("v1", ANA, at(11, 0), voiceBody([0, 30, 80, 180, 255, 90, 20])), msg("v2", ME, at(11, 1), voiceBody([20, 120, 240, 160, 60]), { receipt: { tick: "read", seenBy: null } })]) })],

    /* Markdown */
    md("md-basic", "**Bold**, *italic*, ~~struck~~, `inline code` and a ||secret plan|| in one line.\n\n# A heading\n> A quote\n\n- first\n- second\n\n1. one\n2. two"),
    md("md-spoiler-revealed", "The answer is ||forty-two|| and the other is ||seventeen||.", ["click", "[data-spoiler]"], ["wait", "", 300]),
    md("md-code-long", CODE),
    md("md-table-wide", TABLE),
    md("md-link-open", "Read [the release notes](https://example.org/releases/0.9) before Thursday.", ["click", ".md-link"], ["wait", "", 300]),
    md("md-link-long", "See [https://example.org/a/very/long/path/that/goes/on/and/on/and/on/and/on/and/on/and/on/index.html?with=query&and=more](https://example.org/a/very/long/path/that/goes/on/and/on/and/on/and/on/and/on/and/on/index.html?with=query&and=more)", ["click", ".md-link"], ["wait", "", 300]),
    md("md-image-link", "![the harbour at dusk](https://example.org/harbour.jpg) and a normal [link](https://example.org)."),
    md("md-hostile", "<script>alert(1)</script> <img src=x onerror=alert(1)> [click me](javascript:alert(1)) [data](data:text/html,<b>x</b>) **<b>nested</b>** `</code>` &lt;b&gt;"),
    md("md-long-word", `A very long unbroken word: ${"Konstantinopolitanischer".repeat(5)} and a long url https://example.org/${"segment/".repeat(14)}end`),

    /* message search sheet */
    sheetSearch("search-empty", searchCalls(0), ""),
    sheetSearch("search-hint", searchCalls(0), "a"),
    sheetSearch("search-none", searchCalls(0), "zzzz"),
    sheetSearch("search-results", searchCalls(4), "slides"),
    sheetSearch("search-many", searchCalls(75), "slides"),
    sheetSearch("search-many-more", searchCalls(275), "slides", ["click", "[data-msg-search-more]"], ["wait", "", 500]),
    sheetSearch("search-loading", { "search.messages": NEVER }, "slides"),
    sheetSearch("search-loading-more", { "search.messages": (args: Record<string, unknown>) => (Number(args["offset"]) === 0 ? { messages: hitsFor(200, "slides") } : NEVER) }, "slides", ["click", "[data-msg-search-more]"], ["wait", "", 300]),
    sheetSearch("search-failed", { "search.messages": refuse("internal") }, "slides"),
    sheetSearch("search-long-text", { "search.messages": { messages: [hit(1, "Ana", `${LONG_TEXT}. ${LONG_TEXT}`), hit(2, "me", "Unbroken: " + "slides".repeat(30))] } }, "slides"),

    /* chats-list search hits */
    chatsFor("chats-search-hits", { "search.messages": { messages: [hit(1, "Ana", "Sending the slides tonight", "c-ana"), hit(2, "Ben", "The slides are in the shared folder", "g-design"), hit(3, "me", "Which slides?", "c-leo"), hit(4, "Ivan", "slides slides slides", "c-ivan")] } }, "slides"),
    chatsFor("chats-search-none", searchCalls(0), "zzzz"),
    chatsFor("chats-search-loading", { "search.messages": NEVER }, "slides"),
    chatsFor("chats-search-many", searchCalls(75), "slides"),
    chatsFor("chats-search-failed", { "search.messages": refuse("internal") }, "slides"),
    chatsFor("chats-search-hint", searchCalls(0), "a"),
  ];
  ACTS_NAMES.length = 0;
  ACTS_NAMES.push(...entries.map(([name]) => name));
  return Object.fromEntries(entries);
}
