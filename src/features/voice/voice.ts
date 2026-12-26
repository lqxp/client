/** Pure parts of voice notes: waveform, clock, hold gesture, WAV for playback. */

export type MicFailure = "denied" | "unsupported" | "busy";

export class MicError extends Error {
  constructor(readonly reason: MicFailure) {
    super(reason);
  }
}

/** One Opus frame of a voice note is 20 ms; the core refuses more than 15 minutes. */
export const FRAME_MS = 20;
export const MAX_FRAMES = 45_000;
/** Most amplitudes the core takes with a note. */
export const WAVE_POINTS = 64;
/** Pointer travel (px) that cancels (left) or locks (up) a held recording. */
export const CANCEL_PX = 96;
export const LOCK_PX = 72;
/** A press shorter than this is a tap: it starts a locked recording (the toggle). */
export const TAP_MS = 350;
/** A recording shorter than this is thrown away: it was a slip. */
export const MIN_MS = 600;

/** Root mean square of float samples. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}

/** At most 64 amplitudes (0-255) from per-frame loudness; the loudest stretch is 255. */
export function waveformOf(levels: readonly number[]): number[] {
  if (levels.length === 0) return [0];
  const points = Math.min(WAVE_POINTS, levels.length);
  const buckets = Array.from({ length: points }, (_, i) => {
    const from = Math.floor((i * levels.length) / points);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / points));
    return Math.max(...levels.slice(from, to));
  });
  const top = Math.max(...buckets) || 1;
  return buckets.map((b) => Math.min(255, Math.max(0, Math.floor((b / top) * 255))));
}

export function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** What a held press has become: `dx` and `dy` are the travel from where it started (logical: left is negative). */
export function gestureOf(dx: number, dy: number): "cancel" | "lock" | "none" {
  const left = -dx >= CANCEL_PX ? -dx / CANCEL_PX : 0;
  const up = -dy >= LOCK_PX ? -dy / LOCK_PX : 0;
  if (left === 0 && up === 0) return "none";
  return left >= up ? "cancel" : "lock";
}

/** 16-bit mono PCM in a RIFF/WAVE container: what an `<audio>` element plays with seek, speed and pitch kept. */
export function wavOf(samples: Float32Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(out.buffer);
  const text = (at: number, s: string): void => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * (s < 0 ? 32768 : 32767)), true));
  return out;
}

/** Voice note speeds, in the order the button steps through them. */
export const SPEEDS = [1, 1.5, 2] as const;
export type Speed = (typeof SPEEDS)[number];
/** The speed chosen last, for every note of this tab. */
export const speeds: { current: Speed } = { current: 1 };
/** Where each voice note was paused, by message id, so leaving and coming back resumes it (this tab only, the latest 500). */
export const positions = new Map<string, number>();
const MAX_POSITIONS = 500;

export function remember(id: string, at: number): void {
  positions.delete(id);
  positions.set(id, at);
  const oldest = positions.keys().next();
  if (positions.size > MAX_POSITIONS && !oldest.done) positions.delete(oldest.value);
}
