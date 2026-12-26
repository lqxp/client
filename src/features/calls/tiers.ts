/**
 * Traffic shape of call media. Every frame is padded inside
 * the SFrame plaintext to a multiple of its slot, so the relay sees frame
 * sizes per slot and never content. Voice is CBR Opus; video takes one of
 * four tiers chosen from the bandwidth estimate, never from what the camera
 * shows.
 */

/**
 * Opus at 24 kbit/s in 20 ms frames is 60 bytes in Chromium. Firefox encodes
 * at a variable rate whatever the SDP says (22 to 107 bytes measured on
 * speech and noise), so a slot must hold its largest frame and the padding
 * marker, or the frame's size would show.
 */
export const AUDIO_SLOT = 128;
/** Video tiers (kbit/s). */
export const VIDEO_TIERS = [150, 400, 1_000, 2_500] as const;
export type VideoTier = (typeof VIDEO_TIERS)[number];
/** The tier a call starts at, before any estimate. */
export const FIRST_TIER: VideoTier = 400;
export const VIDEO_FPS = 30;
/** Share of the estimated bandwidth the video tier may take (audio, padding and headers need the rest). */
export const TIER_HEADROOM = 0.8;

/** Bytes of one video frame slot at `tier`: the tier's bytes per frame at {@link VIDEO_FPS}. */
export function videoSlot(tier: VideoTier): number {
  return Math.ceil((tier * 1000) / 8 / VIDEO_FPS);
}

/** The highest tier that fits the estimate (kbit/s); the lowest when none does. */
export function tierFor(estimateKbps: number): VideoTier {
  let chosen: VideoTier = VIDEO_TIERS[0];
  for (const tier of VIDEO_TIERS) if (tier <= estimateKbps * TIER_HEADROOM) chosen = tier;
  return chosen;
}

/**
 * Readings in a row under the lowest tier before the call shows a weak
 * connection. The browser's bandwidth estimate starts low and climbs over
 * the first seconds, so one low reading at the start says nothing.
 */
export const POOR_READINGS = 3;

/**
 * Low readings in a row after one more estimate (kbit/s). A reading is low
 * when even the lowest tier does not fit; sitting on the lowest tier is
 * not a weak connection (a call starts there, and an estimate without
 * feedback from the relay may stay near the browser's start value).
 */
export function lowStreak(streak: number, estimateKbps: number): number {
  return estimateKbps * TIER_HEADROOM < VIDEO_TIERS[0] ? streak + 1 : 0;
}
