/**
 * Session slice: worker start, account, feed state and security alarms.
 * Vue `reactive` module (no Pinia), read-only outside its actions.
 */

import { reactive, readonly } from "vue";
import type { Qxp2RuntimeConfig } from "@/config/runtimeSchema";
import { call, errorCode, onPush, onWorkerFailure, startWorker } from "../client";
import { clientConfig } from "../clientConfig";
import type {
  AccountId,
  AlarmKind,
  ConversationId,
  CoreEvent,
  DiagnosticsView,
  ErrorCode,
  FeedState,
  AccountSettings,
  DeviceOnlySettings,
  PrivacyProfile,
  ReadableMessage,
  ReconnectReason,
  RecoveryChallenge,
  ReleaseLogStatus,
  RestoredBackupView,
  SettingsView,
  Snapshot,
  UnlockResult
} from "../protocol";
import { canonicalLogin, isKeyAlarm, type KeyAlarm } from "../protocol";
import type { Unlock } from "../keyslot";
import { webauthnSecret, type NewPasskey } from "../webauthn";
import { withCoreKeyChanges, withKeyChange, withoutKeyChange, withNoticeHidden, type KeyChange } from "./keyChanges";
import { adminCatalogue } from "./admin";
import { pending } from "@/features/deleteforme/store";
import { showAccount, shownAccount } from "./shown";
import { finishWork, holding, unfinished, type Finished } from "./unfinished";

export type SessionPhase = "idle" | "starting" | "ready" | "failed";

export interface AlarmEntry {
  kind: AlarmKind;
  atMs: number;
  /** The conversation a `message-withheld` alarm is about, when the core still knows it. */
  conversation: ConversationId | null;
}

interface SessionState {
  phase: SessionPhase;
  /** Why the worker could not start (`busy`: another tab holds the client). */
  startError: ErrorCode | null;
  snapshot: Snapshot;
  feed: FeedState;
  alarms: AlarmEntry[];
  /** The last key alarm of each conversation, kept after the banner is dismissed until the contact is verified again. */
  keyAlarms: { conversation: ConversationId; kind: KeyAlarm }[];
  /** The peers' changes come back from the marks of the core after a reload; ours are kept in memory only. */
  keyChanges: KeyChange[];
  /** Feed gaps the core reported: slots whose messages the server no longer had. */
  lost: number;
  /** Bumped at every core event so views reload what they show. */
  revision: number;
  /** An account was erased after too many wrong unlock attempts (shown once). */
  wiped: boolean;
  /** An unreadable account was left aside to restore it from its backup: onboarding opens on the recovery words. */
  stateCorrupted: boolean;
  /** Outcome of the backup restore that followed a recovery login, until dismissed. */
  restore: { restored: RestoredBackupView | null; problem: ErrorCode | null } | null;
  /** The account shown is about to close and something sent did not go out yet: the person answers with `session.answerLeaving`. */
  leaving: boolean;
  /** A log-out or a lock is under way: nothing of the account shows any more, only that question. */
  covered: boolean;
  /** The account that locked before something sent went out, until the person has read it. */
  leftUnsent: AccountId | null;
}

const EMPTY: Snapshot = {
  loggedIn: false,
  login: null,
  fingerprint: null,
  contacts: [],
  pending: 0,
  feed: { initialized: false, epoch: 0, firstSeq: 0, treeSize: 0 },
  badges: [],
  recoveryRequired: false,
  backupEnabled: false,
  configSeq: null,
  configOutdated: false,
  feedSplitView: false,
  channel: null,
  unread: [],
  chatFlags: [],
  groups: [],
  vault: { account: null, locked: false, unreadable: null, refused: null, repairs: { repaired: 0, lostMessages: 0, unreadablePages: 0 }, passphrase: false, webauthn: null, autoLockMinutes: null, maxFailures: null, failures: 0, accounts: [] }
};

const MAX_ALARMS = 20;

const state = reactive<SessionState>({
  phase: "idle",
  startError: null,
  snapshot: EMPTY,
  feed: "offline",
  alarms: [],
  keyAlarms: [],
  keyChanges: [],
  lost: 0,
  revision: 0,
  wiped: false,
  stateCorrupted: false,
  restore: null,
  leaving: false,
  covered: false,
  leftUnsent: null
});

const eventListeners = new Set<(events: CoreEvent[]) => void>();
const closingListeners = new Set<(gone: boolean) => void>();
/**
 * What must not outlast the account stops: when its vault is about to close,
 * whatever the worker takes to answer, and again once it is off the screen
 * (`gone`), since its last events may come in between.
 */
const closing = (gone = false): void => closingListeners.forEach((listener) => listener(gone));

function applyEvents(events: CoreEvent[]): void {
  for (const event of events) {
    // A feed split view has its own banner for as long as the snapshot says
    // so; a corrupted state has its own screen.
    if (event.type === "alarm" && event.alarm === "state-corrupted") {
      state.stateCorrupted = true;
    } else if (event.type === "alarm" && event.alarm === "contact-key-changed" && event.conversation) {
      // A rotation signed by the peer's previous key is expected: a notice in its conversation, not an alarm.
      state.keyChanges = withKeyChange(state.keyChanges, event.conversation, "peer");
    } else if (event.type === "alarm" && event.alarm !== "feed-split-view") {
      state.alarms.unshift({ kind: event.alarm, atMs: Date.now(), conversation: event.conversation ?? null });
      state.alarms.splice(MAX_ALARMS);
      const kind = event.alarm;
      const conversation = event.conversation;
      if (conversation && isKeyAlarm(kind)) {
        state.keyAlarms = [{ conversation, kind }, ...state.keyAlarms.filter((a) => a.conversation !== conversation)].slice(0, MAX_ALARMS);
      }
    } else if (event.type === "messagesLost") {
      state.lost += 1;
    }
  }
  state.revision += 1;
  for (const listener of eventListeners) listener(events);
}

/** What belonged to the account being closed (alarms, counters, notices). */
function clearAccountState(): void {
  // The worker forgets the operator key with the account.
  adminCatalogue.value = null;
  state.alarms.splice(0);
  state.keyAlarms = [];
  state.keyChanges = [];
  state.lost = 0;
  state.restore = null;
}

/** Answers the question `state.leaving` asks, if it is asked. */
let answerLeaving: (leave: boolean) => void = () => undefined;
/** Bumped by every way out and when the account leaves: an earlier one still waiting is given up. */
let wayOut = 0;

let covers = 0;
/** Covers the page from the press on, however long the vault still serves another request. */
async function covered<T>(leave: () => Promise<T>): Promise<T> {
  covers++;
  state.covered = true;
  try {
    return await leave();
  } finally {
    state.covered = --covers > 0;
  }
}

/**
 * What was asked for is done while the vault is open, a "Delete for me" still
 * waiting for its undo included. Answers whether it closes: when something
 * would stay unsent the person says so (`state.leaving`), unless it all goes
 * out meanwhile.
 */
async function beforeClosing(): Promise<boolean> {
  const waited = beforeLock();
  const mine = wayOut;
  const { unsent, ended } = await waited;
  if (mine !== wayOut) return false;
  if (!unsent()) return true;
  return new Promise((resolve) => {
    const answer = (leave: boolean): void => {
      if (answerLeaving !== answer) return;
      answerLeaving = () => undefined;
      state.leaving = false;
      resolve(leave);
    };
    answerLeaving = answer;
    state.leaving = true;
    void ended.then(() => {
      if (!unsent()) answer(true);
    });
  });
}

/** Another way out was still waiting or being asked about: it is replaced. */
function giveUpLeaving(): void {
  wayOut++;
  answerLeaving(false);
}

/** The same for a lock, which asks nobody: the vault closes even when the person is gone, and the lock screen tells what stayed. */
function beforeLock(): Promise<Finished> {
  giveUpLeaving();
  pending.close();
  void unfinished(pending.settled());
  return finishWork();
}

function unlocked(result: UnlockResult): UnlockResult["outcome"] {
  setSnapshot(result.snapshot);
  return result.outcome;
}

/** A way in the account has now: `passphrase`, or its passkey when that is all it has (made before one was required); `null` when it has none. */
async function proofOf(passphrase: string): Promise<Unlock | null> {
  const { webauthn, passphrase: has } = state.snapshot.vault;
  return has ? { kind: "passphrase", passphrase } : webauthn ? { kind: "webauthn", secret: await webauthnSecret(webauthn) } : null;
}

/** The account a snapshot shows open, if any. */
const openIn = (snapshot: Snapshot): AccountId | null => (snapshot.loggedIn ? snapshot.vault.account : null);

/**
 * The only place a snapshot is put on screen: the account the requests name
 * goes with it, and what belonged to the one it replaces is dropped here,
 * whichever way that one left (switch, lock, logout, deletion).
 */
function show(snapshot: Snapshot): void {
  const left = openIn(state.snapshot);
  state.snapshot = snapshot;
  showAccount(snapshot.vault.account);
  if (left !== null && left !== openIn(snapshot)) {
    giveUpLeaving();
    clearAccountState();
    closing(true);
  }
  // After the clearing: these marks are the new snapshot's own, kept by the core.
  state.keyChanges = withCoreKeyChanges(state.keyChanges, snapshot.contacts);
}

function setSnapshot(snapshot: Snapshot): Snapshot {
  show(snapshot);
  if (snapshot.loggedIn) state.stateCorrupted = false;
  state.revision += 1;
  return snapshot;
}

/** The state after a change of the vault's methods; a refused one may have counted a wrong attempt, which the page shows. */
async function changed(request: Promise<Snapshot>): Promise<Snapshot> {
  try {
    return setSnapshot(await request);
  } catch (error) {
    await call("snapshot", {}).then(setSnapshot, () => undefined);
    throw error;
  }
}

/** Bytes of a base64 text (already validated by the runtime-config schema). */
function base64Bytes(text: string): Uint8Array {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * The browser hides the Poste's WebSocket pings, so a dead feed would only
 * be noticed after 16 minutes of silence: a network or visibility change
 * makes the worker reopen it at once.
 */
function forwardNetworkChanges(): void {
  const reconnect = (reason: ReconnectReason) => {
    if (state.phase !== "ready") return;
    call("feed.reconnect", { reason }).catch((error: unknown) => {
      // The worker failed or is restarting: the feed loop of the next one starts fresh.
      console.warn("feed reconnect not sent", errorCode(error));
    });
  };
  window.addEventListener("online", () => reconnect("online"));
  window.addEventListener("offline", () => reconnect("offline"));
  document.addEventListener("visibilitychange", () => reconnect("visibility"));
}

/** Starts the worker and the client once (idempotent). */
export async function startSession(config: Qxp2RuntimeConfig): Promise<void> {
  if (state.phase !== "idle") return;
  state.phase = "starting";
  startWorker();
  onWorkerFailure(() => {
    state.phase = "failed";
    state.startError = "internal";
  });
  onPush((push) => {
    if (push.push === "feed") state.feed = push.state;
    else if (push.push === "events") {
      show(push.snapshot);
      applyEvents(push.events);
    }
  });
  try {
    setSnapshot(await call("init", { config: clientConfig(config), signedConfig: config.signedConfig ? base64Bytes(config.signedConfig) : null }));
    state.phase = "ready";
    forwardNetworkChanges();
  } catch (error) {
    state.phase = "failed";
    state.startError = errorCode(error);
  }
}

export const session = {
  state: readonly(state),
  register: async (login: string, password: string, displayName: string, invite: Uint8Array | null) =>
    setSnapshot(await call("account.register", { account: shownAccount(), login, password, displayName, invite })),
  login: async (login: string, password: string) => setSnapshot(await call("account.login", { account: shownAccount(), login, password })),
  noteWiped: () => {
    state.wiped = true;
  },
  dismissWiped: () => {
    state.wiped = false;
  },
  dismissStateCorrupted: () => {
    state.stateCorrupted = false;
  },
  /** Resolves without a change when the person stays after all (`beforeClosing`), like every other way out. */
  logout: (account = shownAccount()): Promise<Snapshot> =>
    covered(async () => {
      closing();
      if (!(await beforeClosing())) return state.snapshot;
      return setSnapshot(await call("account.logout", { account }));
    }),
  /** The person's answer to `state.leaving`: leave without what is not sent, or stay. */
  answerLeaving: (leave: boolean) => answerLeaving(leave),
  dismissLeftUnsent: () => {
    state.leftUnsent = null;
  },
  refresh: async () => setSnapshot(await call("snapshot", {})),
  /** Other devices are logged out; this one stays logged in. */
  changePassword: async (current: string, next: string) => setSnapshot(await call("account.changePassword", { account: shownAccount(), current, next })),
  /** Deletes the account everywhere, then this device's copy of it. */
  deleteAccount: async (password: string) => setSnapshot(await call("account.delete", { account: shownAccount(), password })),
  /** Recovery words: drawn and checked on this device, never stored. */
  recovery: {
    generate: (): Promise<RecoveryChallenge> => call("recovery.generate", { account: shownAccount() }),
    replace: (): Promise<RecoveryChallenge> => call("recovery.replace", { account: shownAccount() }),
    confirm: async (password: string, answers: string[]) => setSnapshot(await call("recovery.confirm", { account: shownAccount(), password, answers })),
    check: (words: string): Promise<boolean> => call("recovery.check", { words }),
    changeSeen: async () => setSnapshot(await call("recovery.changeSeen", { account: shownAccount() })),
    /**
     * Logs in with the words, then restores the account backup they open
     * A failed restore does not undo the login: its outcome is
     * shown, and it can be retried from the settings. `account`: the one
     * shown when the words were typed.
     */
    login: async (account: AccountId | null, login: string, words: string, newPassword: string) => {
      const loggedIn = await call("recovery.login", { account, login, words, newPassword }).catch((error: unknown) => {
        // An earlier try logged in and could not be saved: that account is shown by now, without its backup.
        if (state.snapshot.loggedIn && state.snapshot.login === canonicalLogin(login)) state.restore = { restored: null, problem: errorCode(error) };
        throw error;
      });
      try {
        const { restored, snapshot } = await call("backup.restore", { account: loggedIn.vault.account, words });
        state.restore = { restored, problem: null };
        return setSnapshot(snapshot);
      } catch (error) {
        state.restore = { restored: null, problem: errorCode(error) };
        // The refusal may have changed the state (backups on, alarm).
        return setSnapshot(await call("snapshot", {}).catch(() => loggedIn));
      }
    }
  },
  /** Account backups. */
  backup: {
    now: (): Promise<number> => call("backup.now", { account: shownAccount() }),
    /** `account`: the one shown when the words were typed. */
    restore: async (account: AccountId | null, words: string): Promise<RestoredBackupView> => {
      try {
        const { restored, snapshot } = await call("backup.restore", { account, words });
        setSnapshot(snapshot);
        return restored;
      } catch (error) {
        // A refusal may still have turned backups on. If this refresh fails
        // too, the next pushed snapshot carries the change.
        await call("snapshot", {}).then(setSnapshot, () => undefined);
        throw error;
      }
    }
  },
  dismissRestore: () => {
    state.restore = null;
  },
  /** The served release against the public log; needs the started worker. */
  checkRelease: (version: string, manifestSha256: string): Promise<ReleaseLogStatus> => call("release.check", { version, manifestSha256 }),
  /** Vault: unlock, lock, protection, auto-lock, accounts of this browser. */
  vault: {
    unlockPassphrase: async (passphrase: string): Promise<UnlockResult["outcome"]> => unlocked(await call("vault.unlockPassphrase", { account: shownAccount(), passphrase })),
    /** Asks the security key for its PRF output, then opens the vault with it. */
    unlockWebAuthn: async (): Promise<UnlockResult["outcome"]> => {
      const { webauthn: params, account } = state.snapshot.vault;
      if (!params) return "wrong";
      const secret = await webauthnSecret(params);
      return unlocked(await call("vault.unlockWebAuthn", { account, secret }));
    },
    /** What can still be read of an account that cannot be opened. */
    readable: (): Promise<ReadableMessage[]> => call("vault.readable", { account: shownAccount() }),
    lock: (account = shownAccount()) =>
      covered(async () => {
        closing();
        const { unsent } = await beforeLock();
        // Asked now too: the chats may be gone from the page before the answer comes.
        const held = holding();
        const snapshot = await call("vault.lock", { account });
        if (held || unsent()) state.leftUnsent = account;
        return setSnapshot(snapshot);
      }),
    setPassphrase: async (passphrase: string, current: string) => {
      const { account } = state.snapshot.vault;
      return changed(call("vault.setPassphrase", { account, passphrase, current: await proofOf(current) }));
    },
    /** Wraps the vault key with a new passkey ([webauthnCreate]) too. */
    addWebAuthn: (account: AccountId | null, created: NewPasskey, passphrase: string) => changed(call("vault.setWebAuthn", { account, ...created, current: { kind: "passphrase", passphrase } })),
    /** `current`: the passphrase, to remove it; a passkey beside one goes without. */
    removeProtection: async (kind: "passphrase" | "webauthn", current = "") => {
      const { account, passphrase } = state.snapshot.vault;
      return changed(call("vault.removeProtection", { account, kind, current: kind === "webauthn" && passphrase ? null : await proofOf(current) }));
    },
    setAutoLock: async (minutes: number | null) => setSnapshot(await call("vault.setAutoLock", { account: shownAccount(), minutes })),
    setMaxFailures: async (max: number | null) => setSnapshot(await call("vault.setMaxFailures", { account: shownAccount(), max }))
  },
  accounts: {
    switchTo: async (account: AccountId): Promise<Snapshot> => {
      closing();
      if (!(await beforeClosing())) return state.snapshot;
      return setSnapshot(await call("accounts.switch", { account }));
    },
    add: async (account = shownAccount()): Promise<Snapshot> => {
      closing();
      if (!(await beforeClosing())) return state.snapshot;
      return setSnapshot(await call("accounts.add", { account }));
    },
    /** Leaves an unreadable account where it is and recovers it, with its backup, as a new entry. */
    restore: async () => {
      setSnapshot(await call("accounts.add", { account: shownAccount() }));
      state.stateCorrupted = true;
    }
  },
  /** The account's settings (in its state, saved at once) and this device's. */
  settings: {
    get: (account = shownAccount()): Promise<SettingsView> => call("settings.get", { account }),
    set: (settings: AccountSettings, account = shownAccount()): Promise<SettingsView> => call("settings.set", { account, settings }),
    applyProfile: (profile: PrivacyProfile, account = shownAccount()): Promise<SettingsView> => call("settings.applyProfile", { account, profile }),
    setDevice: (device: DeviceOnlySettings, account = shownAccount()): Promise<SettingsView> => call("settings.setDevice", { account, device })
  },
  /** Counters without secrets or content (support, tests). */
  diagnostics: (): Promise<DiagnosticsView> => call("diagnostics", {}),
  /** After the user read the split-view banner: the feed resumes on the next signed checkpoint. */
  acknowledgeFeedSplitView: async () => setSnapshot(await call("feed.acknowledgeSplitView", { account: shownAccount() })),
  dismissAlarms: () => {
    state.alarms.splice(0);
  },
  /** The safety numbers were compared again: the conversation's key notice goes. */
  clearKeyAlarm: (conversation: ConversationId) => {
    state.keyAlarms = state.keyAlarms.filter((a) => a.conversation !== conversation);
  },
  /** Our key or the contact's changed in this conversation: its safety number must be compared again. */
  noteKeyChange: (conversation: ConversationId, by: KeyChange["by"]) => {
    state.keyChanges = withKeyChange(state.keyChanges, conversation, by);
  },
  /** The notice is put aside; the contact still shows as not verified. */
  hideKeyChangeNotice: (conversation: ConversationId) => {
    state.keyChanges = withNoticeHidden(state.keyChanges, conversation);
  },
  /** The safety number was compared again. */
  clearKeyChange: (conversation: ConversationId) => {
    state.keyChanges = withoutKeyChange(state.keyChanges, conversation);
  },
  /** Called with every batch of core events (conversation slices). */
  onEvents: (listener: (events: CoreEvent[]) => void) => {
    eventListeners.add(listener);
    return () => eventListeners.delete(listener);
  },
  /** Called when the page is about to close the account's vault, before the worker is asked, and again (`gone`) once the account is off the screen. */
  onClosing: (listener: (gone: boolean) => void) => {
    closingListeners.add(listener);
    return () => closingListeners.delete(listener);
  },
  setSnapshot
};

// Support hook: counters only, no secret and no content.
if (typeof window !== "undefined") {
  Reflect.set(window, "__qxp2Diagnostics", () => session.diagnostics());
}
