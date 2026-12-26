/**
 * What a shared screen is asked and sent at. The source itself is
 * chosen in the browser's own picker, which no page can replace; we set it
 * up first (kind of source offered first, our own tab never offered, sound
 * only on request) and show our own preview after it, before anything is
 * sent.
 *
 * A shared screen is padded like a camera (tiers.ts): every frame is a
 * multiple of its slot, the tier's bytes per frame at the frame rate sent.
 * The tier is the preset's, lowered when the bandwidth estimate cannot
 * carry it; the encoder then keeps the resolution (text) or the frame rate
 * (motion), as the user chose.
 */
import { TIER_HEADROOM, tierFor, VIDEO_TIERS, type VideoTier } from "./tiers";

/** Padding tiers of a shared screen (kbit/s); the camera's lower tiers plus two for 60 frames a second. */
export const SCREEN_TIERS = [400, 1_000, 2_500, 4_000, 6_000] as const;
export type ScreenTier = (typeof SCREEN_TIERS)[number];

export type ScreenSource = "monitor" | "window" | "browser";
export const SCREEN_SOURCES: readonly ScreenSource[] = ["monitor", "window", "browser"];
export type ScreenPreset = "720p30" | "1080p30" | "1080p60" | "1440p60" | "native";
export type ScreenHint = "text" | "motion";

/** Height cap (`null`: the source's own), frame rate and tier of each preset. */
export const SCREEN_PRESETS: Readonly<Record<ScreenPreset, { height: number | null; fps: number; kbps: ScreenTier }>> = {
  "720p30": { height: 720, fps: 30, kbps: 1_000 },
  "1080p30": { height: 1_080, fps: 30, kbps: 2_500 },
  "1080p60": { height: 1_080, fps: 60, kbps: 4_000 },
  "1440p60": { height: 1_440, fps: 60, kbps: 6_000 },
  native: { height: null, fps: 30, kbps: 6_000 }
};
export const SCREEN_PRESET_NAMES = Object.keys(SCREEN_PRESETS) as ScreenPreset[];

export interface ScreenOptions {
  /** The kind of source the browser's picker offers first. */
  source: ScreenSource;
  preset: ScreenPreset;
  /** Text keeps the resolution when the link is short, motion the frame rate. */
  hint: ScreenHint;
  /** Ask the browser for the sound of the tab or the screen too. */
  audio: boolean;
}

export const DEFAULT_SCREEN: ScreenOptions = { source: "monitor", preset: "1080p30", hint: "text", audio: false };

/** Options of `getDisplayMedia` (some only Chromium reads; the others ignore them). */
export interface DisplayOptions {
  video: { displaySurface: ScreenSource; frameRate: { ideal: number; max: number }; height?: { max: number } };
  audio: false | { suppressLocalAudioPlayback: false };
  preferCurrentTab: false;
  selfBrowserSurface: "exclude";
  surfaceSwitching: "include";
  systemAudio: "include" | "exclude";
  monitorTypeSurfaces: "include";
}

export function screenConstraints(options: ScreenOptions): DisplayOptions {
  const { height, fps } = SCREEN_PRESETS[options.preset];
  return {
    video: { displaySurface: options.source, frameRate: { ideal: fps, max: fps }, ...(height ? { height: { max: height } } : {}) },
    audio: options.audio ? { suppressLocalAudioPlayback: false } : false,
    preferCurrentTab: false,
    selfBrowserSurface: "exclude",
    surfaceSwitching: "include",
    systemAudio: options.audio ? "include" : "exclude",
    monitorTypeSurfaces: "include"
  };
}

export interface ScreenSending {
  kbps: ScreenTier;
  fps: number;
  /** Height cap of the track (`null`: the source's own). */
  height: number | null;
  contentHint: "detail" | "motion";
  degradation: "maintain-resolution" | "maintain-framerate";
}

/** How the screen's sender is set: tier, frame rate, height cap, the track's content hint and what the encoder gives up first. */
export function screenSending(options: ScreenOptions): ScreenSending {
  const { kbps, fps, height } = SCREEN_PRESETS[options.preset];
  return options.hint === "text"
    ? { kbps, fps, height, contentHint: "detail", degradation: "maintain-resolution" }
    : { kbps, fps, height, contentHint: "motion", degradation: "maintain-framerate" };
}

/** Constraints of a track already shared, for a preset chosen while sharing (they replace the picker's). */
export function screenTrackConstraints(sending: ScreenSending): MediaTrackConstraints {
  return { frameRate: { ideal: sending.fps, max: sending.fps }, ...(sending.height ? { height: { max: sending.height } } : {}) };
}

/** The highest screen tier up to `chosen` that fits the estimate (kbit/s) beside the camera's tier; the lowest when none does. */
export function screenTierFor(chosen: ScreenTier, estimateKbps: number, cameraKbps: number): ScreenTier {
  const room = estimateKbps * TIER_HEADROOM - cameraKbps;
  let tier: ScreenTier = SCREEN_TIERS[0];
  for (const t of SCREEN_TIERS) if (t <= chosen && t <= room) tier = t;
  return tier;
}

/**
 * Tiers of the screen and the camera while sharing. The screen comes
 * first: only the camera's lowest tier is kept beside it, and the camera
 * takes what the screen leaves. (Taking the camera's current tier first
 * kept a 1080p screen at 1 000 kbit/s on a perfect link: the browser's
 * estimate follows what we allow ourselves to send, so it never grew.)
 */
export function shareTiers(chosen: ScreenTier, estimateKbps: number, cameraOn: boolean): { screen: ScreenTier; camera: VideoTier } {
  const screen = screenTierFor(chosen, estimateKbps, cameraOn ? VIDEO_TIERS[0] : 0);
  return { screen, camera: cameraBeside(estimateKbps, screen) };
}

/** The camera's tier beside a screen sent at `screen`. */
export function cameraBeside(estimateKbps: number, screen: ScreenTier): VideoTier {
  return tierFor(Math.max(0, estimateKbps - screen / TIER_HEADROOM));
}

/** Readings in a row (5 s each) that must allow a higher screen tier before it is taken. */
export const SCREEN_UP_READINGS = 3;

/**
 * The screen tier after one more reading: a lower one at once, a higher
 * one only once `SCREEN_UP_READINGS` readings in a row allowed it. On a
 * link at the edge of a tier the estimate goes over and under it, and each
 * change of tier changes the frame padding: the share froze for seconds
 * at each switch (measured at 2 Mbit/s, 5 % loss).
 */
export function steadyTier(current: ScreenTier, wanted: ScreenTier, streak: number): { tier: ScreenTier; streak: number } {
  if (wanted <= current) return { tier: wanted, streak: 0 };
  return streak + 1 >= SCREEN_UP_READINGS ? { tier: wanted, streak: 0 } : { tier: current, streak: streak + 1 };
}

/** Bytes of one padding slot of a screen frame: the tier's bytes per frame at `fps`. */
export function screenSlot(kbps: number, fps: number): number {
  return Math.ceil((kbps * 1000) / 8 / Math.max(1, fps));
}

/**
 * Whether a member's media flags say it stopped sharing. Stopping sends
 * nothing on the screen line any more, but the relay keeps the stream: the
 * flag is how the others learn it ended.
 */
export function screenStopped(before: { screen: boolean } | null | undefined, after: { screen: boolean }): boolean {
  return before?.screen === true && !after.screen;
}
