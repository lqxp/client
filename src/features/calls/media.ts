/**
 * The browser side of a call's media: one RTCPeerConnection to the relay
 * (Pons), reached only through our TURN server (`iceTransportPolicy:
 * "relay"`: neither the relay nor the other members learn a local
 * address), with our tracks sent through the worker's encoded transform
 * and receive-only slots the relay fills with the other members' streams.
 *
 * The relay takes exactly one offer per session, so every line we may ever
 * send is in it: the microphone, the camera (even without a camera: the
 * relay takes our second video line as the screen), then the screen, each
 * encrypted under its own statement list. A muted microphone or a closed
 * camera sends nothing (its sender has no track); the screen's
 * sound, when the browser shares it, is mixed into the microphone line.
 * The offer leaves once ICE gathering is complete, with the SDP policy of
 * `sdpPolicy.ts` applied. A data channel to the relay carries the frame
 * statements: ours out, the other members' in.
 */
import type { RelayMessage, StreamChange, StreamKind } from "@/qxp2/protocol";
import { applyPolicy } from "./sdpPolicy";
import { FIRST_TIER, lowStreak, POOR_READINGS, tierFor, type VideoTier } from "./tiers";
import { cameraBeside, DEFAULT_SCREEN, screenSending, screenTrackConstraints, shareTiers, steadyTier, type ScreenSending, type ScreenTier } from "./screen";
import type { SendMedia } from "./transform";

export type TurnGrant = Extract<RelayMessage, { kind: "turn" }>;

export interface MediaEvents {
  /** Stream `id` of member `owner` arrived on one of our slots. */
  remote(owner: number, kind: StreamKind, stream: MediaStream, id: number): void;
  /** A member's stream stopped. */
  removed(id: number): void;
  connection(state: RTCPeerConnectionState): void;
  /** The video tier changed with the bandwidth estimate. */
  tier(tier: VideoTier): void;
  /** Our shared screen's padding tier or frame rate changed (the user's choice, or the bandwidth estimate). */
  screenTier(tier: ScreenTier, fps: number): void;
  /** Several readings in a row under the lowest tier (`true`), or a better one again. */
  poor(poor: boolean): void;
  /** Receive slot `slot` now carries member `owner`'s stream (`null`: nobody's). */
  slotOwner(slot: number, owner: number | null): void;
  /** A message of the relay's data channel (a member's frame statement). */
  statement(message: Uint8Array): void;
}

/** Receive slots of the offer, by kind. */
export interface Slots {
  audio: number;
  video: number;
}

/** Longest wait for ICE gathering before the offer leaves with what it has. */
const GATHER_TIMEOUT_MS = 10_000;
/** How often the bandwidth estimate is read for the video tier. */
const TIER_CHECK_MS = 5_000;

/**
 * Slots of a call with `others` other members: one audio slot each, two
 * video slots each (camera and screen). Capped so that the offer stays
 * within the relay's 12 000-byte SDP limit; past it the relay counts the
 * streams it cannot place.
 */
export function slotsFor(others: number): Slots {
  // fixed slots per member, as the relay maps them (offer measured at 10.6 kB with 5 + 6 slots in Chromium 141); last-N slot reuse for calls past 5 speakers.
  const n = Math.max(1, others);
  return { audio: Math.min(n, 5), video: Math.min(2 * n, 6) };
}

/**
 * The codecs our lines offer, in order. The relay forwards Opus, VP9 and
 * AV1 only: whole-frame encryption needs codecs that do not read clear
 * header bytes (VP8, H.264 do). VP9 profile 0 alone, and its RTX: without
 * retransmission one lost packet costs a keyframe, itself many packets, and
 * at 1 % loss a shared screen froze for seconds (measured). Every codec
 * listed repeats on every slot of the one offer, which must stay within
 * the relay's 12 000 bytes: RTX adds two short lines per video slot.
 */
export function callCodecs<C extends { mimeType: string; sdpFmtpLine?: string }>(kind: "audio" | "video", codecs: readonly C[]): C[] {
  if (kind === "audio") return codecs.filter((c) => c.mimeType.toLowerCase() === "audio/opus");
  const vp9 = codecs.filter((c) => c.mimeType.toLowerCase() === "video/vp9" && !/profile-id=[1-9]/.test(c.sdpFmtpLine ?? ""));
  const rtx = codecs.filter((c) => c.mimeType.toLowerCase() === "video/rtx");
  return vp9.length ? [...vp9, ...rtx] : [];
}

function preferCodecs(transceiver: RTCRtpTransceiver, kind: "audio" | "video"): void {
  const caps = RTCRtpReceiver.getCapabilities(kind);
  if (!caps || typeof transceiver.setCodecPreferences !== "function") return;
  const codecs = callCodecs(kind, caps.codecs);
  if (codecs.length) transceiver.setCodecPreferences(codecs);
}

function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, GATHER_TIMEOUT_MS);
    function done(): void {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", check);
      resolve();
    }
    function check(): void {
      if (pc.iceGatheringState === "complete") done();
    }
    pc.addEventListener("icegatheringstatechange", check);
  });
}

export class MediaSession {
  private readonly pc: RTCPeerConnection;
  /** Receive slots by mid, with their index in the offer (the transform's name for them). */
  private readonly slots = new Map<string, { transceiver: RTCRtpTransceiver; index: number }>();
  private readonly slotIndex = new Map<RTCRtpTransceiver, number>();
  /** Slot index of each stream received. */
  private readonly received = new Map<number, number>();
  private readonly channel: RTCDataChannel;
  private readonly audio: RTCRtpSender;
  private readonly camera: RTCRtpSender;
  private readonly screen: RTCRtpSender;
  private tierTimer: ReturnType<typeof setInterval> | null = null;
  private currentTier: VideoTier = FIRST_TIER;
  private low = 0;
  private microphoneOn: boolean;
  private cameraOn: boolean;
  /** Mixes the microphone and the shared screen's sound into one track. */
  private mixer: { context: AudioContext; track: MediaStreamTrack } | null = null;
  private screenStream: MediaStream | null = null;
  /** How the screen is sent as chosen; `screenTier` is that tier or lower, from the estimate. */
  private screenChoice = screenSending(DEFAULT_SCREEN);
  private screenTier: ScreenTier = this.screenChoice.kbps;
  private lastEstimate = 0;
  /** Readings in a row that allowed a higher screen tier. */
  private screenUp = 0;

  constructor(
    worker: Worker,
    turn: TurnGrant,
    private readonly local: MediaStream,
    slots: Slots,
    on: { microphone: boolean; camera: boolean },
    private readonly events: MediaEvents
  ) {
    this.microphoneOn = on.microphone;
    this.cameraOn = on.camera;
    this.pc = new RTCPeerConnection({
      iceServers: [{ urls: turn.urls, username: turn.username, credential: turn.password }],
      iceTransportPolicy: "relay",
      bundlePolicy: "max-bundle",
      rtcpMuxPolicy: "require"
    });
    this.pc.addEventListener("connectionstatechange", () => events.connection(this.pc.connectionState));
    const send = (media: SendMedia, track: MediaStreamTrack | null, kbps?: number): RTCRtpSender => {
      const kind = media === "audio" ? "audio" : "video";
      const t = this.pc.addTransceiver(track ?? kind, { direction: "sendonly", streams: [local], ...(kbps ? { sendEncodings: [{ maxBitrate: kbps * 1000 }] } : {}) });
      t.sender.transform = new RTCRtpScriptTransform(worker, { side: "send", media });
      preferCodecs(t, kind);
      return t.sender;
    };
    this.audio = send("audio", on.microphone ? (local.getAudioTracks()[0] ?? null) : null);
    this.camera = send("video", on.camera ? (local.getVideoTracks()[0] ?? null) : null, FIRST_TIER);
    this.screen = send("screen", null, screenSending(DEFAULT_SCREEN).kbps);
    for (const [kind, count] of [["audio", slots.audio], ["video", slots.video]] as const) {
      for (let i = 0; i < count; i++) {
        const t = this.pc.addTransceiver(kind, { direction: "recvonly" });
        const index = this.slotIndex.size;
        this.slotIndex.set(t, index);
        t.receiver.transform = new RTCRtpScriptTransform(worker, { side: "recv", slot: index });
        preferCodecs(t, kind);
      }
    }
    this.channel = this.pc.createDataChannel("statements");
    this.channel.binaryType = "arraybuffer";
    this.channel.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (event.data instanceof ArrayBuffer) events.statement(new Uint8Array(event.data));
    });
  }

  /** Sends our frame statements; before the channel opens they are lost, as the other members expect of any lost statement. */
  sendStatements(messages: readonly Uint8Array[]): void {
    if (this.channel.readyState !== "open") return;
    for (const m of messages) this.channel.send(new Uint8Array(m));
  }

  /** Our offer for the relay, once ICE gathering is over. */
  async offer(): Promise<string> {
    const offer = await this.pc.createOffer();
    const offered = offer.sdp;
    if (!offered) throw new Error("no offer SDP");
    const sdp = applyPolicy(offered, "offer");
    await this.pc.setLocalDescription({ type: "offer", sdp });
    await gathered(this.pc);
    const local = this.pc.localDescription?.sdp;
    if (!local) throw new Error("no local description");
    for (const t of this.pc.getTransceivers()) {
      const index = this.slotIndex.get(t);
      if (index !== undefined && t.mid !== null) this.slots.set(t.mid, { transceiver: t, index });
    }
    return applyPolicy(local, "offer");
  }

  async answer(sdp: string): Promise<void> {
    await this.pc.setRemoteDescription({ type: "answer", sdp: applyPolicy(sdp, "answer") });
    this.watchTier();
  }

  streams(changes: readonly StreamChange[]): void {
    for (const change of changes) {
      if (change.change === "removed") {
        const index = this.received.get(change.stream);
        if (index === undefined) continue;
        this.received.delete(change.stream);
        // Unless the slot already carries the stream that replaced this one.
        if (![...this.received.values()].includes(index)) this.events.slotOwner(index, null);
        this.events.removed(change.stream);
        continue;
      }
      const slot = this.slots.get(change.slot);
      if (!slot) continue;
      this.received.set(change.stream, slot.index);
      this.events.slotOwner(slot.index, change.owner);
      this.events.remote(change.owner, change.kind, new MediaStream([slot.transceiver.receiver.track]), change.stream);
    }
  }

  /** The track our audio line sends: the microphone, the screen's sound, both mixed, or none. */
  private async sendAudio(): Promise<void> {
    const mic = this.microphoneOn ? (this.local.getAudioTracks()[0] ?? null) : null;
    const screenAudio = this.screenStream?.getAudioTracks()[0] ?? null;
    this.mixer?.track.stop();
    void this.mixer?.context.close();
    this.mixer = null;
    if (!screenAudio) {
      await this.audio.replaceTrack(mic);
      return;
    }
    const context = new AudioContext();
    const out = context.createMediaStreamDestination();
    for (const t of [mic, screenAudio]) if (t) context.createMediaStreamSource(new MediaStream([t])).connect(out);
    const track = out.stream.getAudioTracks()[0] ?? null;
    if (track) this.mixer = { context, track };
    await this.audio.replaceTrack(track);
  }

  /** Muted sends no audio (the signed statement still leaves each second): the relay learns "muted", never "speaking". */
  async setMicrophone(on: boolean): Promise<void> {
    this.microphoneOn = on;
    await this.sendAudio();
  }

  async setCamera(on: boolean): Promise<void> {
    this.cameraOn = on;
    await this.camera.replaceTrack(on ? (this.local.getVideoTracks()[0] ?? null) : null);
  }

  /**
   * Sends a shared screen as `sending` says (and its sound, when the browser
   * gave one) until `stopScreen`. Called again while sharing, it moves to
   * another source without a gap: the new track replaces the old one, which
   * stops only then.
   */
  async startScreen(stream: MediaStream, sending: ScreenSending): Promise<void> {
    const old = this.screenStream;
    this.screenStream = stream;
    await this.setScreen(sending);
    await this.screen.replaceTrack(stream.getVideoTracks()[0] ?? null);
    if (old && old !== stream) old.getTracks().forEach((t) => t.stop());
    await this.sendAudio();
  }

  /** Changes the frame rate, tier and hint of the screen being shared, live. */
  async setScreen(sending: ScreenSending): Promise<void> {
    this.screenChoice = sending;
    this.screenUp = 0;
    const video = this.screenStream?.getVideoTracks()[0];
    if (video) {
      video.contentHint = sending.contentHint;
      await video.applyConstraints(screenTrackConstraints(sending)).catch(() => undefined);
    }
    await this.applyScreenTier(this.lastEstimate ? shareTiers(sending.kbps, this.lastEstimate, this.cameraOn).screen : sending.kbps, true);
  }

  private async applyScreenTier(tier: ScreenTier, force = false): Promise<void> {
    if (tier === this.screenTier && !force) return;
    const { fps, degradation } = this.screenChoice;
    // degradationPreference is read by Chromium; the DOM types do not list it yet.
    const params: RTCRtpSendParameters & { degradationPreference?: string } = this.screen.getParameters();
    for (const e of params.encodings) {
      e.maxBitrate = tier * 1000;
      e.maxFramerate = fps;
    }
    params.degradationPreference = degradation;
    await this.screen.setParameters(params);
    this.screenTier = tier;
    this.events.screenTier(tier, fps);
  }

  async stopScreen(): Promise<void> {
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
    await this.screen.replaceTrack(null);
    await this.sendAudio();
  }

  /** Candidate types of the local description and of the selected pair (for the IP checks). */
  async candidateTypes(): Promise<{ described: string[]; selected: string[] }> {
    const described = (this.pc.localDescription?.sdp ?? "")
      .split(/\r\n/)
      .filter((l) => l.startsWith("a=candidate:"))
      .map((l) => l.split(" ")[7] ?? "");
    const selected: string[] = [];
    const stats = await this.pc.getStats();
    stats.forEach((s: unknown) => {
      if (typeof s !== "object" || s === null || Reflect.get(s, "type") !== "local-candidate") return;
      const type: unknown = Reflect.get(s, "candidateType");
      if (typeof type === "string") selected.push(type);
    });
    return { described, selected };
  }

  private watchTier(): void {
    if (this.tierTimer !== null) return;
    this.tierTimer = setInterval(() => void this.checkTier(), TIER_CHECK_MS);
  }

  private async checkTier(): Promise<void> {
    let estimate = 0;
    (await this.pc.getStats()).forEach((s: unknown) => {
      if (typeof s !== "object" || s === null || Reflect.get(s, "type") !== "candidate-pair" || Reflect.get(s, "nominated") !== true) return;
      const bps: unknown = Reflect.get(s, "availableOutgoingBitrate");
      if (typeof bps === "number") estimate = bps / 1000;
    });
    if (estimate === 0) return;
    this.lastEstimate = estimate;
    let besideScreen: VideoTier | null = null;
    if (this.screenStream) {
      const step = steadyTier(this.screenTier, shareTiers(this.screenChoice.kbps, estimate, this.cameraOn).screen, this.screenUp);
      this.screenUp = step.streak;
      await this.applyScreenTier(step.tier);
      besideScreen = cameraBeside(estimate, step.tier);
    }
    const wasPoor = this.low >= POOR_READINGS;
    this.low = lowStreak(this.low, estimate);
    if (wasPoor !== this.low >= POOR_READINGS) this.events.poor(!wasPoor);
    const tier = besideScreen ?? tierFor(estimate);
    if (tier === this.currentTier || !this.cameraOn) return;
    const params = this.camera.getParameters();
    for (const e of params.encodings) e.maxBitrate = tier * 1000;
    await this.camera.setParameters(params);
    this.currentTier = tier;
    this.events.tier(tier);
  }

  close(): void {
    if (this.tierTimer !== null) clearInterval(this.tierTimer);
    this.mixer?.track.stop();
    void this.mixer?.context.close();
    this.screenStream?.getTracks().forEach((t) => t.stop());
    for (const t of this.local.getTracks()) t.stop();
    this.channel.close();
    this.pc.close();
  }
}
