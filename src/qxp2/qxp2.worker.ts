/// <reference lib="webworker" />
/**
 * qxp.2 worker: owns the client (Rust `qxp-core` compiled to WebAssembly),
 * its encrypted vault and the feed loop. Secrets never reach the page: the
 * page only receives contacts, messages and events, typed by the generated
 * declarations of the core (`protocol.ts`) and checked again by the page
 * (`decode.ts`).
 *
 * Calls are serialized (one operation at a time on the client). The feed
 * loop sleeps in the core until a frame, a deadline of the core or a page
 * request, which cuts the wait short; the core's background work
 * (`maintenance()`: token refills, queued deposits, proofs of our own
 * deposits, the withheld-message alarm) runs on a 3 s grid, only at the
 * ticks where the core has work; a queued deposit leaves at its own drawn
 * time instead (the profile's delay from the send, Standard 0.5 to
 * 3 s, 1.7 s on average).
 *
 * A browser answers the Poste's WebSocket pings without showing them to
 * scripts, so a dead feed connection is only noticed by its silence
 * (`feedIdleTimeoutMs()`, 16 min) or at once when the page reports a
 * network or visibility change (`feed.reconnect`).
 */

import init, { QxpClient, adminAccountBadgesPath, adminSign, qrDecode, reconnectDelay, packVoice, recoveryWordsValid, stripMetadata, voiceFrames, type CallFrames, type SearchQuery } from "./wasm/qxp_core_wasm.js";
import { frameTransformer, pipeFrames, transformOptions } from "@/features/calls/transform";
import { screenSlot, type ScreenTier } from "@/features/calls/screen";
import { AUDIO_SLOT, FIRST_TIER, videoSlot, type VideoTier } from "@/features/calls/tiers";
import { accountId, attachmentState, callId, conversationId, conversationSettings, decodeRequest, mediaUsage, inviteCode, inviteLink, qrContent, recoveryChallenge, releaseLogStatus, refusalOf, restoredBackup, safetyNumber, safetyView, settingsView,
  stalledUpload
} from "./decode";
import {
  canonicalLogin,
  errorOf,
  forAnyAccount,
  isConfigRefusal,
  isSend,
  type AccountId,
  type AccountSummary,
  type AttachmentDraft,
  type MediaId,
  type CallMediaRequest,
  type AttachmentState,
  type ConfigRefusal,
  type ConversationId,
  type GroupAbout,
  type GroupChange,
  type ChannelStatusView,
  type ClientEvent,
  type MessageId,
  type NetworkInfo,
  type ReadableMessage,
  type SettingsView,
  type CoreEvent,
  type FeedState,
  type UnusedEvent,
  type LoopCounts,
  type Snapshot,
  type StoreRepairs,
  type Unreadable,
  type UnlockResult,
  type VaultView,
  type WorkerMessage,
  type WorkerRequest,
  type WorkerResponse
} from "./protocol";
import { isUndecryptable, VaultFormatError, type VaultContents } from "./vault";
import { cleanImage, IMAGE_MIME, NotAnImage } from "./cleanImage";
import { contentsOf, importPages, saveClient } from "./clientVault";
import { emptyRegistry, MAX_ACCOUNTS, OpenAccount, protectionOf, StoreError, VaultStore, webauthnParams, AUTO_LOCK_CHOICES, type OpenedPage, type Registry } from "./vaultStore";
import { MAX_FAILURE_CHOICES, SlotError, type KeySlot, type Unlock } from "./keyslot";

declare const self: DedicatedWorkerGlobalScope;

const FEED_IDLE_MS = 250;
/** Grid of the core's background work (skipped ticks are those with nothing due). */
const MAINTENANCE_MS = 3000;

let client: QxpClient | null = null;
let store: VaultStore | null = null;
/** The open account; `null` before the first login, or while the current account is locked. */
let account: OpenAccount | null = null;
/**
 * Why the current account cannot be opened, if it cannot: there is then no
 * client, and nothing of the account is written or deleted.
 */
let unreadable: Unreadable | null = null;
/**
 * Why the core refused the configuration of the current account, if it did:
 * the account stays closed, nothing of it is written, erased or asked for,
 * and only the other accounts of this browser can be opened.
 */
let refused: ConfigRefusal | null = null;
/** Stored pages the core did not take when the account opened. */
let refusedPages = 0;
/** What the page may know about the vault, refreshed after every vault change. */
const vaultCache: { registry: Registry; slots: Map<string, KeySlot>; labels: Map<string, string> } = {
  registry: emptyRegistry(),
  slots: new Map(),
  labels: new Map()
};
let configJson = "";
/** The signed configuration file; when present it is what the client is created from. */
let signedConfig: Uint8Array | null = null;
/** The page was told that a plane announced another configuration (sent once per client). */
let configOutdatedSent = false;
let queue: Promise<unknown> = Promise.resolve();
let feedLoop: Promise<void> | null = null;
/** Feed loop counters (diagnostics only). */
const loopCounts: LoopCounts = {
  connects: 0,
  syncs: 0,
  reconnects: 0,
  connectErrors: 0,
  quotaRefusals: 0,
  idleReconnects: 0,
  pageReconnects: 0,
  maintenance: 0,
  maintenanceErrors: 0,
  channelConnectErrors: 0,
  channelReconnects: 0,
  eventsUnused: 0,
  framesDropped: 0
};
/** Frame keys of the call this client is connected to (read by the encoded transforms). */
let frames: CallFrames | null = null;
/** Member whose stream each receive slot carries, from the relay's stream lines. */
const slotOwners = new Map<number, number>();
/** Server admin: the admin listener and the operator key, in memory only. */
let adminServer: { url: string; key: string } | null = null;
/** Sends our frame statements to the page for the relay's data channel. */
let statementTimer: ReturnType<typeof setInterval> | null = null;
/** How often sealed statements are taken (a statement covers about one second). */
const STATEMENT_TAKE_MS = 200;
/** Runs `syncCall` while a call is connected. */
let callLoop: Promise<void> | null = null;
/** Video tier of the running call, set by the page from its bandwidth estimate. */
let videoTier: VideoTier = FIRST_TIER;
/** Tier and frame rate of our shared screen: the user's choice, lowered by the estimate. */
let screenTier: ScreenTier = 2_500;
let screenFps = 30;
/** Silence after which `syncCall` gives the queue back (ms). */
const CALL_IDLE_MS = 100;
/** Ends the feed loop's current wait early (page reconnect, split view acknowledged). */
let wakeFeed: (() => void) | null = null;
/** Ends the core's current feed wait: something waits for the client. */
let wakeSync: (() => void) | null = null;
/** Tasks queued and not started yet. */
let queued = 0;
/** The page asked for a reconnection: the loop closes the feed at its next turn. */
let reconnectAsked = false;
let feedGeneration = -1;
/** The background work runs while logged in. */
let maintenanceOn = false;
/** Its fallback timer, armed at the next tick with work. */
let maintenanceTimer: ReturnType<typeof setTimeout> | null = null;
let maintenanceRunning = false;
/** When the background work last started. */
let maintenanceAt = 0;
/** Bumped on logout: a loop of an older generation stops. */
let generation = 0;
/** The channel screen is open: the channel loop keeps its reader connection. */
let channelWanted = false;
let channelLoop: Promise<void> | null = null;
let channelGeneration = -1;
/** The followed channel on screen; `undefined`: the default channel. */
let channelId: string | undefined;
/** The feed loop saw the channel's connection close: the channel loop opens it again. */
let channelLost = false;
/** Ends the channel loop's current wait early (screen closed, split view acknowledged, connection lost). */
let wakeChannelLoop: (() => void) | null = null;

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  queued += 1;
  wakeSync?.();
  const run = queue.then(() => {
    queued -= 1;
    return task();
  });
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function post(message: WorkerMessage): void {
  self.postMessage(message);
}

function sleep(ms: number): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** A wait of the feed loop that `wake()` cuts short. */
function nap(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(done, ms);
    function done(): void {
      clearTimeout(timer);
      if (wakeFeed === done) wakeFeed = null;
      resolve();
    }
    wakeFeed = done;
  });
}

function wake(): void {
  wakeFeed?.();
  wakeSync?.();
}

function channelNap(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(done, ms);
    function done(): void {
      clearTimeout(timer);
      if (wakeChannelLoop === done) wakeChannelLoop = null;
      resolve();
    }
    wakeChannelLoop = done;
  });
}

/** What opening the messages repaired and lost; pages the core refused count with those it could not read. */
function repairs(): StoreRepairs {
  const r = client?.storeRepairs() ?? { repaired: 0, lostMessages: 0, unreadablePages: 0 };
  return { ...r, unreadablePages: r.unreadablePages + (client ? refusedPages : 0) };
}

function vaultView(): VaultView {
  const { registry, slots, labels } = vaultCache;
  const current = registry.current;
  const slot = current ? slots.get(current) ?? null : null;
  const protection = slot ? protectionOf(slot) : { passphrase: false, webauthn: false };
  const accounts: AccountSummary[] = registry.accounts.map((a) => {
    const s = slots.get(a.id);
    // A protected account is never named before it is opened (lock screen, switcher).
    const isProtected = s?.mode !== "device";
    return { id: accountId(a.id), label: isProtected ? null : labels.get(a.id) ?? null, protected: isProtected, createdMs: a.createdMs };
  });
  return {
    account: current ? accountId(current) : null,
    locked: current !== null && account?.id !== current && unreadable === null && refused === null,
    unreadable,
    refused,
    repairs: repairs(),
    passphrase: protection.passphrase,
    webauthn: slot ? webauthnParams(slot) : null,
    autoLockMinutes: registry.accounts.find((a) => a.id === current)?.autoLockMinutes ?? null,
    maxFailures: slot?.mode === "sealed" ? slot.maxFailures : null,
    failures: slot?.mode === "sealed" ? slot.failures : 0,
    accounts
  };
}

/**
 * The account's and this device's settings, complete: the generated types
 * mark every field optional (absent ones load as defaults), the core always
 * sends them all, and the decoder checks it.
 */
function settingsOf(c: QxpClient): SettingsView {
  return settingsView({ account: c.settings(), device: c.deviceSettings() });
}

/**
 * The network as the browser reports it (`navigator.connection`, Chromium
 * only): Wi-Fi or Ethernet is unmetered, cellular metered, anything else
 * unknown, which the core treats as unmetered unless data saving is on.
 */
function networkInfo(): NetworkInfo {
  const connection: unknown = Reflect.get(navigator, "connection");
  if (typeof connection !== "object" || connection === null) return { kind: "unknown", saveData: false };
  const type: unknown = Reflect.get(connection, "type");
  const kind = type === "wifi" || type === "ethernet" ? "unmetered" : type === "cellular" ? "metered" : "unknown";
  return { kind, saveData: Reflect.get(connection, "saveData") === true };
}

function watchNetwork(): void {
  const connection: unknown = Reflect.get(navigator, "connection");
  if (!(connection instanceof EventTarget)) return;
  connection.addEventListener("change", () => {
    void enqueue(() => Promise.resolve(client?.setNetwork(networkInfo())));
  });
}

/** The configured channel; `null` without one in the configuration (the core answers `notFound`). */
function channelOf(c: QxpClient, id?: string): ChannelStatusView | null {
  try {
    return c.channelStatus(id);
  } catch (error) {
    if (errorOf(error) === "notFound") return null;
    throw error;
  }
}

/** Absent while there is nothing to tell. */
const recoveryNews = (change: Snapshot["recoveryChange"]): Pick<Snapshot, "recoveryChange"> => (change === undefined ? {} : { recoveryChange: change });

function snapshot(): Snapshot {
  if (!client) {
    return {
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
      vault: vaultView()
    };
  }
  let fingerprint: string | null = null;
  try {
    fingerprint = client.fingerprint();
  } catch {
    fingerprint = null;
  }
  const loggedIn = client.isLoggedIn();
  return {
    loggedIn,
    login: client.login_name() ?? null,
    fingerprint,
    contacts: client.contactList(),
    pending: client.pendingDeposits(),
    feed: client.feedHeadView(),
    badges: loggedIn ? client.badgeList() : [],
    recoveryRequired: loggedIn && client.recoveryRequired(),
    backupEnabled: loggedIn && client.backupEnabled(),
    ...recoveryNews(loggedIn ? client.recoveryChange() : undefined),
    backupNeedsWords: loggedIn && client.backupNeedsWords(),
    recoveryUnknown: loggedIn && client.recoveryUnknown(),
    profileChoiceDue: loggedIn && client.profileChoiceDue(),
    configSeq: client.configSeq() ?? null,
    configOutdated: client.configOutdated(),
    feedSplitView: client.feedSplitView(),
    channel: loggedIn ? channelOf(client) : null,
    unread: loggedIn ? client.unreadCounts() : [],
    chatFlags: loggedIn ? client.chatFlags() : [],
    groups: loggedIn ? client.groupList() : [],
    vault: vaultView()
  };
}

/**
 * A client from the signed configuration when there is one, else from the
 * JSON one. The core refuses a rollback against the state it pins; the
 * browser-wide floor of the vault also covers a profile without an account.
 */
async function newClient(state: Uint8Array | undefined): Promise<QxpClient> {
  configOutdatedSent = false;
  const created = signedConfig ? QxpClient.fromSignedConfig(signedConfig, state ?? null) : new QxpClient(configJson, state);
  // Before the feed starts: automatic downloads depend on it.
  created.setNetwork(networkInfo());
  if (!signedConfig) return created;
  const seq = created.configSeq();
  const s = requireStore();
  if (seq !== undefined && seq < (await s.configFloor())) {
    created.free();
    throw new ConfigRollback();
  }
  if (seq !== undefined) await s.raiseConfigFloor(seq);
  return created;
}

function requireStore(): VaultStore {
  if (!store) throw new WorkerFailure("not initialized");
  return store;
}

/**
 * Re-reads the registry and the slots; learns the labels of accounts that
 * open without a secret. `current`: the account being switched to, which the
 * stored registry does not name yet.
 */
async function refreshVault(current?: string | null): Promise<void> {
  const s = requireStore();
  const read = await s.registry();
  const registry: Registry = current === undefined ? read : { ...read, current };
  const slots = new Map<string, KeySlot>();
  for (const entry of registry.accounts) {
    try {
      slots.set(entry.id, entry.id === account?.id ? account.slot : await s.slot(entry.id));
    } catch {
      // An unreadable slot: listed, cannot be opened.
    }
    if (!vaultCache.labels.has(entry.id) && slots.get(entry.id)?.mode === "device") {
      try {
        const label = (await (await OpenAccount.openDevice(s, entry.id))?.load())?.label;
        if (label) vaultCache.labels.set(entry.id, label);
      } catch {
        // Shown without a name.
      }
    }
  }
  vaultCache.registry = registry;
  vaultCache.slots = slots;
}

/**
 * Saves the state of a logged-in client with its changed message pages
 * (`force`: the state even when unchanged). `login`: the first save after a
 * login or a registration, the only one that creates the account's vault
 * entry (device key).
 */
async function persist(force = false, login = false): Promise<boolean> {
  if (!client || !store || !client.isLoggedIn()) return false;
  let created = false;
  if (!account) {
    if (!login || vaultCache.registry.current !== null) return false;
    account = await OpenAccount.create(store);
    await refreshVault();
    created = true;
  }
  const saved = await saveClient(account, client, force || created);
  if (saved?.label) vaultCache.labels.set(account.id, saved.label);
  return saved !== null;
}

/**
 * Saved even when the call failed: the core may have moved on before the error.
 * A state saved then is told to the page, which hears nothing from the failed call
 * (an account a retried first save made, say).
 */
async function saving<T>(run: () => Promise<T>): Promise<T> {
  let done = false;
  try {
    const result = await run();
    done = true;
    return result;
  } finally {
    const saved = await persist();
    if (saved && !done) {
      emitEvents();
      pushSnapshot([]);
    }
  }
}

/**
 * Sent files a reload stopped, taken up before the feed is read again: their
 * pieces come back from the vault. The state is saved first, as the core asks.
 */
async function resumeUploads(): Promise<void> {
  const open = account;
  if (!client || !open) return;
  try {
    const taken = new Set<string>();
    for (let next = client.nextStalledUpload(); next; next = client.nextStalledUpload()) {
      const upload = stalledUpload(next);
      // Named twice: not taken up, and asking again would go round for ever.
      if (taken.has(upload.message)) break;
      taken.add(upload.message);
      await persist(true);
      for (const copy of [upload.full, upload.thumbnail]) {
        for (let piece = 0; copy && piece < copy.pieces; piece++) client.loadUploadPiece(upload.message, copy.media, piece, (await open.mediaBlob(copy.media, piece)) ?? undefined);
      }
    }
  } catch (error) {
    // Cancelled or stopped meanwhile: the feed goes on, and the next connection asks again.
    console.warn("upload not taken up", errorOf(error));
  }
  pumpTransfers();
}

/** Verified marks the page last received, as `id:0|1` pairs. */
let sentVerified = "";

function verifiedMarks(state: Snapshot): string {
  return state.contacts.map((c) => `${c.conversation}:${c.verified ? 1 : 0}`).join();
}

function pushSnapshot(events: CoreEvent[], state: Snapshot = snapshot()): void {
  sentVerified = verifiedMarks(state);
  post({ push: "events", events, snapshot: state });
}

function emit(events: CoreEvent[]): void {
  if (events.length) pushSnapshot(events);
}

function isUnused(event: ClientEvent): event is UnusedEvent {
  return event.type === "callSignal";
}

function emitEvents(): void {
  if (!client) return;
  const all = client.takeEvents();
  const events = all.filter((e): e is Exclude<ClientEvent, UnusedEvent> => !isUnused(e));
  loopCounts.eventsUnused += all.length - events.length;
  for (const e of events) if (e.type === "attachment") toCheck.add(e.message);
  if (toCheck.size) queueMicrotask(checkWaitingMedia);
  if (events.some((event) => event.type === "callHost" && event.event.kind === "moved")) {
    // The Studio membership and its SFrame keys changed together.
    frames?.free();
    frames = client.callFrames();
    slotOwners.clear();
    videoTier = FIRST_TIER;
  }
  if (events.length) {
    emit(events);
  } else {
    const state = snapshot();
    // Two changes come without a core event and the page must still see
    // them: a newer configuration announced in a WELCOME (it offers a
    // reload), and a verified mark the core dropped when our own contact-key
    // rotation was merged.
    if ((!configOutdatedSent && client.configOutdated()) || verifiedMarks(state) !== sentVerified) pushSnapshot(events, state);
  }
  if (client.configOutdated()) configOutdatedSent = true;
}

function feedState(state: FeedState): void {
  post({ push: "feed", state });
}

/** What the feed loop does next; `hold`: a split view waits for the user. */
type FeedStep = "stop" | "hold" | "connect" | "sync";

/** Longest wait of a held feed between two checks (the acknowledgement wakes it at once). */
const HOLD_CHECK_MS = 60_000;

/**
 * Every use of the client goes through the queue, the loop's own checks
 * included: a wasm-bindgen object borrowed by a running async call (a page
 * request awaiting the network) throws on any other call.
 */
function startFeed(): void {
  if (feedLoop && feedGeneration === generation) return;
  const mine = generation;
  feedGeneration = mine;
  reconnectAsked = false;
  feedLoop = (async () => {
    let attempt = 0;
    for (;;) {
      let step: FeedStep;
      try {
        step = await enqueue(async (): Promise<FeedStep> => {
          if (!client || mine !== generation || !client.isLoggedIn()) return "stop";
          if (client.feedSplitView()) return "hold";
          if (reconnectAsked) {
            reconnectAsked = false;
            loopCounts.pageReconnects += 1;
            attempt = 0;
            await client.closeFeed();
          }
          return client.feedConnected() ? "sync" : "connect";
        });
      } catch {
        step = "stop";
      }
      if (step === "stop") break;
      if (step === "hold") {
        feedState("offline");
        await nap(HOLD_CHECK_MS);
        continue;
      }
      if (step === "connect") {
        feedState(attempt === 0 ? "connecting" : "reconnecting");
        try {
          await enqueue(() => saving(async () => {
            if (!client) return;
            await resumeUploads();
            await client.connectFeed();
            // Deposits left unacknowledged by a network error. A failure
            // leaves them pending: maintenance() retries with backoff.
            await client.flushPending().catch(() => undefined);
            emitEvents();
          }));
          attempt = 0;
          loopCounts.connects += 1;
          feedState("connected");
        } catch (error) {
          // A refusal of the Poste (label set or request rate) keeps the
          // core refusing, without network use, until its backoff ends:
          // the growing delay below keeps this loop from spinning on it.
          if (errorOf(error) === "quota") loopCounts.quotaRefusals += 1;
          loopCounts.connectErrors += 1;
          await nap(reconnectDelay(attempt++));
        }
        continue;
      }
      const status = await enqueue(async () => {
        if (!client) return "reconnect";
        // A request queued before this turn started has nobody to wake it.
        const woken =
          queued > 0
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                wakeSync = resolve;
              });
        const c = client;
        const result = await saving(() => c.waitFeed(FEED_IDLE_MS, maintenanceAt, MAINTENANCE_MS, woken)).finally(() => {
          wakeSync = null;
        });
        // Only a frame proves the connection lives (pings are hidden).
        if (result === "silent") {
          loopCounts.idleReconnects += 1;
          await client.closeFeed();
          await persist();
          emitEvents();
          return "reconnect";
        }
        emitEvents();
        return result;
      }).catch(() => "reconnect");
      loopCounts.syncs += 1;
      if (status === "maintenance") runMaintenance();
      if (status === "channel") {
        channelLost = true;
        wakeChannelLoop?.();
      }
      if (status === "reconnect") {
        loopCounts.reconnects += 1;
        feedState("reconnecting");
        await nap(reconnectDelay(attempt++));
      }
    }
    if (feedGeneration === mine) {
      feedLoop = null;
      feedState("offline");
    }
  })();
}

/** Forgets the frame keys of the call: transforms drop frames from now on. */
function dropFrames(): void {
  frames?.free();
  frames = null;
  slotOwners.clear();
  if (statementTimer !== null) clearInterval(statementTimer);
  statementTimer = null;
}

function sendStatements(): void {
  if (!frames) return;
  try {
    const messages = frames.takeStatements();
    if (messages.length) post({ push: "statements", messages });
  } catch {
    // Keys gone with the call: the timer stops with dropFrames.
    loopCounts.framesDropped += 1;
  }
}

/**
 * Drives the Studio membership of the connected call, taking turns with
 * the feed loop and page requests, until the call ends.
 */
function startCallLoop(): void {
  if (callLoop) return;
  const mine = generation;
  callLoop = (async () => {
    for (;;) {
      const status = await enqueue(async () => {
        if (!client || mine !== generation) return "none";
        const c = client;
        const result = await saving(() => c.syncCall(CALL_IDLE_MS));
        emitEvents();
        return result;
      }).catch(() => "continue" as const);
      if (status !== "continue") break;
      await sleep(0);
    }
    dropFrames();
    emitEvents();
    callLoop = null;
  })();
}

/** Joins the Studio for a call we placed or accepted; a failure leaves the call. */
async function connect(c: QxpClient, call: ReturnType<typeof callId>): Promise<void> {
  try {
    await c.connectCall(call);
  } catch (error) {
    // A refusal already ended the call; any other failure hangs it up so
    // that the other side stops waiting.
    if (errorOf(error) !== "unavailable") await c.hangUp(call).catch(() => undefined);
    emitEvents();
    throw error;
  }
  dropFrames();
  frames = c.callFrames();
  statementTimer = setInterval(sendStatements, STATEMENT_TAKE_MS);
  videoTier = FIRST_TIER;
  startCallLoop();
  emitEvents();
}

function mediaOf(request: CallMediaRequest): { audio: boolean; video: boolean; screen: boolean } {
  return { audio: request.audio, video: request.video, screen: false };
}

/** The page saw a network or visibility change: reopen the feed now instead of after its silence. */
function askReconnect(): boolean {
  if (!feedLoop || feedGeneration !== generation) return false;
  reconnectAsked = true;
  wake();
  return true;
}

/**
 * The core's background work while logged in: without it the client runs
 * out of tokens and queued deposits stay queued. It runs on the grid
 * `maintenanceAt + k * MAINTENANCE_MS`, at the ticks where the core has
 * work (`nextMaintenanceTick`), and at the drawn time of a queued shaped
 * deposit, which never waits for the grid. Takes its turn in
 * the queue like everything else; a failure (offline) is retried at the
 * next tick.
 *
 * The feed loop's wait ends at that tick and starts the work. The timer
 * below only fires when the loop did not get there (feed down, waiting to
 * reconnect, or busy): FEED_IDLE_MS after the tick.
 */
function startMaintenance(): void {
  if (maintenanceOn) return;
  maintenanceOn = true;
  maintenanceAt = Date.now();
  if (client) armMaintenance(client);
}

/** Re-arms the fallback timer; reads the client, so only from a queued task. */
function armMaintenance(c: QxpClient): void {
  if (maintenanceTimer !== null) clearTimeout(maintenanceTimer);
  maintenanceTimer = null;
  if (!maintenanceOn) return;
  const tick = c.nextMaintenanceTick(maintenanceAt, MAINTENANCE_MS);
  if (tick !== undefined) maintenanceTimer = setTimeout(runMaintenance, Math.max(0, tick + FEED_IDLE_MS - Date.now()));
}

function stopMaintenance(): void {
  maintenanceOn = false;
  if (maintenanceTimer !== null) clearTimeout(maintenanceTimer);
  maintenanceTimer = null;
}

function runMaintenance(): void {
  if (maintenanceRunning || !maintenanceOn) return;
  maintenanceRunning = true;
  const mine = generation;
  enqueue(async () => {
    const c = client;
    // Logged out: nothing to do until a login starts the work again.
    if (!c || !c.isLoggedIn()) {
      stopMaintenance();
      return;
    }
    if (mine === generation) {
      maintenanceAt = Date.now();
      try {
        await c.maintenance();
        loopCounts.maintenance += 1;
      } catch {
        loopCounts.maintenanceErrors += 1;
      }
      await persist();
      emitEvents();
      // Automatic downloads come due from maintenance.
      pumpTransfers();
      for (const message of retryCheck) toCheck.add(message);
      retryCheck.clear();
      checkWaitingMedia();
    }
    armMaintenance(c);
  })
    .catch(() => {
      loopCounts.maintenanceErrors += 1;
    })
    .finally(() => {
      maintenanceRunning = false;
    });
}

/** Chunks moved between two saves of the vault while a transfer runs. */
const STEPS_PER_SAVE = 8;
let transferLoop: Promise<void> | null = null;

/**
 * Moves file chunks one `transferStep` at a time, each its own turn in the
 * queue so page requests and the feed interleave; `maintenance()` alone
 * would move only 16 chunks every few seconds. Stops when the core has
 * nothing ready.
 */
function joined(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/**
 * The state of a file message, after handing the core the blobs of any part
 * it waits to check (an image or a voice memo is shown only once checked
 * whole). A part whose blobs are not all in the vault stays `checking`.
 */
async function checkedState(message: MessageId): Promise<AttachmentState> {
  const { open, c } = requireAccount();
  const parts = attachmentState(c.attachmentState(message));
  const waiting = [parts.full, parts.thumbnail].flatMap((p) => (p?.state === "checking" ? [p] : []));
  if (!waiting.length) return parts;
  await persist();
  for (const part of waiting) {
    const blobs = await Promise.all(Array.from({ length: part.pieces }, (_, piece) => open.mediaBlob(part.media, piece)));
    if (blobs.some((b) => b === null)) {
      console.warn("media check waits for its blobs", part.pieces);
      continue;
    }
    c.checkMedia(part.media, joined(blobs.flatMap((b) => (b ? [b] : []))));
  }
  await persist();
  emitEvents();
  return attachmentState(c.attachmentState(message));
}

/** Files whose state changed, to check here whether a part waits for its whole check. */
const toCheck = new Set<MessageId>();
let checking = false;

/**
 * Hands the core every whole image or voice memo it waits to check, from
 * the worker itself. The core starts no new download while four finished
 * ones wait (MAX_ACTIVE_DOWNLOADS): a check left to the page, which asks
 * only for files it shows and only when it hears of them, let later files
 * stay "scheduled" for good once a page had missed four. A part whose
 * blobs are not saved yet is tried again at the next maintenance.
 */
function checkWaitingMedia(): void {
  if (checking || !toCheck.size) return;
  checking = true;
  const mine = generation;
  void enqueue(async () => {
    const messages = [...toCheck];
    toCheck.clear();
    for (const message of messages) {
      if (mine !== generation || !client?.isLoggedIn()) return;
      const after = await checkedState(message).catch(() => null);
      if (after && [after.full, after.thumbnail].some((p) => p?.state === "checking")) retryCheck.add(message);
    }
  })
    .catch(() => undefined)
    .finally(() => {
      checking = false;
    });
}

/** Parts still waiting for blobs; maintenance puts them back in `toCheck`. */
const retryCheck = new Set<MessageId>();

/** Pieces of an avatar: one object of 59 376 bytes in pieces of 15 344 at least. */
const MAX_AVATAR_PIECES = 4;

/**
 * The avatar a contact shared, from the media cache: its pieces in the
 * vault, opened in order. `null` while none was shared or fetched.
 */
async function contactAvatar(contact: ConversationId, slot: "avatar" | "banner" = "avatar"): Promise<Uint8Array | null> {
  const media = requireAccount().c.contactProfile(contact)[slot];
  return media ? imageBytes(media) : null;
}

/** A group's description and image, the image read as `contactAvatar` reads one. */
async function groupAbout(c: QxpClient, group: ConversationId): Promise<GroupAbout> {
  const info = c.groupInfo(group);
  return { description: info.description ?? null, image: info.image ? await imageBytes(info.image) : null, hasImage: info.hasImage, mayEdit: info.mayEdit };
}

/** An image of the media cache (one object): its pieces in the vault, opened in order. */
async function imageBytes(media: MediaId): Promise<Uint8Array | null> {
  const { open, c } = requireAccount();
  await persist();
  const plain: Uint8Array[] = [];
  for (let piece = 0; piece < MAX_AVATAR_PIECES; piece++) {
    const blob = await open.mediaBlob(media, piece);
    if (!blob) break;
    plain.push(c.openMediaPiece(media, piece, blob));
  }
  return plain.length ? joined(plain) : null;
}

function pumpTransfers(): void {
  if (transferLoop) return;
  const mine = generation;
  transferLoop = (async () => {
    let steps = 0;
    for (;;) {
      const more = await enqueue(async () => {
        if (!client || mine !== generation || !client.isLoggedIn()) return false;
        const ready = await client.transferStep();
        steps += 1;
        if (!ready || steps % STEPS_PER_SAVE === 0) await persist();
        emitEvents();
        return ready;
      }).catch(() => false);
      if (!more) break;
      await sleep(0);
    }
    transferLoop = null;
  })();
}

/** Prepares a picked file for the core: an image is cleaned and gets its preview, anything else goes as is. */
async function sendAttachment(c: QxpClient, contact: ConversationId, draft: AttachmentDraft): Promise<MessageId> {
  // the core packs and checks the note; the page only encoded it.
  if (draft.kind === "voice") return c.sendAttachment(contact, { kind: "voice", mime: "audio/opus", waveform: draft.waveform }, packVoice(draft.bitrate, draft.frames, draft.lengths), undefined);
  if (draft.kind === "file") return c.sendAttachment(contact, { kind: "file", mime: "application/octet-stream", ...(draft.name ? { name: draft.name } : {}) }, draft.bytes, undefined);
  const clean = await cleanImage(draft.bytes, stripMetadata);
  return c.sendAttachment(contact, { kind: "image", mime: IMAGE_MIME }, clean.bytes, clean.preview);
}

/** The plaintext of a part's pieces from the vault. */
async function openPieces(media: MediaId, pieces: number): Promise<Uint8Array> {
  const { open, c } = requireAccount();
  // Blobs not yet written are still in the core's export queue: write them first.
  await persist();
  const plain: Uint8Array[] = [];
  for (let piece = 0; piece < pieces; piece++) {
    const blob = await open.mediaBlob(media, piece);
    if (!blob) {
      // A lost blob sends the part back to "Download" while the Poste keeps it.
      c.openMediaPiece(media, piece, undefined);
      await changed();
      throw new WorkerFailure("not found");
    }
    plain.push(c.openMediaPiece(media, piece, blob));
  }
  return joined(plain);
}

/** Name of the Web Lock that makes this worker the only client. */
export const CLIENT_LOCK = "qxp2-client";

/** How long a new tab waits for the lock (a reloading tab releases it). */
const LOCK_WAIT_MS = 3000;

function holdClientLock(): Promise<boolean> {
  const locks: LockManager | undefined = "locks" in navigator ? navigator.locks : undefined;
  // Without Web Locks the single-owner rule cannot be enforced: refuse.
  if (!locks) return Promise.resolve(false);
  return new Promise((resolve) => {
    locks
      .request(CLIENT_LOCK, { signal: AbortSignal.timeout(LOCK_WAIT_MS) }, () => {
        resolve(true);
        return new Promise<void>(() => undefined);
      })
      .catch(() => resolve(false));
  });
}

/**
 * A call this device placed or joined ends for everyone in it before its keys
 * go; one that still rings is left to the person's other devices.
 */
async function endCalls(): Promise<void> {
  const joined = client?.isLoggedIn() ? client.callList().filter((c) => c.state.state !== "ringing") : [];
  // Without a network the others see us leave when the relay loses us.
  for (const { call } of joined) await client?.hangUp(call).catch(() => undefined);
  if (joined.length) emitEvents();
}

async function stopFeed(): Promise<void> {
  generation += 1;
  dropFrames();
  channelWanted = false;
  wakeChannelLoop?.();
  if (client) {
    await client.closeFeed();
    await client.closeChannel();
  }
}

/**
 * Keeps the channel's reader connection open while its screen is open; a
 * split view holds it until the user acknowledges. The feed loop's
 * `waitFeed` reads it, so one wait covers both connections, and answers
 * `"channel"` when it was closed. Opening again catches up from the last
 * verified post.
 */
function startChannel(): void {
  channelWanted = true;
  if (channelLoop && channelGeneration === generation) return;
  const mine = generation;
  channelGeneration = mine;
  channelLoop = (async () => {
    let attempt = 0;
    channelLost = false;
    while (channelWanted && mine === generation) {
      const step = await enqueue(async (): Promise<"stop" | "hold" | "open"> => {
        if (!client || !channelWanted || mine !== generation || !client.isLoggedIn()) return "stop";
        if (channelOf(client, channelId)?.health === "splitView") return "hold";
        await client.openChannel(channelId);
        await persist();
        emitEvents();
        return "open";
      }).catch((): "retry" => "retry");
      if (step === "stop") break;
      if (step === "hold") {
        await channelNap(HOLD_CHECK_MS);
        continue;
      }
      if (step === "retry") {
        loopCounts.channelConnectErrors += 1;
        await channelNap(reconnectDelay(attempt++));
        continue;
      }
      attempt = 0;
      while (!channelLost && channelWanted && mine === generation) await channelNap(HOLD_CHECK_MS);
      if (!channelLost) break;
      channelLost = false;
      loopCounts.channelReconnects += 1;
      await channelNap(reconnectDelay(attempt++));
    }
    if (channelGeneration === mine) channelLoop = null;
  })();
}

class WorkerFailure extends Error {}

/** A signed configuration older than one this browser accepted. */
class ConfigRollback extends Error {}

function requireClient(): QxpClient {
  if (client) return client;
  throw new WorkerFailure(vaultView().locked ? "locked" : "not initialized");
}

function requireAccount(): { open: OpenAccount; c: QxpClient } {
  const c = requireClient();
  if (!account || !c.isLoggedIn()) throw new WorkerFailure("not logged in");
  return { open: account, c };
}

/**
 * The client a log-in runs on: a fresh one, or that of the account shown
 * when it is logged out. Never one that is logged in: the core would replace
 * the login and the session only, and the device identity, the tokens and
 * the name of one person would become another's.
 */
async function clientToLogIn(login: string): Promise<QxpClient> {
  if (vaultCache.registry.current === null) {
    if (account) {
      // Its entry was made and could not be read back: the page is told of it now, and nothing runs on it.
      await refreshVault();
      pushSnapshot([]);
      throw new WorkerFailure("invalid input");
    }
    // Before the server is asked: it would keep an account this browser has no room for.
    if (vaultCache.registry.accounts.length >= MAX_ACCOUNTS) throw new StoreError("full");
    if (client?.isLoggedIn()) dropOpen();
    client ??= await newClient(undefined);
  }
  const c = requireClient();
  if (c.isLoggedIn()) throw new WorkerFailure("invalid input");
  // Its session has ended, and its person logs in again; nobody else does here.
  const holder = c.login_name();
  if (holder !== undefined && holder !== canonicalLogin(login)) throw new WorkerFailure("other login");
  return c;
}

/** After an account operation: persist, start the feed, answer with the state. */
async function afterLogin(): Promise<Snapshot> {
  try {
    await persist(false, true);
  } finally {
    // Its first save may have failed: the account is there and logged in all the same, and the loops save it.
    if (account) {
      startFeed();
      startMaintenance();
    } else {
      // No entry to keep it in: nobody else's log-in may find this client, and the person logs in again.
      dropOpen();
    }
  }
  return snapshot();
}

/** Stops the feed and saves the open account before it is closed; when that fails, it goes on as before. */
async function settle(): Promise<void> {
  const reading = channelWanted;
  try {
    await endCalls();
    await stopFeed();
    await persist();
  } catch (error) {
    goOn(reading);
    throw error;
  }
}

/** The account stays open after all: its feed runs again, and its channel when one was on screen. */
function goOn(reading: boolean): void {
  startFeed();
  if (reading) startChannel();
}

/** Frees the client and forgets the key material, the operator key given on this account included. */
function dropOpen(): void {
  adminServer = null;
  client?.free();
  client = null;
  account?.close();
  account = null;
}

/** Saves and closes the open account. */
async function closeAccount(): Promise<void> {
  await settle();
  dropOpen();
  unreadable = null;
}

/**
 * Opens `target` (`null`: a new login) in place of the account shown. That
 * one stays in memory, and the registry's current one, until the other is
 * open: a failure at any step leaves everything as the page shows it.
 */
async function moveTo(target: string | null): Promise<void> {
  const reading = channelWanted;
  await settle();
  const shown = { client, account, unreadable, refused, refusedPages, adminServer };
  const cache = { ...vaultCache };
  client = null;
  account = null;
  adminServer = null;
  try {
    await openCurrent(target);
    await requireStore().setCurrent(target);
  } catch (error) {
    await stopFeed();
    dropOpen();
    ({ client, account, unreadable, refused, refusedPages, adminServer } = shown);
    Object.assign(vaultCache, cache);
    goOn(reading);
    throw error;
  }
  shown.client?.free();
  shown.account?.close();
}

/**
 * Opens the registry's current account: a fresh logged-out client when there
 * is none, nothing (locked) when it needs a secret, nothing either when what
 * is stored cannot be read (`unreadable` says why). `target`: see `refreshVault`.
 */
async function openCurrent(target?: string | null): Promise<void> {
  const s = requireStore();
  unreadable = null;
  refused = null;
  await refreshVault(target);
  const current = vaultCache.registry.current;
  if (current !== null) {
    try {
      account = await OpenAccount.openDevice(s, current);
    } catch (error) {
      unreadable = whyUnreadable(error);
      return;
    }
    if (!account) {
      // Locked: nothing runs until the user opens it.
      return;
    }
  }
  await openClient();
}

/** `opening` the current account; a configuration refused for it is told by the snapshot (`refused`). */
async function orRefused(opening: Promise<void>): Promise<void> {
  try {
    await opening;
  } catch (error) {
    const code = errorOf(failureOf(error));
    if (vaultCache.registry.current === null || !isConfigRefusal(code)) throw error;
    refused = code;
  }
}

/**
 * Opens what is left once an account is erased. The erasure is done whatever
 * comes next: with no other account, a fresh client that the configuration
 * refuses is told at the next log-in, which asks for one again.
 */
async function openAfterErasure(): Promise<void> {
  try {
    await orRefused(openCurrent());
  } catch (error) {
    if (vaultCache.registry.current !== null) throw error;
  }
}

/**
 * `newer`: written by a later version of the app, which can read it.
 * `damaged`: only what the stored bytes themselves show. Anything else is
 * this browser's trouble (`storage`), which another try may not meet.
 */
function whyUnreadable(error: unknown): Unreadable {
  if (error instanceof VaultFormatError) return error.reason === "newerFormat" ? "newer" : "damaged";
  if (error instanceof SlotError && error.reason === "newer") return "newer";
  if (error instanceof SlotError || error instanceof StoreError || isUndecryptable(error)) return "damaged";
  const code = errorOf(error);
  return code === "unsupported" ? "newer" : code === "stateCorrupted" ? "damaged" : "storage";
}

/**
 * The client of the open account (a fresh one without an account), from its
 * saved state and message pages, loaded before anything reads messages or
 * touches the network. A state that does not open leaves the account as it
 * is, key and data, without a client; a page that does not open costs that
 * page only. Saved at once: repairs, and a state that still held its
 * messages (vault format 2), are then written.
 */
async function openClient(): Promise<void> {
  let pages: OpenedPage[] = [];
  try {
    const contents = account ? await account.load() : null;
    pages = account ? await account.pages() : [];
    // Pages are only ever written with a state: it was lost.
    if (!contents && pages.length) throw new StoreError("format");
    if (account && contents?.label) vaultCache.labels.set(account.id, contents.label);
    client = await newClient(contents?.coreState);
    refusedPages = importPages(client, pages);
    await persist(true);
  } catch (error) {
    client?.free();
    client = null;
    if (account && !isConfigRefusal(errorOf(failureOf(error)))) {
      unreadable = whyUnreadable(error);
      return;
    }
    // The configuration was refused, not the account: closed, to be opened again.
    account?.close();
    account = null;
    throw error;
  }
  startFeed();
  startMaintenance();
}

/** Every text of the unreadable account's pages that its key still opens. */
async function readable(): Promise<ReadableMessage[]> {
  if (unreadable === null) throw new WorkerFailure("invalid input");
  const pages = account ? await account.pages() : [];
  return pages.flatMap((p) => (p.bytes ? QxpClient.readableMessages(p.bytes) : []));
}

async function unlock(secret: Unlock): Promise<UnlockResult> {
  const s = requireStore();
  const current = vaultCache.registry.current;
  if (current === null || account || refused !== null) throw new WorkerFailure("invalid input");
  let opened: Awaited<ReturnType<typeof OpenAccount.unlock>>;
  try {
    opened = await OpenAccount.unlock(s, current, secret);
  } catch (error) {
    if (!(error instanceof SlotError) || error.reason !== "format") throw error;
    // The slot itself is damaged: no secret was wrong.
    unreadable = "damaged";
    return { outcome: "unlocked", snapshot: snapshot() };
  }
  if (!opened.account) {
    if (opened.wiped) await openAfterErasure();
    else await refreshVault();
    return { outcome: opened.wiped ? "wiped" : "wrong", snapshot: snapshot() };
  }
  account = opened.account;
  await orRefused(openClient());
  await refreshVault();
  return { outcome: "unlocked", snapshot: snapshot() };
}

/** Runs a change of the open account's protection, then answers with the state. */
async function protect(change: (open: OpenAccount, contents: VaultContents) => Promise<void>): Promise<Snapshot> {
  const { open, c } = requireAccount();
  // Pages are resealed from the vault: write the pending ones first.
  await persist();
  try {
    await change(open, contentsOf(c));
  } finally {
    // A refused change may have counted a wrong attempt.
    await refreshVault();
  }
  return snapshot();
}

/**
 * Requests wait their turn: a switch before this one, or a login whose first
 * save failed, may have changed the account it is about. The page then gets
 * the present state, before the refusal: what is asked next is about that.
 */
function requireCurrent(shown: AccountId | null): void {
  if (shown === vaultCache.registry.current) return;
  pushSnapshot([]);
  // The very next task of the queue: what a failed first save left is kept before anything else.
  void enqueue(() => persist()).catch(() => undefined);
  throw new WorkerFailure("invalid input");
}

/**
 * Erases the open account's keys and conversations on this device only (the
 * other accounts of this browser stay), then opens the registry's current one.
 */
async function forgetOpenAccount(): Promise<void> {
  await endCalls();
  await stopFeed();
  // An account whose key slot does not open is the current one, never open.
  const leaving = account?.id ?? (unreadable === null ? null : vaultCache.registry.current);
  dropOpen();
  if (leaving !== null) {
    await requireStore().removeAccount(leaving);
    vaultCache.labels.delete(leaving);
  }
  await openAfterErasure();
}

/** After a change of the open client that the page shows: saved, events out, state back. */
async function groupChange(c: QxpClient, group: ConversationId, change: GroupChange): Promise<void> {
  switch (change.kind) {
    case "remove":
      return c.removeGroupMember(group, change.member);
    case "ban":
      return c.banGroupMembers(group, [change.member]);
    case "unban":
      return c.unbanGroupMembers(group, [change.member]);
    case "role":
      return c.setGroupRole(group, change.member, change.role);
    case "mute":
      return c.muteGroupMember(group, change.member, change.untilMs ?? undefined);
    case "decide":
      return c.decideJoinRequest(group, change.request, change.accept);
    case "policy":
      return c.setGroupPolicy(group, change.change);
    case "timer":
      return c.setGroupTimer(group, change.timer);
    case "delete":
      return c.moderatorDelete(group, change.targets);
    case "leave":
      return c.leaveGroup(group);
    case "revokeLink":
      return c.revokeGroupInvite(group, change.invite);
    case "description":
      return c.setGroupDescription(group, change.description);
    case "image":
      return c.setGroupImage(group, change.image ?? undefined);
  }
}

async function changed(): Promise<Snapshot> {
  await persist();
  emitEvents();
  return snapshot();
}

async function handle(req: WorkerRequest): Promise<WorkerResponse> {
  const { id } = req;
  // The one check of the account a request names; `ANY_ACCOUNT` lists those that name none.
  if (!forAnyAccount(req)) requireCurrent(req.account);
  // The one check of the chat a send names: what was written with one chat on screen never goes to another.
  if (isSend(req) && req.onScreen !== (req.op === "polls.create" ? req.group : req.contact)) throw new WorkerFailure("invalid input");
  switch (req.op) {
    case "init": {
      // One client per browser profile: two tabs running the same MLS state
      // would overwrite each other's vault (state rollback, tokens spent
      // twice). The lock is held for the worker's lifetime.
      if (!(await holdClientLock())) throw new WorkerFailure("busy");
      configJson = JSON.stringify(req.config);
      signedConfig = req.signedConfig;
      await init();
      store = await VaultStore.open();
      watchNetwork();
      await orRefused(openCurrent());
      return { id, op: req.op, ok: true, result: snapshot() };
    }
    case "snapshot":
      return { id, op: req.op, ok: true, result: snapshot() };
    case "account.register":
      await (await clientToLogIn(req.login)).register(req.login, req.password, req.displayName, req.invite);
      try {
        return { id, op: req.op, ok: true, result: await afterLogin() };
      } catch (error) {
        // The server has the account all the same: the person logs in to it, a second registration would find the name taken.
        throw account ? error : new WorkerFailure("not kept");
      }
    case "account.login":
      await (await clientToLogIn(req.login)).login(req.login, req.password);
      return { id, op: req.op, ok: true, result: await afterLogin() };
    case "account.logout":
      // An unreadable account has no client; the person may still erase it,
      // but not because the browser's storage failed once.
      if (unreadable === null || unreadable === "storage") requireClient();
      await forgetOpenAccount();
      return { id, op: req.op, ok: true, result: snapshot() };
    case "account.changePassword":
      await requireAccount().c.changePassword(req.current, req.next);
      return { id, op: req.op, ok: true, result: await changed() };
    case "account.delete":
      // The Guichet deletes the account first; only then this device forgets it.
      await requireAccount().c.deleteAccount(req.password);
      await forgetOpenAccount();
      return { id, op: req.op, ok: true, result: snapshot() };
    case "recovery.generate":
      return { id, op: req.op, ok: true, result: recoveryChallenge(requireAccount().c.recoveryGenerate()) };
    case "recovery.replace":
      return { id, op: req.op, ok: true, result: recoveryChallenge(requireAccount().c.recoveryReplace()) };
    case "recovery.confirm":
      await requireAccount().c.recoveryConfirm(req.password, req.answers);
      return { id, op: req.op, ok: true, result: await changed() };
    case "recovery.changeSeen":
      requireAccount().c.recoveryChangeSeen();
      return { id, op: req.op, ok: true, result: await changed() };
    case "recovery.check":
      return { id, op: req.op, ok: true, result: recoveryWordsValid(req.words) };
    case "recovery.login":
      await (await clientToLogIn(req.login)).recoveryLogin(req.login, req.words, req.newPassword);
      return { id, op: req.op, ok: true, result: await afterLogin() };
    case "invites.create": {
      const link = inviteLink(await saving(() => requireClient().createInvite()));
      return { id, op: req.op, ok: true, result: link };
    }
    case "invites.accept": {
      const contact = conversationId(await requireClient().acceptInvite(req.link));
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: contact };
    }
    case "invites.createCode": {
      const code = inviteCode(await requireAccount().c.createInviteCode());
      await persist();
      return { id, op: req.op, ok: true, result: code };
    }
    case "invites.acceptCode": {
      const contact = conversationId(await requireAccount().c.acceptInviteCode(req.code));
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: contact };
    }
    case "backup.now": {
      const version = await requireAccount().c.backupNow();
      await persist();
      return { id, op: req.op, ok: true, result: version };
    }
    case "backup.restore": {
      const c = requireAccount().c;
      try {
        const restored = restoredBackup(await c.restoreBackup(req.words));
        return { id, op: req.op, ok: true, result: { restored, snapshot: await changed() } };
      } finally {
        // A refusal still changes the state (backups start on `notFound`)
        // and may raise `backup-rollback`: saved and pushed either way.
        await persist();
        emitEvents();
      }
    }
    case "conversations.page": {
      const request = req.before === null ? { limit: req.limit } : { before: req.before, limit: req.limit };
      return { id, op: req.op, ok: true, result: requireClient().messagePage(req.contact, request) };
    }
    case "conversations.thread":
      return { id, op: req.op, ok: true, result: requireClient().threadMessages(req.contact, req.root) };
    case "conversations.send": {
      // `silent` asks the receiver not to make a sound; the existing `sendSilently` carries it end-to-end.
      const sent = req.silent ? await requireClient().sendSilently(req.contact, req.content) : await requireClient().send(req.contact, req.content);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: sent };
    }
    case "conversations.markRead": {
      requireAccount().c.markRead(req.contact, req.upTo);
      return { id, op: req.op, ok: true, result: await changed() };
    }
    case "chatFlags.set":
      requireAccount().c.setChatFlags(req.contact, req.flags);
      return { id, op: req.op, ok: true, result: await changed() };
    case "chatFlags.markRead":
      requireAccount().c.markChatRead(req.contact);
      return { id, op: req.op, ok: true, result: await changed() };
    case "chatFlags.clearHistory":
      requireAccount().c.clearHistory(req.contact);
      return { id, op: req.op, ok: true, result: await changed() };
    case "attachments.send": {
      const c = requireAccount().c;
      let sent: MessageId;
      try {
        sent = await sendAttachment(c, req.contact, req.draft);
      } catch (error) {
        if (error instanceof NotAnImage) throw new WorkerFailure("not an image");
        throw error;
      }
      await persist();
      emitEvents();
      pumpTransfers();
      return { id, op: req.op, ok: true, result: sent };
    }
    case "attachments.state":
      return { id, op: req.op, ok: true, result: await checkedState(req.message) };
    case "attachments.fetch": {
      const c = requireAccount().c;
      c.fetchAttachment(req.message, req.part);
      await persist();
      pumpTransfers();
      return { id, op: req.op, ok: true, result: attachmentState(c.attachmentState(req.message)) };
    }
    case "attachments.cancel": {
      const c = requireAccount().c;
      c.cancelAttachment(req.message);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: attachmentState(c.attachmentState(req.message)) };
    }
    case "attachments.voice":
      return { id, op: req.op, ok: true, result: voiceFrames(await openPieces(req.media, req.pieces)) };
    case "attachments.open":
      return { id, op: req.op, ok: true, result: await openPieces(req.media, req.pieces) };
    case "media.shared": {
      const { conversation, kind, limit } = req;
      const query = req.before === null ? { conversation, kind, limit } : { conversation, kind, before: req.before, limit };
      return { id, op: req.op, ok: true, result: requireClient().sharedMedia(query) };
    }
    case "media.usage":
      await persist();
      return { id, op: req.op, ok: true, result: mediaUsage(await requireAccount().open.mediaUsage()) };
    case "media.wipe": {
      const { open, c } = requireAccount();
      c.wipeMediaCache();
      await changed();
      return { id, op: req.op, ok: true, result: mediaUsage(await open.mediaUsage()) };
    }
    case "conversations.toggleReaction": {
      const mine = await requireAccount().c.toggleReaction(req.contact, req.target, req.emoji);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: mine };
    }
    case "emoji.prefs": {
      const c = requireAccount().c;
      if (req.clear) c.clearRecentEmoji();
      if (req.tone !== null) c.setEmojiTone(req.tone);
      if (req.use !== null) c.noteEmojiUsed(req.use);
      if (req.clear || req.tone !== null || req.use !== null) await persist();
      return { id, op: req.op, ok: true, result: c.emojiPrefs() };
    }
    case "conversations.editHistory":
      return { id, op: req.op, ok: true, result: requireClient().editHistory(req.contact, req.message) };
    case "settings.get":
      return { id, op: req.op, ok: true, result: settingsOf(requireAccount().c) };
    case "settings.set": {
      const c = requireAccount().c;
      c.setSettings(req.settings);
      await persist();
      return { id, op: req.op, ok: true, result: settingsOf(c) };
    }
    case "settings.applyProfile": {
      const c = requireAccount().c;
      c.applyPrivacyProfile(req.profile);
      await persist();
      return { id, op: req.op, ok: true, result: settingsOf(c) };
    }
    case "settings.setDevice": {
      const c = requireAccount().c;
      c.setDeviceSettings(req.device);
      await persist();
      return { id, op: req.op, ok: true, result: settingsOf(c) };
    }
    case "settings.conversation":
      return { id, op: req.op, ok: true, result: conversationSettings(requireAccount().c.conversationSettings(req.contact)) };
    case "settings.setConversation": {
      const c = requireAccount().c;
      c.setConversationSettings(req.contact, req.settings);
      await persist();
      return { id, op: req.op, ok: true, result: conversationSettings(c.conversationSettings(req.contact)) };
    }
    case "channel.posts":
      return { id, op: req.op, ok: true, result: requireAccount().c.channelPosts(req.before ?? undefined, req.limit, req.channel ?? undefined) };
    case "channel.status":
      return { id, op: req.op, ok: true, result: requireAccount().c.channelStatus(req.channel ?? undefined) };
    case "channel.open": {
      requireAccount();
      const next = req.channel ?? undefined;
      const moved = next !== channelId;
      channelId = next;
      startChannel();
      // Another channel while the loop holds one: it opens the new one at its next turn.
      if (moved) {
        channelLost = true;
        wakeChannelLoop?.();
      }
      return { id, op: req.op, ok: true, result: snapshot() };
    }
    case "channel.close":
      // Runs in the queue, so the loop is between two calls: its next turn sees the flag and stops.
      channelWanted = false;
      wakeChannelLoop?.();
      await requireClient().closeChannel();
      return { id, op: req.op, ok: true, result: snapshot() };
    case "channel.acknowledgeSplitView": {
      requireAccount().c.acknowledgeChannelSplitView(req.channel ?? undefined);
      const state = await changed();
      wakeChannelLoop?.();
      return { id, op: req.op, ok: true, result: state };
    }
    case "channel.followed":
      return { id, op: req.op, ok: true, result: requireAccount().c.followedChannels() };
    case "channel.follow": {
      const channel = await requireAccount().c.followChannel(req.link);
      await persist();
      return { id, op: req.op, ok: true, result: channel };
    }
    case "channel.unfollow": {
      await requireAccount().c.unfollowChannel(req.channel);
      return { id, op: req.op, ok: true, result: await changed() };
    }
    case "channel.create": {
      const channel = await requireAccount().c.createChannel(req.name, req.description, req.listed);
      await persist();
      return { id, op: req.op, ok: true, result: channel };
    }
    case "channel.link":
      return { id, op: req.op, ok: true, result: requireAccount().c.channelLink(req.channel) };
    case "channel.role":
      return { id, op: req.op, ok: true, result: requireAccount().c.channelRole(req.channel) };
    case "channel.post": {
      const index = await requireAccount().c.channelPost(req.channel, req.text, req.replyTo ?? undefined);
      await persist();
      return { id, op: req.op, ok: true, result: index };
    }
    case "channel.retract":
      await requireAccount().c.channelRetract(req.channel, req.index);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    case "channel.moderatorKey": {
      // Made once, then kept: the vault saves it.
      const key = requireAccount().c.channelModeratorKey(req.channel);
      await persist();
      return { id, op: req.op, ok: true, result: key };
    }
    case "channel.moderators":
      return { id, op: req.op, ok: true, result: requireAccount().c.channelModerators(req.channel) };
    case "channel.addModerator":
      await requireAccount().c.channelAddModerator(req.channel, req.key, req.name);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    case "channel.revokeModerator":
      await requireAccount().c.channelRevokeModerator(req.channel, req.moderator);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    case "channel.exportRootKey":
      return { id, op: req.op, ok: true, result: requireAccount().c.exportChannelRootKey(req.channel, req.passphrase) };
    case "conversations.selfUpdate":
      await requireClient().selfUpdate(req.contact);
      await persist();
      return { id, op: req.op, ok: true, result: snapshot() };
    case "contacts.safetyNumber":
      return { id, op: req.op, ok: true, result: safetyNumber(requireClient().safetyNumber(req.contact)) };
    case "contacts.safety":
      return { id, op: req.op, ok: true, result: safetyView(requireClient().safety(req.contact), "safety") };
    case "contacts.setVerified":
      requireClient().setVerified(req.contact, req.key);
      await persist();
      return { id, op: req.op, ok: true, result: snapshot() };
    case "contacts.confirmKey":
      requireClient().confirmKey(req.contact, req.key);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    case "contacts.checkFailed":
      requireClient().checkFailed(req.contact, req.key);
      await persist();
      return { id, op: req.op, ok: true, result: snapshot() };
    case "contacts.verifyQr": {
      const verification = requireClient().verifyQr(req.contact, req.scanned);
      return { id, op: req.op, ok: true, result: { verification, snapshot: await changed() } };
    }
    case "contacts.block":
      requireClient().block(req.contact);
      return { id, op: req.op, ok: true, result: await changed() };
    case "contacts.unblock":
      requireClient().unblock(req.contact);
      return { id, op: req.op, ok: true, result: await changed() };
    case "contacts.remove":
      requireClient().removeContact(req.contact);
      return { id, op: req.op, ok: true, result: await changed() };
    case "contacts.decodeQr":
      return { id, op: req.op, ok: true, result: qrContent(qrDecode(req.text)) };
    case "conversations.deleteForEveryone": {
      await requireAccount().c.send(req.contact, { type: "delete", targets: [req.target] });
      return { id, op: req.op, ok: true, result: await changed() };
    }
    case "contacts.badges": {
      const c = requireAccount().c;
      return { id, op: req.op, ok: true, result: { shown: c.shownBadges(req.contact), peer: c.contactBadges(req.contact) } };
    }
    case "contacts.setBadge": {
      const c = requireAccount().c;
      if (req.shown) await c.showBadge(req.contact, req.badge);
      else await c.hideBadge(req.contact, req.badge);
      await changed();
      return { id, op: req.op, ok: true, result: { shown: c.shownBadges(req.contact), peer: c.contactBadges(req.contact) } };
    }
    case "contacts.rotateKey":
      await requireAccount().c.rotateContactKey(req.contact);
      return { id, op: req.op, ok: true, result: await changed() };
    case "profile.avatar":
      return { id, op: req.op, ok: true, result: requireAccount().c.avatar() ?? null };
    case "profile.setAvatar": {
      const c = requireAccount().c;
      c.setAvatar(req.image ?? undefined);
      await changed();
      return { id, op: req.op, ok: true, result: c.avatar() ?? null };
    }
    case "profile.contactAvatar":
      return { id, op: req.op, ok: true, result: await contactAvatar(req.contact) };
    case "profile.banner":
      return { id, op: req.op, ok: true, result: requireAccount().c.banner() ?? null };
    case "profile.setBanner": {
      const c = requireAccount().c;
      c.setBanner(req.image ?? undefined);
      await changed();
      return { id, op: req.op, ok: true, result: c.banner() ?? null };
    }
    case "profile.contactBanner":
      return { id, op: req.op, ok: true, result: await contactAvatar(req.contact, "banner") };
    case "admin.connect": {
      if (!/^https?:\/\/[^/?#\s]+$/.test(req.url.replace(/\/+$/, ""))) throw new AdminRefusal("invalid");
      const server = { url: req.url.replace(/\/+$/, ""), key: req.key.trim() };
      const catalogue = await adminRequest(server, "GET", "/admin/v1/badges");
      adminServer = server;
      return { id, op: req.op, ok: true, result: grantable(catalogue) };
    }
    case "admin.accountBadges":
      return { id, op: req.op, ok: true, result: heldBadges(await adminRequest(requireAdmin(), "GET", adminAccountBadgesPath(req.login))) };
    case "admin.grant":
    case "admin.revoke":
      await adminRequest(requireAdmin(), req.op === "admin.grant" ? "POST" : "DELETE", adminAccountBadgesPath(req.login, req.badge));
      return { id, op: req.op, ok: true, result: null };
    case "groups.prepare":
      requireAccount().c.prepareGroup();
      return { id, op: req.op, ok: true, result: null };
    case "groups.create": {
      const group = conversationId(requireAccount().c.createGroup(req.name, req.kind));
      // The page shows the group at once; the vault save is the very next
      // task of the queue, before anything can use the group (a group of
      // one is not on the server yet: nothing else depends on this save).
      emitEvents();
      void enqueue(() => persist()).catch(() => undefined);
      return { id, op: req.op, ok: true, result: group };
    }
    case "groups.join": {
      // The name the user chose for this group: never the login.
      const title = await requireAccount().c.joinGroupByLink(req.link, req.name);
      await changed();
      return { id, op: req.op, ok: true, result: title };
    }
    case "groups.preview":
      return { id, op: req.op, ok: true, result: await requireAccount().c.previewGroupLink(req.link) };
    case "groups.invite": {
      const link = await requireAccount().c.createGroupInvite(req.group, req.uses, req.approval, req.days);
      await changed();
      return { id, op: req.op, ok: true, result: link };
    }
    case "groups.image": {
      const media = requireAccount().c.groupInfo(req.group).image;
      return { id, op: req.op, ok: true, result: media ? await imageBytes(media) : null };
    }
    case "groups.detail": {
      const c = requireAccount().c;
      const g = req.group;
      return { id, op: req.op, ok: true, result: { members: c.groupMembers(g), policy: c.groupPolicy(g), requests: c.groupJoinRequests(g), links: c.groupInviteLinks(g), about: await groupAbout(c, g), bans: c.groupBans(g), log: c.groupAdminLog(g), names: c.groupLogNames(g), badges: c.groupMemberBadges(g), fingerprint: c.groupMemberListFingerprint(g) } };
    }
    case "groups.change":
      await groupChange(requireAccount().c, req.group, req.change);
      return { id, op: req.op, ok: true, result: await changed() };
    case "polls.create": {
      const poll = await requireAccount().c.createPoll(req.group, req.poll);
      await changed();
      return { id, op: req.op, ok: true, result: poll };
    }
    case "polls.vote":
      await requireAccount().c.votePoll(req.group, req.poll, req.choices);
      await changed();
      return { id, op: req.op, ok: true, result: null };
    case "polls.close":
      await requireAccount().c.closePoll(req.group, req.poll);
      await changed();
      return { id, op: req.op, ok: true, result: null };
    case "polls.view":
      return { id, op: req.op, ok: true, result: requireAccount().c.pollView(req.group, req.poll) };
    case "profile.get":
      return { id, op: req.op, ok: true, result: requireAccount().c.profile() };
    case "profile.set": {
      const c = requireAccount().c;
      c.setProfile(req.profile);
      await persist();
      return { id, op: req.op, ok: true, result: c.profile() };
    }
    case "profile.contact":
      return { id, op: req.op, ok: true, result: requireAccount().c.contactProfile(req.contact) };
    case "search.messages": {
      const query: SearchQuery = { text: req.text, limit: req.limit, offset: req.offset };
      if (req.conversation !== null) query.conversation = req.conversation;
      return { id, op: req.op, ok: true, result: { messages: requireAccount().c.search(query).messages } };
    }
    case "conversations.setOpen":
      requireClient().setOpenConversation(req.contact ?? undefined);
      return { id, op: req.op, ok: true, result: true };
    case "conversations.typing":
      return { id, op: req.op, ok: true, result: await requireClient().typing(req.contact) };
    case "release.check":
      return { id, op: req.op, ok: true, result: releaseLogStatus(await requireClient().checkRelease(req.version, req.manifestSha256)) };
    case "diagnostics":
      return { id, op: req.op, ok: true, result: { core: client ? client.diagnostics() : null, loop: { ...loopCounts } } };
    case "feed.reconnect":
      return { id, op: req.op, ok: true, result: askReconnect() };
    case "feed.acknowledgeSplitView": {
      requireAccount().c.acknowledgeFeedSplitView();
      const state = await changed();
      wake();
      return { id, op: req.op, ok: true, result: state };
    }
    case "vault.unlockPassphrase":
      return { id, op: req.op, ok: true, result: await unlock({ kind: "passphrase", passphrase: req.passphrase }) };
    case "vault.unlockWebAuthn":
      return { id, op: req.op, ok: true, result: await unlock({ kind: "webauthn", secret: req.secret }) };
    case "vault.lock": {
      const { open } = requireAccount();
      if (open.slot.mode !== "sealed") throw new WorkerFailure("invalid input");
      await closeAccount();
      await refreshVault();
      return { id, op: req.op, ok: true, result: snapshot() };
    }
    case "vault.readable":
      return { id, op: req.op, ok: true, result: await readable() };
    case "vault.setPassphrase":
      return { id, op: req.op, ok: true, result: await protect((open, contents) => open.setPassphrase(contents, req.passphrase, req.current)) };
    case "vault.setWebAuthn":
      return { id, op: req.op, ok: true, result: await protect((open) => open.setWebAuthn(req.credentialId, req.prfSalt, req.secret, req.current)) };
    case "vault.removeProtection":
      return { id, op: req.op, ok: true, result: await protect((open, contents) => open.removeWrap(contents, req.kind, req.current)) };
    case "vault.setAutoLock": {
      const { open } = requireAccount();
      const minutes = req.minutes;
      if (minutes !== null && !AUTO_LOCK_CHOICES.some((m) => m === minutes)) throw new WorkerFailure("invalid input");
      await requireStore().setAutoLock(open.id, minutes);
      await refreshVault();
      return { id, op: req.op, ok: true, result: snapshot() };
    }
    case "vault.setMaxFailures": {
      const max = req.max;
      if (max !== null && !MAX_FAILURE_CHOICES.some((m) => m === max)) throw new WorkerFailure("invalid input");
      return { id, op: req.op, ok: true, result: await protect((open) => open.setMaxFailures(max)) };
    }
    case "accounts.switch": {
      const target = req.account;
      if (!vaultCache.registry.accounts.some((a) => a.id === target)) throw new WorkerFailure("not found");
      await moveTo(target);
      return { id, op: req.op, ok: true, result: snapshot() };
    }
    case "accounts.add": {
      // A new account would run on the configuration just refused.
      if (refused !== null) throw new WorkerFailure("invalid input");
      await moveTo(null);
      return { id, op: req.op, ok: true, result: snapshot() };
    }
    case "calls.start": {
      const c = requireAccount().c;
      const call = callId(await c.startCall(req.contact, mediaOf(req.media)));
      await persist();
      await connect(c, call);
      return { id, op: req.op, ok: true, result: call };
    }
    case "calls.accept": {
      const c = requireAccount().c;
      await c.acceptCall(req.call);
      const host = c.callHostView(req.call) ?? null;
      if (host && !host.canJoin) {
        if (host.mustAsk) await c.sendJoinRequest(req.call);
        await persist();
        emitEvents();
        return { id, op: req.op, ok: true, result: null };
      }
      await persist();
      await connect(c, req.call);
      return { id, op: req.op, ok: true, result: null };
    }
    case "calls.decline":
      await requireAccount().c.declineCall(req.call);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "calls.hangUp":
      await requireAccount().c.hangUp(req.call);
      dropFrames();
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "calls.openMedia":
      await requireAccount().c.openCallMedia("direct");
      return { id, op: req.op, ok: true, result: null };
    case "calls.offer":
      await requireAccount().c.offerCallMedia(req.sdp);
      return { id, op: req.op, ok: true, result: null };
    case "calls.setMedia":
      await requireAccount().c.setMediaState(req.media);
      return { id, op: req.op, ok: true, result: null };
    case "calls.setTier":
      videoTier = req.tier;
      return { id, op: req.op, ok: true, result: null };
    case "calls.frameCounts":
      return { id, op: req.op, ok: true, result: frames ? frames.counts() : null };
    case "calls.startWaiting": {
      const c = requireAccount().c;
      const call = callId(await c.startCallWithWaitingRoom(req.contact, mediaOf(req.media)));
      await persist();
      await connect(c, call);
      return { id, op: req.op, ok: true, result: call };
    }
    case "calls.hostView":
      return { id, op: req.op, ok: true, result: requireAccount().c.callHostView(req.call) ?? null };
    case "calls.connect": {
      const c = requireAccount().c;
      await connect(c, req.call);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    }
    case "calls.joinRequest":
      await requireAccount().c.sendJoinRequest(req.call);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "calls.admit":
      await requireAccount().c.admitToCall(req.call, req.member);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "calls.deny":
      await requireAccount().c.denyFromCall(req.call, req.member);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "calls.muteAll":
      await requireAccount().c.muteAllInCall(req.call);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "calls.remove":
      await requireAccount().c.removeFromCall(req.call, req.member);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "conversations.forwardInfo":
      return { id, op: req.op, ok: true, result: requireAccount().c.forwardInfo(req.message) };
    case "conversations.forward": {
      const { c, open } = requireAccount();
      let bytes: Uint8Array | undefined;
      let thumbnail: Uint8Array | undefined;
      if (c.forwardInfo(req.message).file) {
        // The core wants the file's bytes back and checks them against the manifest.
        const parts = attachmentState(c.attachmentState(req.message));
        await persist();
        bytes = await plainOf(c, open, parts.full);
        thumbnail = parts.thumbnail?.state === "ready" ? await plainOf(c, open, parts.thumbnail) : undefined;
      }
      const copies = await c.forwardMessage(req.message, req.targets, bytes, thumbnail);
      await persist();
      emitEvents();
      pumpTransfers();
      return { id, op: req.op, ok: true, result: copies };
    }
    case "pins.pin":
      await requireAccount().c.pinMessage(req.conversation, req.message);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "pins.unpin":
      await requireAccount().c.unpinMessage(req.conversation, req.message);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "pins.list":
      return { id, op: req.op, ok: true, result: requireAccount().c.pinnedMessages(req.conversation) };
    case "saved.set":
      requireAccount().c.setSaved(req.conversation, req.message, req.saved);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: null };
    case "saved.list":
      return { id, op: req.op, ok: true, result: requireAccount().c.savedMessages() };
    case "callLog.list":
      return { id, op: req.op, ok: true, result: requireAccount().c.callLog() };
    case "callLog.delete":
      requireAccount().c.deleteCallLogEntry(req.call);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    case "callLog.clear":
      requireAccount().c.clearCallLog();
      await persist();
      return { id, op: req.op, ok: true, result: null };
    // admin
    case "groups.memberSafety": {
      const c = requireAccount().c;
      return { id, op: req.op, ok: true, result: { digits: safetyNumber(c.groupMemberSafetyNumber(req.group, req.member)), words: c.groupMemberSafetyWords(req.group, req.member) } };
    }
    case "groups.setVerified":
      requireAccount().c.setGroupMemberVerified(req.group, req.member, req.verified);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    case "groups.shownBadges":
      return { id, op: req.op, ok: true, result: requireAccount().c.shownGroupBadges(req.group) };
    case "groups.setBadge": {
      const c = requireAccount().c;
      if (req.shown) await c.showGroupBadge(req.group, req.badge);
      else await c.hideGroupBadge(req.group, req.badge);
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: c.shownGroupBadges(req.group) };
    }
    case "conversations.deleteLocal": {
      const removed = requireAccount().c.deleteLocal(req.contact, req.messages);
      // The changed pages and the blobs to delete go to the vault with the next save.
      await persist();
      emitEvents();
      return { id, op: req.op, ok: true, result: removed };
    }
    case "conversations.messageInfo":
      return { id, op: req.op, ok: true, result: requireAccount().c.messageInfo(req.contact, req.message) };
    case "maintenance.now":
      runMaintenance();
      return { id, op: req.op, ok: true, result: null };
    case "devices.list":
      return { id, op: req.op, ok: true, result: requireAccount().c.householdDevices() };
    case "devices.imported":
      return { id, op: req.op, ok: true, result: requireAccount().c.importedHistory(req.contact) ?? null };
    case "devices.revoke": {
      const c = requireAccount().c;
      await c.householdRevoke(req.device);
      await persist();
      return { id, op: req.op, ok: true, result: c.householdDevices() };
    }
    case "devices.pairStart":
      return { id, op: req.op, ok: true, result: requireAccount().c.householdPairStart(req.name) };
    case "devices.pairCodes":
      return { id, op: req.op, ok: true, result: (await requireAccount().c.householdPairCodes()) ?? null };
    case "devices.pairChoose":
      await requireAccount().c.householdPairChoose(req.index);
      await persist();
      return { id, op: req.op, ok: true, result: null };
    case "devices.pairFinish": {
      const done = await requireAccount().c.householdLinkFinish(req.name);
      if (done) await persist();
      return { id, op: req.op, ok: true, result: done };
    }
    case "devices.pairScan":
      await requireAccount().c.householdPairScan(req.code, req.name);
      return { id, op: req.op, ok: true, result: null };
    case "devices.pairCode":
      return { id, op: req.op, ok: true, result: (await requireAccount().c.householdPairCode()) ?? null };
    case "devices.pairConfirm":
      requireAccount().c.householdPairConfirm();
      return { id, op: req.op, ok: true, result: null };
    case "devices.pairJoined": {
      const joined = await requireAccount().c.householdLinkJoined(req.name);
      if (joined) await persist();
      return { id, op: req.op, ok: true, result: joined };
    }
    case "calls.view":
      return { id, op: req.op, ok: true, result: requireAccount().c.callList().find((v) => v.call === req.call) ?? null };
    case "calls.screen":
      await requireAccount().c.requestCallScreen();
      return { id, op: req.op, ok: true, result: null };
    case "calls.setScreenTier":
      screenTier = req.tier;
      screenFps = req.fps;
      return { id, op: req.op, ok: true, result: null };
    case "calls.selfView":
      return { id, op: req.op, ok: true, result: requireAccount().c.callSelfView() };
    case "calls.setSelfView": {
      const c = requireAccount().c;
      c.setCallSelfView(req.view);
      await persist();
      return { id, op: req.op, ok: true, result: c.callSelfView() };
    }
    case "calls.statement":
    case "calls.slotOwner":
      // Answered by mediaRequest before the queue.
      throw new Error("invalid input");
  }
}

/** A refusal of the admin listener (or of its address), as a core code. */
class AdminRefusal extends Error {
  constructor(readonly code: string) {
    super("admin");
  }
}

function requireAdmin(): { url: string; key: string } {
  if (!adminServer) throw new AdminRefusal("unauthorized");
  return adminServer;
}

/** Answers of the admin listener, as the page's error codes. */
const ADMIN_STATUS: Readonly<Record<number, string>> = { 400: "invalid", 401: "unauthorized", 404: "notFound", 409: "conflict", 503: "locked" };

/** One request signed with the operator key; its JSON answer, or null. */
async function adminRequest(server: { url: string; key: string }, method: string, path: string): Promise<unknown> {
  const headers = adminSign(server.key, method, path, new Uint8Array());
  let response: Response;
  try {
    response = await fetch(`${server.url}${path}`, { method, headers, credentials: "omit", cache: "no-store" });
  } catch {
    throw new AdminRefusal("offline");
  }
  if (!response.ok) throw new AdminRefusal(ADMIN_STATUS[response.status] ?? "internal");
  return response.status === 204 ? null : ((await response.json()) as unknown);
}

/** Badges of the catalogue an operator may grant (not the built-in ones). */
function grantable(value: unknown): string[] {
  const list: unknown = typeof value === "object" && value !== null ? Reflect.get(value, "badges") : null;
  if (!Array.isArray(list)) throw new AdminRefusal("internal");
  return list.flatMap((b: unknown) => {
    if (typeof b !== "object" || b === null) return [];
    const id: unknown = Reflect.get(b, "badge");
    return typeof id === "string" && Reflect.get(b, "reserved") !== true ? [id] : [];
  });
}

function heldBadges(value: unknown): string[] {
  const list: unknown = typeof value === "object" && value !== null ? Reflect.get(value, "badges") : null;
  if (!Array.isArray(list) || !list.every((b): b is string => typeof b === "string")) throw new AdminRefusal("internal");
  return list;
}

/** Static texts of the vault's own failures, mapped like the core's. */
function failureOf(error: unknown): unknown {
  // Same refusal as the core's, so the page shows the same text.
  if (error instanceof ConfigRollback) return { error: { code: "config", reason: "rollback" } };
  if (error instanceof AdminRefusal) return { error: { code: error.code } };
  if (error instanceof SlotError) return new Error(error.reason === "weakPassphrase" ? "weak passphrase" : error.reason === "credentials" ? "authentication failed" : "invalid input");
  if (error instanceof StoreError) {
    if (error.reason === "oldStore") return new Error("old store");
    return new Error(error.reason === "notFound" ? "not found" : error.reason === "full" ? "too many accounts" : "invalid input");
  }
  // WebRTC and WebCrypto throw others; these two are IndexedDB's, a full disk first.
  if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "UnknownError")) return new Error("storage");
  return error;
}

// Encoded transforms of the page's call: they run here, next to the keys,
// and never wait behind the request queue.
self.onrtctransform = (event: RTCTransformEvent) => {
  const options = transformOptions(event.transformer.options);
  if (!options) {
    // Left unpiped: no frame of this sender or receiver goes anywhere.
    loopCounts.framesDropped += 1;
    return;
  }
  pipeFrames(
    event.transformer,
    frameTransformer(
      options,
      () => frames,
      (media) => (media === "audio" ? AUDIO_SLOT : media === "screen" ? screenSlot(screenTier, screenFps) : videoSlot(videoTier)),
      (slot) => slotOwners.get(slot),
      () => (loopCounts.framesDropped += 1)
    )
  );
};

/**
 * Requests of the media path: they touch only the frame keys, so they are
 * answered at once instead of waiting behind the Studio sync.
 */
function mediaRequest(req: WorkerRequest): boolean {
  if (req.op === "calls.statement") {
    try {
      frames?.onStatement(req.message);
    } catch {
      // Refused and counted by the core; the sender's stream stops.
    }
    post({ id: req.id, op: req.op, ok: true, result: null });
    return true;
  }
  if (req.op === "calls.slotOwner") {
    if (req.owner === null) slotOwners.delete(req.slot);
    else slotOwners.set(req.slot, req.owner);
    post({ id: req.id, op: req.op, ok: true, result: null });
    return true;
  }
  return false;
}

/** The plaintext of a `ready` part, read from the vault piece by piece (a forward hands it back to the core). */
async function plainOf(c: QxpClient, open: ReturnType<typeof requireAccount>["open"], part: AttachmentState["full"] | undefined): Promise<Uint8Array> {
  if (part?.state !== "ready") throw new WorkerFailure("invalid input");
  const plain: Uint8Array[] = [];
  for (let piece = 0; piece < part.pieces; piece++) {
    const blob = await open.mediaBlob(part.media, piece);
    if (!blob) throw new WorkerFailure("not found");
    plain.push(c.openMediaPiece(part.media, piece, blob));
  }
  return joined(plain);
}

self.onmessage = (event: MessageEvent<unknown>) => {
  const req = decodeRequest(event.data);
  if (!req || mediaRequest(req)) return;
  enqueue(async () => {
    try {
      return await handle(req);
    } finally {
      // The request may have brought work forward (a message to send).
      if (client) armMaintenance(client);
    }
  }).then(post, (error: unknown) => {
    // `QxpError` objects or static texts from the Rust core, mapped to a
    // closed set of codes.
    post({ id: req.id, op: req.op, ok: false, error: refusalOf(failureOf(error)) });
  });
};
