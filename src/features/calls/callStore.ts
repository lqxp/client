/**
 * Calls slice: the one call this tab shows (ringing, placed, running or
 * just ended) and the missed calls of the session. Ringing, answers and
 * hang-ups go through the worker; media goes through `MediaSession`, whose
 * frames the worker encrypts. A call of a 1:1 conversation has one other
 * member; a group call has any number, each with its own streams, flags
 * and verification.
 */
import { computed, reactive, readonly, shallowRef, triggerRef } from "vue";
import { APP_STORAGE_PREFIX } from "@/bootstrap/storage";
import { call, errorCode, onPush, transformWorker } from "@/qxp2/client";
import type { AccountId, CallEnd, CallId, CallSelfView, ConversationId, CoreEvent, ErrorCode, MediaFlags, MemberRef, RelayMessage, StreamKind } from "@/qxp2/protocol";
import { groups } from "@/qxp2/store/groups";
import { session } from "@/qxp2/store/session";
import { shownAccount } from "@/qxp2/store/shown";
import { unfinished } from "@/qxp2/store/unfinished";
import type { CallLayout } from "./callView";
import { MediaSession, slotsFor } from "./media";
import { DEFAULT_SCREEN, screenConstraints, screenSending, screenStopped, type ScreenOptions, type ScreenTier } from "./screen";
import { callSupport, type CallSupport } from "./support";
import { leavesMissedMark } from "./callView";
import { hostEventStep, joinStep, runHostAction, type HostPort, type HostState } from "./hostControls";
import type { HostAction } from "./types";

export type CallPhase = "idle" | "unsupported" | "notice" | "prejoin" | "incoming" | "outgoing" | "connecting" | "active" | "ended";

/** How the media path is doing: the relay link dropped and ICE is retrying, or the bandwidth estimate stayed under the lowest video tier. */
export type CallNetwork = "good" | "poor" | "reconnecting";

export interface MediaDevice {
  id: string;
  label: string;
}

export interface MissedCall {
  conversation: ConversationId;
  video: boolean;
  atMs: number;
}

/** Another member of the call, as its announcement and media state told. */
export interface Participant {
  peer: number;
  /** The name its announcement carried (self-chosen); `null`: none. */
  name: string | null;
  /** Its announcement verified: its frames decrypt under a key bound to its MLS leaf. */
  verified: boolean;
  leaf: number | null;
  /** Its announcement did not verify: nothing of it is played. */
  refused: boolean;
  media: MediaFlags | null;
}

/** A member's streams, by what they carry. */
export interface PeerStreams {
  audio: { id: number; stream: MediaStream }[];
  video: { id: number; stream: MediaStream } | null;
  screen: { id: number; stream: MediaStream } | null;
}

/**
 * Why our screen is not shared: the relay had no room for it, the browser
 * gave no screen, the system refused the capture (a permission of the
 * browser or of the OS), or the source went away (window closed, screen
 * unplugged) before we sent it.
 */
export type ScreenProblem = "refused" | "failed" | "denied" | "lost";

export interface CallUiState {
  phase: CallPhase;
  call: CallId | null;
  conversation: ConversationId | null;
  /** A call of a group conversation. */
  group: boolean;
  /** Admission state of a group call; null for a 1:1 or before the first read. */
  host: HostState | null;
  waitingRoom: boolean;
  video: boolean;
  microphone: boolean;
  camera: boolean;
  /** Every other member's announcement verified (and at least one is there): their frames decrypt under keys bound to their MLS leaves. */
  peerVerified: boolean;
  /** A member's announcement did not verify: nothing of it is played. */
  peerRefused: boolean;
  ended: CallEnd | null;
  support: CallSupport;
  /** A failure of ours (media devices, worker refusal). */
  problem: "devices" | ErrorCode | null;
  missed: MissedCall[];
  network: CallNetwork;
  /** When the call became active (for the timer). */
  activeSinceMs: number | null;
  /** The other member's flags in a 1:1 call, as its last MEDIA_STATE told. */
  peer: MediaFlags | null;
  participants: Participant[];
  /** We share our screen. */
  presenting: boolean;
  /** The browser shares this screen without its sound. */
  screenNoAudio: boolean;
  screenProblem: ScreenProblem | null;
  screen: ScreenOptions;
  /** A source is chosen in the browser's picker and shown only to us (`screenPreview`); nothing is sent before `confirmScreen`. */
  screenPicked: boolean;
  /** Tier the screen is sent at now: the preset's, or lower on a short link. */
  screenTier: ScreenTier | null;
  /** A member stopped sharing (its name, or `null` for the other member of a 1:1 call); cleared by `dismissScreenEnded`. */
  screenEnded: { name: string | null } | null;
  layout: CallLayout;
  /** The member the user put on the large tile. */
  pinned: number | null;
  /** How our own picture shows, as kept in the vault. */
  selfView: CallSelfView;
  microphones: MediaDevice[];
  cameras: MediaDevice[];
  microphoneId: string;
  cameraId: string;
}

const NOTICE_KEY = `${APP_STORAGE_PREFIX}callIpNotice`;
const MAX_MISSED = 50;
/** An ended call stays on screen this long unless closed. */
const ENDED_SHOWN_MS = 8_000;

const state = reactive<CallUiState>({
  phase: "idle",
  call: null,
  conversation: null,
  group: false,
  host: null,
  waitingRoom: false,
  video: false,
  microphone: true,
  camera: true,
  peerVerified: false,
  peerRefused: false,
  ended: null,
  support: "ok",
  problem: null,
  missed: [],
  network: "good",
  activeSinceMs: null,
  peer: null,
  participants: [],
  presenting: false,
  screenNoAudio: false,
  screenProblem: null,
  screen: { ...DEFAULT_SCREEN },
  screenPicked: false,
  screenTier: null,
  screenEnded: null,
  layout: "gallery",
  pinned: null,
  selfView: { hidden: false, corner: "bottomEnd" },
  microphones: [],
  cameras: [],
  microphoneId: "",
  cameraId: ""
});

/** Streams are not made reactive (Vue would proxy them). */
const peerStreams = shallowRef(new Map<number, PeerStreams>());
const localStream = shallowRef<MediaStream | null>(null);
const screenStream = shallowRef<MediaStream | null>(null);
/** The source picked and not yet sent: shown in our own preview only. */
const screenPreview = shallowRef<MediaStream | null>(null);
/** Stream id to its owner and kind, to remove it again. */
const streamOwners = new Map<number, { owner: number; kind: StreamKind }>();
/** Resolves with the relay's answer to our screen request. */
let screenAnswer: ((admitted: boolean) => void) | null = null;
/** Longest wait for that answer. */
const SCREEN_ANSWER_MS = 10_000;

let media: MediaSession | null = null;
/** The relay answered before our session existed (it cannot, but the order is not ours to assume). */
let pendingRelay: RelayMessage[] = [];
let endedTimer: ReturnType<typeof setTimeout> | null = null;
let pendingStart: { contact: ConversationId; video: boolean } | null = null;

function groupOf(conversation: ConversationId): { members: number } | undefined {
  return session.state.snapshot.groups.find((g) => g.conversation === conversation);
}
/** A call rings, is placed or runs: closing the vault now ends it. */
const running = computed(() => state.phase === "incoming" || state.phase === "outgoing" || state.phase === "connecting" || state.phase === "active");
/** The account the call on screen belongs to: the one shown when it rang or was asked for. */
let owner: AccountId | null = null;
/** Hang up was pressed before the worker named the call we are placing. */
let cancelPlacing = false;

function noticeHidden(): boolean {
  try {
    return localStorage.getItem(NOTICE_KEY) === "hidden";
  } catch {
    // Storage unavailable: the notice shows every time.
    return false;
  }
}

function hideNotice(): void {
  try {
    localStorage.setItem(NOTICE_KEY, "hidden");
  } catch {
    // Kept for this session only: the notice shows again after a reload.
  }
}

function resetMediaSession(): void {
  media?.close();
  media = null;
  pendingRelay = [];
  peerStreams.value = new Map();
  streamOwners.clear();
  screenAnswer?.(false);
  screenAnswer = null;
}

function stopMedia(): void {
  resetMediaSession();
  localStream.value?.getTracks().forEach((t) => t.stop());
  localStream.value = null;
  screenStream.value = null;
  dropPreview();
}

function reset(): void {
  openGeneration++;
  owner = shownAccount();
  if (endedTimer !== null) clearTimeout(endedTimer);
  endedTimer = null;
  stopMedia();
  Object.assign(state, {
    phase: "idle",
    call: null,
    conversation: null,
    group: false,
    host: null,
    waitingRoom: false,
    video: false,
    microphone: true,
    camera: true,
    peerVerified: false,
    peerRefused: false,
    ended: null,
    problem: null,
    network: "good",
    activeSinceMs: null,
    peer: null,
    participants: [],
    presenting: false,
    screenNoAudio: false,
    screenProblem: null,
    screenPicked: false,
    screenTier: null,
    screenEnded: null,
    layout: "gallery",
    pinned: null
  });
}

/** Read through a call: the state changes while a request is awaited. */
function isEnded(): boolean {
  return state.phase === "ended";
}

function addMissed(conversation: ConversationId, video: boolean): void {
  state.missed.unshift({ conversation, video, atMs: Date.now() });
  state.missed.splice(MAX_MISSED);
}

function showEnded(end: CallEnd | null, problem: CallUiState["problem"] = null): void {
  stopMedia();
  state.phase = "ended";
  state.ended = end;
  state.problem = problem;
  if (endedTimer !== null) clearTimeout(endedTimer);
  endedTimer = setTimeout(reset, ENDED_SHOWN_MS);
}

/** Bumped by reset: a stream that opens after the call was closed is stopped at once. */
let openGeneration = 0;

async function getMedia(video: boolean): Promise<MediaStream> {
  const audio: MediaTrackConstraints | boolean = state.microphoneId ? { deviceId: { exact: state.microphoneId } } : true;
  const camera: MediaTrackConstraints | boolean = video && state.cameraId ? { deviceId: { exact: state.cameraId } } : video;
  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video: camera });
  } catch (error) {
    if (!state.microphoneId && !state.cameraId) throw error;
    // The chosen device may be gone: the default ones do.
    state.microphoneId = "";
    state.cameraId = "";
    return navigator.mediaDevices.getUserMedia({ audio: true, video });
  }
}

async function openDevices(video: boolean): Promise<MediaStream | null> {
  const generation = openGeneration;
  try {
    const stream = await getMedia(video);
    if (generation !== openGeneration) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    localStream.value?.getTracks().forEach((t) => t.stop());
    for (const t of stream.getAudioTracks()) t.enabled = state.microphone;
    for (const t of stream.getVideoTracks()) t.enabled = state.camera;
    localStream.value = stream;
    await listDevices(stream);
    return stream;
  } catch {
    return null;
  }
}

/** Device labels are only readable once a stream is open; the ids in use are the ones the stream got. */
async function listDevices(stream: MediaStream): Promise<void> {
  const all = await navigator.mediaDevices.enumerateDevices();
  const pick = (kind: MediaDeviceKind) => all.filter((d) => d.kind === kind && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || String(i + 1) }));
  state.microphones = pick("audioinput");
  state.cameras = pick("videoinput");
  state.microphoneId = stream.getAudioTracks()[0]?.getSettings().deviceId ?? state.microphoneId;
  state.cameraId = stream.getVideoTracks()[0]?.getSettings().deviceId ?? state.cameraId;
}

function participant(peer: number): Participant {
  const found = state.participants.find((x) => x.peer === peer);
  if (found) return found;
  state.participants.push({ peer, name: null, verified: false, leaf: null, refused: false, media: null });
  // Read back through the reactive array, so later writes are tracked.
  return state.participants.find((x) => x.peer === peer) ?? participant(peer);
}

function setPeerStreams(change: (all: Map<number, PeerStreams>) => void): void {
  change(peerStreams.value);
  triggerRef(peerStreams);
}

function onRemote(owner: number, kind: StreamKind, stream: MediaStream, id: number): void {
  if (state.participants.find((p) => p.peer === owner)?.refused) return;
  streamOwners.set(id, { owner, kind });
  setPeerStreams((all) => {
    const s = all.get(owner) ?? { audio: [], video: null, screen: null };
    if (kind === "audio") s.audio = [...s.audio, { id, stream }];
    else s[kind] = { id, stream };
    all.set(owner, s);
  });
}

function onRemoved(id: number): void {
  const found = streamOwners.get(id);
  streamOwners.delete(id);
  if (!found) return;
  if (found.kind === "screen") noteScreenEnded(found.owner);
  setPeerStreams((all) => {
    const s = all.get(found.owner);
    if (!s) return;
    if (found.kind === "audio") s.audio = s.audio.filter((a) => a.id !== id);
    else if (s[found.kind]?.id === id) s[found.kind] = null;
  });
}

function noteScreenEnded(owner: number): void {
  state.screenEnded = { name: state.group ? (state.participants.find((p) => p.peer === owner)?.name ?? null) : null };
}

/** Sets a member's media flags; a share that stops is told to us like a screen stream that left. */
function setMedia(p: Participant, media: NonNullable<Participant["media"]>): void {
  if (screenStopped(p.media, media)) noteScreenEnded(p.peer);
  p.media = media;
}

function updateVerified(): void {
  state.peerVerified = state.participants.length > 0 && state.participants.every((p) => p.verified);
  state.peerRefused = state.participants.some((p) => p.refused);
}

/** Names and flags from the core's view of the call. */
async function refreshView(): Promise<void> {
  const id = state.call;
  if (!id) return;
  const view = await call("calls.view", { account: owner, call: id }).catch(() => null);
  if (!view || view.call !== state.call) return;
  for (const v of view.peers) {
    const p = participant(v.peer);
    p.name = v.name ?? null;
    p.leaf = v.leaf ?? null;
    if (v.media) setMedia(p, v.media);
    if (v.verified) p.verified = true;
  }
  updateVerified();
}

async function refreshHost(): Promise<void> {
  const id = state.call;
  if (!id || !state.group) return;
  const host = await call("calls.hostView", { account: owner, call: id }).catch(() => null);
  if (state.call !== id) return;
  state.host = host;
  const conversation = state.conversation;
  if (host && conversation && !groups.state.detail[conversation]) {
    await groups.load(conversation, owner).catch((error: unknown) => console.warn("call members not read", errorCode(error)));
  }
}

function memberOf(tile: string): MemberRef | null {
  const peer = Number(tile);
  const leaf = state.participants.find((p) => p.peer === peer)?.leaf;
  if (leaf === null || leaf === undefined || !state.conversation) return null;
  return groups.state.detail[state.conversation]?.members.find((m) => m.leaves.includes(leaf))?.member ?? null;
}

function hostPort(): HostPort | null {
  const callId = state.call;
  if (!callId) return null;
  return {
    admit: async (member) => { await call("calls.admit", { account: owner, call: callId, member }); },
    deny: async (member) => { await call("calls.deny", { account: owner, call: callId, member }); },
    muteAll: async () => { await call("calls.muteAll", { account: owner, call: callId }); },
    remove: async (member) => { await call("calls.remove", { account: owner, call: callId, member }); }
  };
}

async function onRelay(message: RelayMessage): Promise<void> {
  if (message.kind === "turn") {
    const worker = transformWorker();
    const local = localStream.value;
    if (!worker || !local || media || !state.conversation) return;
    const others = (groupOf(state.conversation)?.members ?? 2) - 1;
    media = new MediaSession(worker, message, local, slotsFor(others), { microphone: state.microphone, camera: state.camera }, {
      remote: onRemote,
      removed: onRemoved,
      connection(connection) {
        if (connection === "failed") void hangUp();
        else if (connection === "disconnected") state.network = "reconnecting";
        else if (connection === "connected" && state.network === "reconnecting") state.network = "good";
      },
      screenTier(tier, fps) {
        state.screenTier = tier;
        call("calls.setScreenTier", { account: owner, tier, fps }).catch((error: unknown) => console.warn("screen tier not set", errorCode(error)));
      },
      tier(tier) {
        call("calls.setTier", { account: owner, tier }).catch((error: unknown) => console.warn("video tier not set", errorCode(error)));
      },
      poor(poor) {
        if (state.network !== "reconnecting") state.network = poor ? "poor" : "good";
      },
      slotOwner(slot, owner) {
        call("calls.slotOwner", { slot, owner }).catch((error: unknown) => console.warn("slot owner not set", errorCode(error)));
      },
      statement(message) {
        call("calls.statement", { message }).catch((error: unknown) => console.warn("statement not passed on", errorCode(error)));
      }
    });
    const offer = await media.offer();
    await call("calls.offer", { account: owner, sdp: offer });
    return;
  }
  if (message.kind === "screen") {
    screenAnswer?.(message.admitted);
    screenAnswer = null;
    return;
  }
  if (!media) {
    pendingRelay.push(message);
    return;
  }
  if (message.kind === "answer") await media.answer(message.sdp);
  else if (message.kind === "streams") media.streams(message.changes);
  const queued = pendingRelay;
  pendingRelay = [];
  for (const m of queued) await onRelay(m);
}

async function connectAfterAdmission(id: CallId): Promise<void> {
  await refreshHost();
  if (id !== state.call || state.phase !== "connecting" || state.host?.canJoin === false) return;
  try {
    await call("calls.connect", { account: owner, call: id });
    await openMedia();
    await sendFlags();
  } catch (error) {
    if (!isEnded()) showEnded(null, errorCode(error));
  }
}

async function moveMedia(id: CallId): Promise<void> {
  if (id !== state.call || state.phase === "ended") return;
  resetMediaSession();
  state.participants = [];
  state.presenting = false;
  screenStream.value?.getTracks().forEach((track) => track.stop());
  screenStream.value = null;
  updateVerified();
  await refreshHost();
  try {
    await openMedia();
    await sendFlags();
  } catch (error) {
    if (!isEnded()) showEnded(null, errorCode(error));
  }
}

function onEvents(events: CoreEvent[]): void {
  for (const event of events) {
    switch (event.type) {
      case "callIncoming":
        // One call at a time: another one keeps ringing unseen and ends as missed.
        if (state.phase !== "idle" && state.phase !== "ended") break;
        reset();
        Object.assign(state, {
          phase: "incoming",
          call: event.call,
          conversation: event.conversation,
          group: groupOf(event.conversation) !== undefined,
          video: event.media.video,
          camera: event.media.video
        });
        break;
      case "callMissed":
        addMissed(event.conversation, event.media.video);
        break;
      case "callState": {
        if (event.call !== state.call) break;
        const s = event.state;
        if (s.state === "ended") {
          if (leavesMissedMark(state.phase, s.end) && state.conversation) addMissed(state.conversation, state.video);
          showEnded(s.end);
        } else if (s.state === "calling") state.phase = "outgoing";
        else if (s.state === "connecting") state.phase = "connecting";
        else if (s.state === "active") {
          state.phase = "active";
          state.activeSinceMs ??= Date.now();
          void sendFlags();
        }
        break;
      }
      case "callPeer": {
        if (event.call !== state.call) break;
        if (event.change === "left") {
          state.participants = state.participants.filter((p) => p.peer !== event.peer);
          if (state.pinned === event.peer) state.pinned = null;
          setPeerStreams((all) => all.delete(event.peer));
          updateVerified();
          break;
        }
        const p = participant(event.peer);
        // A member who joins after us has not seen our flags.
        if (event.change === "joined") void sendFlags();
        if (event.change === "verified") p.verified = true;
        if (event.change === "refused") {
          p.refused = true;
          p.verified = false;
          setPeerStreams((all) => all.delete(event.peer));
        }
        updateVerified();
        void refreshView();
        break;
      }
      case "callMediaState":
        if (event.call !== state.call) break;
        setMedia(participant(event.peer), event.media);
        if (!state.group) state.peer = event.media;
        break;
      case "callRelay":
        if (event.call !== state.call) break;
        onRelay(event.message).catch((error: unknown) => {
          console.warn("call media failed", error instanceof Error ? error.name : errorCode(error));
          void hangUp();
        });
        break;
      case "callHost": {
        if (event.call !== state.call) break;
        switch (hostEventStep(event.event.kind)) {
          case "refresh":
            void refreshHost();
            break;
          case "connect":
            void connectAfterAdmission(event.call);
            break;
          case "hangUp":
            void hangUp();
            break;
          case "mute":
            if (state.microphone) void calls.toggleMicrophone();
            break;
          case "renegotiate":
            void moveMedia(event.call);
            break;
          case "none":
            break;
        }
        break;
      }
      default:
        break;
    }
  }
}

session.onEvents(onEvents);
session.onClosing(onClosing);
onPush((push) => {
  if (push.push === "statements") media?.sendStatements(push.messages);
});

/** Starts our media session once we are on the Studio. */
async function openMedia(): Promise<void> {
  await call("calls.openMedia", { account: owner });
}

/** The pre-join screen: camera preview, microphone and camera choices. */
async function prepare(contact: ConversationId, video: boolean): Promise<void> {
  Object.assign(state, { phase: "prejoin", conversation: contact, group: groupOf(contact) !== undefined, video, camera: video });
  void loadSelfView();
  if (!(await openDevices(video)) && state.phase === "prejoin") state.problem = "devices";
}

/** A voice call to one person starts at once; a video call, or a group, looks at itself first. */
function begin(contact: ConversationId, video: boolean): void {
  if (video || groupOf(contact) !== undefined) return void prepare(contact, video);
  Object.assign(state, { group: false, camera: false });
  void loadSelfView();
  void unfinished(place(contact, false));
}

/** Places the call with the stream the pre-join screen opened, if any. */
async function place(contact: ConversationId, video: boolean): Promise<void> {
  const account = owner;
  const generation = openGeneration;
  cancelPlacing = false;
  Object.assign(state, { phase: "outgoing", conversation: contact, video, problem: null });
  const local = localStream.value ?? (await openDevices(video));
  if (generation !== openGeneration) return;
  if (!local) {
    showEnded(null, "devices");
    return;
  }
  try {
    const input = { account, contact, media: { audio: true, video } };
    const id = state.waitingRoom ? await call("calls.startWaiting", input) : await call("calls.start", input);
    if (cancelPlacing || generation !== openGeneration) {
      cancelPlacing = false;
      await call("calls.hangUp", { account, call: id });
      return;
    }
    state.call = id;
    await refreshHost();
    await openMedia();
    await sendFlags();
  } catch (error) {
    // A refusal by the Studio ends the call with its own state event.
    if (!isEnded() && generation === openGeneration) showEnded(null, errorCode(error));
  }
}

async function hangUp(): Promise<void> {
  const id = state.call;
  if (!id) {
    // Still being placed: the call is hung up as soon as the worker names it.
    if (state.phase === "outgoing") cancelPlacing = true;
    showEnded({ reason: "cancelled" });
    return;
  }
  try {
    await call("calls.hangUp", { account: owner, call: id });
  } catch (error) {
    if (!isEnded()) showEnded({ reason: "hungUp" }, errorCode(error));
  }
}

/**
 * The vault is about to close: the call we are in is hung up first, and its
 * microphone, camera and screen stop at once. One that rings is left to our
 * other devices; one still being placed is hung up once the worker names it.
 * `gone`: the vault is closed, and the worker hung up what was left.
 */
function onClosing(gone: boolean): void {
  const id = state.call;
  if (!gone && id && running.value && state.phase !== "incoming") {
    call("calls.hangUp", { account: owner, call: id }).catch((error: unknown) => console.warn("hang up not sent", errorCode(error)));
  }
  reset();
}

/** The self-view choice of this device, from the vault; the default when it cannot be read. */
async function loadSelfView(): Promise<void> {
  try {
    state.selfView = await call("calls.selfView", { account: owner });
  } catch (error) {
    console.warn("self view not read", errorCode(error));
  }
}

function dropPreview(): void {
  screenPreview.value?.getTracks().forEach((t) => t.stop());
  screenPreview.value = null;
  state.screenPicked = false;
}

/** Why `getDisplayMedia` failed, or `null` when the user closed the picker (nothing to tell). */
function pickProblem(error: unknown): ScreenProblem | null {
  if (!(error instanceof DOMException)) return "failed";
  // Chromium: "Permission denied by system" when the OS refuses (macOS screen recording, a Wayland portal closed by policy).
  if (error.name === "NotAllowedError") return /system/i.test(error.message) ? "denied" : null;
  return "failed";
}

function screenAdmitted(): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), SCREEN_ANSWER_MS);
    screenAnswer = (admitted) => {
      clearTimeout(timer);
      resolve(admitted);
    };
  });
}

export const calls = {
  state: readonly(state),
  running,
  peerStreams,
  localStream,
  screenStream,
  screenPreview,
  /** Asks to call a contact: refused here when the browser cannot encrypt media, after the IP notice otherwise. */
  request(contact: ConversationId, video: boolean): void {
    if (state.phase !== "idle" && state.phase !== "ended") return;
    reset();
    state.support = callSupport();
    if (state.support !== "ok") {
      Object.assign(state, { phase: "unsupported", conversation: contact, group: groupOf(contact) !== undefined, video });
      return;
    }
    if (noticeHidden()) {
      begin(contact, video);
      return;
    }
    pendingStart = { contact, video };
    Object.assign(state, { phase: "notice", conversation: contact, group: groupOf(contact) !== undefined, video });
  },
  confirmNotice(dontShowAgain: boolean): void {
    const start = pendingStart;
    pendingStart = null;
    if (dontShowAgain) hideNotice();
    if (start) begin(start.contact, start.video);
  },
  /** Leaves the pre-join screen and places the call. */
  join(): void {
    if (state.phase === "prejoin" && state.conversation) void unfinished(place(state.conversation, state.video));
  },
  /** Opens another microphone or camera on the pre-join screen. */
  async chooseDevice(kind: "microphone" | "camera", id: string): Promise<void> {
    if (state.phase !== "prejoin") return;
    if (kind === "microphone") state.microphoneId = id;
    else state.cameraId = id;
    state.problem = (await openDevices(state.video)) ? null : "devices";
  },
  noticeHidden,
  /** Answers; `withVideo: false` answers a video call with the camera closed. */
  async accept(withVideo = true): Promise<void> {
    const id = state.call;
    if (!id || state.phase !== "incoming") return;
    const account = owner;
    const generation = openGeneration;
    if (!withVideo) state.camera = false;
    state.support = callSupport();
    if (state.support !== "ok") {
      await call("calls.decline", { account, call: id }).catch((error: unknown) => console.warn("decline not sent", errorCode(error)));
      Object.assign(state, { phase: "unsupported" });
      return;
    }
    state.phase = "connecting";
    void loadSelfView();
    const local = await openDevices(state.video && withVideo);
    // Closed with its vault meanwhile, which hung it up.
    if (generation !== openGeneration) return;
    if (!local) {
      await call("calls.decline", { account, call: id }).catch((error: unknown) => console.warn("decline not sent", errorCode(error)));
      showEnded(null, "devices");
      return;
    }
    try {
      await call("calls.accept", { account, call: id });
      if (generation !== openGeneration) return;
      await refreshHost();
      // The worker asks a host first when the room needs it (`calls.accept`
      // sends the join request); the `admitted` event then opens the media.
      if (joinStep(state.host) === "connect") {
        await openMedia();
        await sendFlags();
      }
    } catch (error) {
      if (!isEnded() && generation === openGeneration) showEnded(null, errorCode(error));
    }
  },
  async decline(): Promise<void> {
    const id = state.call;
    if (!id) return;
    try {
      await call("calls.decline", { account: owner, call: id });
    } catch (error) {
      showEnded({ reason: "declined" }, errorCode(error));
    }
  },
  hangUp,
  async toggleMicrophone(): Promise<void> {
    state.microphone = !state.microphone;
    for (const t of localStream.value?.getAudioTracks() ?? []) t.enabled = state.microphone;
    // Muted, the line sends no audio.
    await media?.setMicrophone(state.microphone);
    await sendFlags();
  },
  async toggleCamera(): Promise<void> {
    state.camera = !state.camera;
    for (const t of localStream.value?.getVideoTracks() ?? []) t.enabled = state.camera;
    await media?.setCamera(state.camera);
    await sendFlags();
  },
  setWaitingRoom(enabled: boolean): void {
    if (state.phase === "prejoin") state.waitingRoom = enabled;
  },
  async hostAction(action: HostAction): Promise<void> {
    await runHostAction(hostPort(), state.host, action, memberOf);
    await refreshHost();
  },
  /** Changes the screen options; while sharing they apply at once (no new picker). */
  async setScreenOptions(options: ScreenOptions): Promise<void> {
    state.screen = { ...options };
    if (state.presenting) await media?.setScreen(screenSending(options));
  },
  /**
   * Opens the browser's own picker, set up from `state.screen`. The source
   * chosen is kept in `screenPreview`, shown to us only: nothing is sent
   * before `confirmScreen`. Call from a click (the browser asks for one).
   */
  async pickScreen(): Promise<void> {
    if (!media) return;
    state.screenProblem = null;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia(screenConstraints(state.screen) as DisplayMediaStreamOptions);
    } catch (error) {
      state.screenProblem = pickProblem(error);
      return;
    }
    dropPreview();
    const video = stream.getVideoTracks()[0];
    if (!video) {
      stream.getTracks().forEach((t) => t.stop());
      state.screenProblem = "failed";
      return;
    }
    // The source went away while we were looking at the preview.
    video.addEventListener("ended", () => {
      if (screenPreview.value !== stream) return;
      dropPreview();
      state.screenProblem = "lost";
    });
    screenPreview.value = stream;
    state.screenPicked = true;
  },
  /** Drops the picked source without sending anything. */
  cancelScreen(): void {
    dropPreview();
  },
  /**
   * Sends the picked source. While already sharing, it replaces the source
   * shared without a gap (no new relay request).
   */
  async confirmScreen(): Promise<void> {
    const stream = screenPreview.value;
    const session = media;
    if (!stream || !session) return;
    screenPreview.value = null;
    state.screenPicked = false;
    const sending = screenSending(state.screen);
    const fail = (problem: ScreenProblem): void => {
      stream.getTracks().forEach((t) => t.stop());
      state.screenProblem = problem;
    };
    try {
      if (!state.presenting) {
        const answer = screenAdmitted();
        await call("calls.screen", { account: owner });
        if (!(await answer) || media !== session) return fail("refused");
      }
      // The browser's own "Stop sharing" bar, or the source closed, ends the track.
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (screenStream.value === stream) void calls.stopScreen();
      });
      await session.startScreen(stream, sending);
    } catch (error) {
      console.warn("screen not shared", error instanceof Error ? error.name : errorCode(error));
      return fail("failed");
    }
    state.screenNoAudio = state.screen.audio && stream.getAudioTracks().length === 0;
    screenStream.value = stream;
    if (state.presenting) return;
    state.presenting = true;
    await sendFlags();
  },
  async stopScreen(): Promise<void> {
    if (!state.presenting) return;
    state.presenting = false;
    state.screenTier = null;
    screenStream.value = null;
    await media?.stopScreen();
    await sendFlags();
  },
  dismissScreenEnded(): void {
    state.screenEnded = null;
  },
  dismissScreenProblem(): void {
    state.screenProblem = null;
  },
  setLayout(layout: CallLayout): void {
    state.layout = layout;
    if (layout === "gallery") state.pinned = null;
  },
  /** Puts a member on the large tile, or frees it (`null`). */
  pin(peer: number | null): void {
    state.pinned = peer;
    if (peer !== null) state.layout = "speaker";
  },
  /** Keeps how our own picture shows; in the vault, so it is the same after a reload. */
  async setSelfView(view: CallSelfView): Promise<void> {
    state.selfView = { ...view };
    try {
      state.selfView = await call("calls.setSelfView", { account: owner, view });
    } catch (error) {
      // Kept for this call only.
      console.warn("self view not kept", errorCode(error));
    }
  },
  dismiss: reset,
  missedFor(conversation: ConversationId): readonly MissedCall[] {
    return state.missed.filter((m) => m.conversation === conversation);
  }
};

async function sendFlags(): Promise<void> {
  if (!state.call || (state.phase !== "active" && state.phase !== "connecting")) return;
  try {
    await call("calls.setMedia", {
      account: owner,
      media: { microphone: state.microphone, camera: state.camera, screen: state.presenting, deafened: false }
    });
  } catch (error) {
    // The flags only inform the others; the local tracks already changed.
    console.warn("media state not sent", errorCode(error));
  }
}
