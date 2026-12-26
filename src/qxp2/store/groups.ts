/**
 * Groups slice. The core checks every right, cap and policy rule; this
 * slice mirrors its views, forwards actions to the worker and reloads a
 * group when the core reports a change.
 */
import { reactive, readonly } from "vue";
import { call } from "../client";
import type {
  ConversationId,
  ExpiryTimer,
  GroupChange,
  GroupDetail,
  GroupKind,
  GroupLinkPreview,
  GroupView,
  MemberRef,
  MessageId,
  PollCreate,
  PollView
} from "../protocol";
import { avatarUrl } from "./avatars";
import { session } from "./session";
import { shownAccount, shownChat } from "./shown";

interface GroupsState {
  detail: Record<ConversationId, GroupDetail>;
  /** Polls of the loaded conversations, by message id. */
  polls: Record<MessageId, PollView>;
  /** A change of a member broke the policy: every member skipped it. */
  refusedBy: Record<ConversationId, MemberRef>;
  /** Names of members seen in each group, kept after they leave: the admin log and old messages still name them. */
  names: Record<ConversationId, Record<MemberRef, string>>;
  /** `blob:` URL of each loaded group's image; revoked when replaced. */
  images: Record<ConversationId, string>;
}

const state = reactive<GroupsState>({ detail: {}, polls: {}, refusedBy: {}, names: {}, images: {} });

function setImage(id: ConversationId, bytes: Uint8Array | null): void {
  const old = state.images[id];
  if (old) URL.revokeObjectURL(old);
  if (bytes) state.images[id] = avatarUrl(bytes);
  else Reflect.deleteProperty(state.images, id);
}

function groupOf(id: ConversationId): GroupView | null {
  return session.state.snapshot.groups.find((g) => g.conversation === id) ?? null;
}

async function load(id: ConversationId, account = shownAccount()): Promise<GroupDetail> {
  const detail = await call("groups.detail", { account, group: id });
  state.detail[id] = detail;
  setImage(id, detail.about.image);
  const names = (state.names[id] ??= {});
  for (const [member, name] of detail.names) names[member] = name;
  for (const m of detail.members) if (m.displayName) names[m.member] = m.displayName;
  return detail;
}

/** The image alone, for the chat list and the header of a group whose detail is not loaded. */
async function loadImage(id: ConversationId): Promise<void> {
  setImage(id, await call("groups.image", { account: shownAccount(), group: id }).catch(() => null));
}

async function change(id: ConversationId, what: GroupChange, account = shownAccount()): Promise<void> {
  session.setSnapshot(await call("groups.change", { account, group: id, change: what }));
  if (what.kind === "leave") {
    Reflect.deleteProperty(state.detail, id);
    setImage(id, null);
    return;
  }
  await load(id, account);
}

async function loadPoll(group: ConversationId, poll: MessageId, account = shownAccount()): Promise<void> {
  state.polls[poll] = await call("polls.view", { account, group, poll });
}

let wired = false;
function wire(): void {
  if (wired) return;
  wired = true;
  session.onEvents((events) => {
    for (const e of events) {
      if (e.type === "groupChangeRefused") state.refusedBy[e.conversation] = e.by;
      if ((e.type === "groupChanged" || e.type === "joinRequested") && state.detail[e.conversation]) {
        load(e.conversation).catch((error: unknown) => console.warn("group not reloaded", error));
      } else if (e.type === "groupChanged") void loadImage(e.conversation);
      if (e.type === "pollUpdated") loadPoll(e.conversation, e.poll).catch((error: unknown) => console.warn("poll not reloaded", error));
    }
  });
}

export const groups = {
  state: readonly(state),
  groupOf,
  /** Wires the events and reads the image of every group not loaded yet. */
  start(): void {
    wire();
    for (const g of session.state.snapshot.groups) if (!(g.conversation in state.images)) void loadImage(g.conversation);
  },
  load,
  /** Badges a member proved in this group, verified by the core. */
  badgesOf(id: ConversationId, member: MemberRef): readonly string[] {
    return state.detail[id]?.badges.find(([m]) => m === member)?.[1] ?? [];
  },
  /** The name a member chose when it joined (this tab keeps it after the member leaves). */
  nameOf(id: ConversationId, member: MemberRef): string | null {
    return state.names[id]?.[member] ?? null;
  },
  /** Makes the next group's keys ahead (about a second in WASM), so `create` returns at once. */
  prepare: (account = shownAccount()): Promise<null> => call("groups.prepare", { account }),
  async create(name: string, kind: GroupKind, account = shownAccount()): Promise<ConversationId> {
    const id = await call("groups.create", { account, name: name.trim(), kind });
    await session.refresh();
    return id;
  },
  /** Resolves with the group's title; the group appears once an admin accepts (at once without approval). */
  join: (link: string, name: string, account = shownAccount()): Promise<string> => call("groups.join", { account, link: link.trim(), name: name.trim() }),
  preview: (link: string, account = shownAccount()): Promise<GroupLinkPreview> => call("groups.preview", { account, link: link.trim() }),
  /** A new link; the open links of the detail are read again. */
  invite: async (id: ConversationId, uses: number, approval: boolean, days: number, account = shownAccount()): Promise<string> => {
    const link = await call("groups.invite", { account, group: id, uses, approval, days });
    await load(id, account);
    return link;
  },
  change,
  setTimer: (id: ConversationId, timer: ExpiryTimer, account = shownAccount()) => change(id, { kind: "timer", timer }, account),
  dismissRefused(id: ConversationId): void {
    Reflect.deleteProperty(state.refusedBy, id);
  },
  loadPoll,
  createPoll: (group: ConversationId, poll: PollCreate, account = shownAccount(), shown = shownChat()): Promise<MessageId> => call("polls.create", { account, onScreen: shown, group, poll }),
  async vote(group: ConversationId, poll: MessageId, choices: number, account = shownAccount()): Promise<void> {
    await call("polls.vote", { account, group, poll, choices });
    await loadPoll(group, poll, account);
  },
  async closePoll(group: ConversationId, poll: MessageId, account = shownAccount()): Promise<void> {
    await call("polls.close", { account, group, poll });
    await loadPoll(group, poll, account);
  },
  /** The group's image as a `blob:` URL, "" when none is loaded. */
  imageOf: (id: ConversationId): string => state.images[id] ?? "",
  memberSafety: (group: ConversationId, member: MemberRef, account = shownAccount()) => call("groups.memberSafety", { account, group, member }),
  async setVerified(group: ConversationId, member: MemberRef, verified: boolean, account = shownAccount()): Promise<void> {
    await call("groups.setVerified", { account, group, member, verified });
    await load(group, account);
  },
  shownBadges: (group: ConversationId, account = shownAccount()): Promise<string[]> => call("groups.shownBadges", { account, group }),
  setBadge: (group: ConversationId, badge: string, shown: boolean, account = shownAccount()): Promise<string[]> => call("groups.setBadge", { account, group, badge, shown }),
  reset(): void {
    for (const url of Object.values(state.images)) URL.revokeObjectURL(url);
    state.images = {};
    state.detail = {};
    state.polls = {};
    state.refusedBy = {};
    state.names = {};
  }
};
