/**
 * Channel slice: the configuration's public channel and the user-created
 * channels this account follows. The worker reads a channel only while its
 * screen is open (`id`: `null` is the default channel); posts are reloaded
 * when the core says a channel changed (added, removed, withdrawn or
 * restored posts, certificates, alarms).
 */

import { computed, reactive, readonly } from "vue";
import { call, errorCode } from "../client";
import {
  CHANNEL_PAGE_LIMIT,
  type AccountId,
  type ChannelModeratorView,
  type ChannelPage,
  type ChannelPostView,
  type ChannelRole,
  type ChannelStatusView,
  type ErrorCode
} from "../protocol";
import { session } from "./session";
import { shownAccount } from "./shown";
import { moderatorIdOf } from "./channelRules";
import { startModeratorRefresh, stopModeratorRefresh } from "./moderatorTimer";

interface ChannelState {
  /** The channel screen is shown. */
  open: boolean;
  /** The channel on screen: `null` is the default channel. */
  id: string | null;
  /** The loaded window: the newest posts, older pages added on demand. */
  posts: ChannelPostView[];
  /** Index to ask older posts from; `null` once the first post is loaded. */
  before: number | null;
  /** Why the last read failed; the posts shown stay as they were until the next one. */
  error: ErrorCode | null;
  /** The user-created channels this account follows, in the order followed. */
  followed: ChannelStatusView[];
  /** Our part in each followed channel; no entry or `null`: a follower. */
  roles: Record<string, ChannelRole | null>;
  /** The followed list was read at least once. */
  loaded: boolean;
  /** Moderators of the channel on screen, as its verified log shows them. */
  moderators: ChannelModeratorView[];
  /** Our moderator id in the channel on screen (owner and moderators); `null` for a follower. */
  mine: string | null;
  /** The last thing done, for the snackbar; empty when none is shown. */
  note: string;
}

const state = reactive<ChannelState>({ open: false, id: null, posts: [], before: null, error: null, followed: [], roles: {}, loaded: false, moderators: [], mine: null, note: "" });

/** Why a read failed, unless another account is on screen by now. */
function failed(err: unknown, account: AccountId | null): void {
  if (account === shownAccount()) state.error = errorCode(err);
}

/** The client keeps the latest 2 000 posts: ten full pages at most. */
const MAX_PAGE_CALLS = 10;

/** Reloads the newest posts back to the oldest one loaded, so the window keeps its size. */
async function reload(account = shownAccount()): Promise<void> {
  const oldest = state.posts[0]?.index;
  const id = state.id;
  let posts: ChannelPostView[] = [];
  let before: number | null = null;
  try {
    for (let calls = 0; calls < MAX_PAGE_CALLS; calls++) {
      const page: ChannelPage = await call("channel.posts", { account, before: calls === 0 ? null : before, limit: CHANNEL_PAGE_LIMIT, channel: id });
      posts = [...page.posts, ...posts];
      before = page.before ?? null;
      if (before === null || oldest === undefined || posts.some((p) => p.index <= oldest)) break;
    }
  } catch (err) {
    failed(err, account);
    return;
  }
  // The user moved to another channel while this read ran.
  if (id !== state.id) return;
  state.error = null;
  state.posts = posts;
  state.before = before;
}

async function loadOlder(account = shownAccount()): Promise<boolean> {
  if (state.before === null) return false;
  try {
    const page = await call("channel.posts", { account, before: state.before, limit: CHANNEL_PAGE_LIMIT, channel: state.id });
    state.posts = [...page.posts, ...state.posts];
    state.before = page.before ?? null;
    return page.posts.length > 0;
  } catch (err) {
    failed(err, account);
    return false;
  }
}

/** Rereads the followed channels and our part in each. */
async function refreshFollowed(account = shownAccount()): Promise<void> {
  try {
    const followed = await call("channel.followed", { account });
    const roles: Record<string, ChannelRole | null> = {};
    for (const c of followed) roles[c.channel] = await call("channel.role", { account, channel: c.channel });
    state.followed = followed;
    state.roles = roles;
    state.loaded = true;
  } catch (err) {
    failed(err, account);
  }
}

/** Moderators of the channel on screen, and which one is ours. */
async function refreshModerators(account = shownAccount()): Promise<void> {
  const id = state.id;
  if (id === null) {
    state.moderators = [];
    state.mine = null;
    return;
  }
  try {
    const role = state.roles[id] ?? (await call("channel.role", { account, channel: id }));
    state.roles[id] = role;
    const [moderators, key] = await Promise.all([call("channel.moderators", { account, channel: id }), role ? call("channel.moderatorKey", { account, channel: id }) : Promise.resolve(null)]);
    if (id !== state.id) return;
    state.moderators = moderators;
    state.mine = key === null ? null : await moderatorIdOf(key);
  } catch (err) {
    failed(err, account);
  }
}

async function refresh(account = shownAccount()): Promise<void> {
  await Promise.all([reload(account), refreshFollowed(account)]);
  await refreshModerators(account);
}

/**
 * After our own post or removal the new head still has to be signed and
 * cosigned: the screen asks again a few times, until the log shows a change.
 */
async function settle(changed: () => boolean, account: AccountId | null): Promise<void> {
  for (let tries = 0; tries < 12 && state.open && account === shownAccount(); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await reload(account);
    if (changed()) return;
  }
}

let wired = false;

function wire(): void {
  if (!wired) {
    wired = true;
    session.onEvents((events) => {
      if (events.some((e) => e.type === "channelUpdated")) void (state.open ? refresh() : refreshFollowed());
      else if (state.open && events.some((e) => e.type === "alarm" && e.alarm.startsWith("channel-"))) void reload();
    });
  }
  // A moderator's certificate can arrive while no `channelUpdated` is emitted
  // (the reader caught up silently); re-read our part and the moderators.
  startModeratorRefresh(() => state.open, () => void refreshModerators());
}

const current = computed(() => (state.id === null ? session.state.snapshot.channel : (state.followed.find((c) => c.channel === state.id) ?? null)));
const role = computed(() => (state.id === null ? null : (state.roles[state.id] ?? null)));
/** The owner, or a moderator whose certificate the log shows and does not revoke. */
const canPost = computed(() => role.value !== null && state.mine !== null && state.moderators.some((m) => m.moderator === state.mine && !m.revoked));

export const channel = {
  state: readonly(state),
  /** Says what was just done, in the shell's snackbar. */
  notify: (text: string) => {
    state.note = text;
  },
  clearNote: () => {
    state.note = "";
  },
  /** The channel on screen: the default one when `state.id` is `null`; `null` when none. */
  status: computed(() => session.state.snapshot.channel),
  current,
  role,
  canPost,
  hasOlder: computed(() => state.before !== null),
  loadOlder,
  /** Rereads everything on screen: posts, followed channels, our part and the moderators. */
  refresh,
  refreshFollowed: (account = shownAccount()) => {
    wire();
    return refreshFollowed(account);
  },
  open: async (id: string | null = null, account = shownAccount()) => {
    wire();
    state.open = true;
    if (state.id !== id) {
      state.id = id;
      state.posts = [];
      state.before = null;
      state.moderators = [];
      state.mine = null;
    }
    session.setSnapshot(await call("channel.open", { account, channel: id }));
    await refresh(account);
  },
  close: async (account = shownAccount()) => {
    if (!state.open) return;
    state.open = false;
    session.setSnapshot(await call("channel.close", { account }));
    // A component keyed to another channel may reopen synchronously; only stop
    // when nothing has reopened the channel.
    queueMicrotask(() => {
      if (!state.open) stopModeratorRefresh();
    });
  },
  /** After the split-view banner: the core reads the channel again from its first post. */
  acknowledgeSplitView: async (account = shownAccount()) => {
    session.setSnapshot(await call("channel.acknowledgeSplitView", { account, channel: state.id }));
    state.posts = [];
    state.before = null;
    await reload(account);
  },
  follow: async (link: string, account = shownAccount()): Promise<string> => {
    const id = await call("channel.follow", { account, link });
    await refreshFollowed(account);
    return id;
  },
  create: async (name: string, description: string, listed: boolean, account = shownAccount()): Promise<string> => {
    const id = await call("channel.create", { account, name, description, listed });
    await refreshFollowed(account);
    return id;
  },
  unfollow: async (id: string, account = shownAccount()): Promise<void> => {
    session.setSnapshot(await call("channel.unfollow", { account, channel: id }));
    await refreshFollowed(account);
  },
  link: (id: string, account = shownAccount()) => call("channel.link", { account, channel: id }),
  moderatorKey: (id: string, account = shownAccount()) => call("channel.moderatorKey", { account, channel: id }),
  /** Posts as owner or moderator; the post shows once the next verified head covers it. */
  post: async (text: string, account = shownAccount()): Promise<void> => {
    if (state.id === null) return;
    await call("channel.post", { account, channel: state.id, text, replyTo: null });
    const top = state.posts[state.posts.length - 1]?.index ?? -1;
    void settle(() => (state.posts[state.posts.length - 1]?.index ?? -1) > top, account);
  },
  retract: async (index: number, account = shownAccount()): Promise<void> => {
    if (state.id === null) return;
    await call("channel.retract", { account, channel: state.id, index });
    void settle(() => state.posts.some((p) => p.index === index && p.removed !== undefined), account);
  },
  addModerator: async (key: string, name: string, account = shownAccount()): Promise<void> => {
    if (state.id === null) return;
    await call("channel.addModerator", { account, channel: state.id, key, name });
    await refreshModerators(account);
  },
  revokeModerator: async (moderator: string, account = shownAccount()): Promise<void> => {
    if (state.id === null) return;
    await call("channel.revokeModerator", { account, channel: state.id, moderator });
    await refreshModerators(account);
  },
  exportRootKey: (passphrase: string, account = shownAccount()): Promise<Uint8Array> => {
    if (state.id === null) throw new Error("no channel open");
    return call("channel.exportRootKey", { account, channel: state.id, passphrase });
  },
  reset: () => {
    stopModeratorRefresh();
    state.open = false;
    state.id = null;
    state.posts = [];
    state.before = null;
    state.error = null;
    state.followed = [];
    state.roles = {};
    state.loaded = false;
    state.moderators = [];
    state.mine = null;
    state.note = "";
  }
};
