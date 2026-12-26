import { describe, expect, test } from "bun:test";
import { DEFAULT_SCREEN, SCREEN_PRESETS, SCREEN_TIERS, screenConstraints, screenSending, screenSlot, screenStopped, screenTierFor, screenTrackConstraints, SCREEN_UP_READINGS, shareTiers, steadyTier } from "./screen";

describe("screen sharing", () => {
  test("the browser's picker is set up: the chosen kind of source first, never our own tab, sound only on request", () => {
    const asked = screenConstraints({ source: "window", preset: "1080p30", hint: "text", audio: false });
    expect(asked.video).toEqual({ displaySurface: "window", frameRate: { ideal: 30, max: 30 }, height: { max: 1080 } });
    expect(asked.audio).toBe(false);
    expect(asked.systemAudio).toBe("exclude");
    expect(asked.preferCurrentTab).toBe(false);
    expect(asked.selfBrowserSurface).toBe("exclude");
    expect(asked.surfaceSwitching).toBe("include");
    expect(asked.monitorTypeSurfaces).toBe("include");
  });

  test("the sound of a tab or of the whole screen is asked when chosen, and still plays locally", () => {
    const asked = screenConstraints({ ...DEFAULT_SCREEN, source: "browser", audio: true });
    expect(asked.audio).toEqual({ suppressLocalAudioPlayback: false });
    expect(asked.systemAudio).toBe("include");
  });

  test("native keeps the source's size: no height cap", () => {
    const asked = screenConstraints({ ...DEFAULT_SCREEN, preset: "native" });
    expect(asked.video).toEqual({ displaySurface: "monitor", frameRate: { ideal: 30, max: 30 } });
  });

  test("every preset sends at a padding tier, text keeps the resolution and motion the frame rate", () => {
    for (const p of Object.values(SCREEN_PRESETS)) expect(SCREEN_TIERS).toContain(p.kbps);
    expect(screenSending({ ...DEFAULT_SCREEN, preset: "1080p60", hint: "motion" })).toEqual({ kbps: 4_000, fps: 60, height: 1_080, contentHint: "motion", degradation: "maintain-framerate" });
    expect(screenSending({ ...DEFAULT_SCREEN, preset: "720p30", hint: "text" })).toEqual({ kbps: 1_000, fps: 30, height: 720, contentHint: "detail", degradation: "maintain-resolution" });
  });

  test("a preset changed while sharing sets the track's height cap and frame rate again (none for native)", () => {
    expect(screenTrackConstraints(screenSending({ ...DEFAULT_SCREEN, preset: "720p30" }))).toEqual({ frameRate: { ideal: 30, max: 30 }, height: { max: 720 } });
    expect(screenTrackConstraints(screenSending({ ...DEFAULT_SCREEN, preset: "1440p60" }))).toEqual({ frameRate: { ideal: 60, max: 60 }, height: { max: 1_440 } });
    expect(screenTrackConstraints(screenSending({ ...DEFAULT_SCREEN, preset: "native" }))).toEqual({ frameRate: { ideal: 30, max: 30 } });
  });

  test("the screen tier follows the estimate: never above the choice, the camera's share taken first, the lowest tier at worst", () => {
    expect(screenTierFor(6_000, 50_000, 1_000)).toBe(6_000);
    expect(screenTierFor(2_500, 50_000, 0)).toBe(2_500);
    // 10 Mbit/s: 8 000 kbit/s usable, 1 000 for the camera, 7 000 left.
    expect(screenTierFor(6_000, 10_000, 1_000)).toBe(6_000);
    // 2 Mbit/s: 1 600 usable, 150 for the camera.
    expect(screenTierFor(2_500, 2_000, 150)).toBe(1_000);
    expect(screenTierFor(2_500, 100, 0)).toBe(SCREEN_TIERS[0]);
  });

  test("a frame's padding slot is the tier's bytes per frame at the frame rate sent", () => {
    expect(screenSlot(1_000, 30)).toBe(Math.ceil(1_000_000 / 8 / 30));
    // 60 frames a second: half the slot, so the padding never doubles the tier.
    expect(screenSlot(4_000, 60)).toBe(Math.ceil(4_000_000 / 8 / 60));
    expect(screenSlot(4_000, 0)).toBe(Math.ceil(4_000_000 / 8));
  });

  test("a member stopped sharing when its flags go from sharing to not sharing (not when they first arrive)", () => {
    expect(screenStopped({ screen: true }, { screen: false })).toBe(true);
    expect(screenStopped({ screen: false }, { screen: false })).toBe(false);
    expect(screenStopped(null, { screen: false })).toBe(false);
    expect(screenStopped({ screen: true }, { screen: true })).toBe(false);
  });

  test("while sharing the screen comes first: its tier keeps only the camera's lowest beside it, the camera takes what is left", () => {
    // 5.6 Mbit/s (what Chromium estimated on loopback with the camera at 2 500): the screen keeps its preset.
    expect(shareTiers(2_500, 5_600, true)).toEqual({ screen: 2_500, camera: 1_000 });
    expect(shareTiers(4_000, 5_600, true)).toEqual({ screen: 4_000, camera: 400 });
    expect(shareTiers(6_000, 50_000, true)).toEqual({ screen: 6_000, camera: 2_500 });
    // 2 Mbit/s: both lowered, together within the usable share.
    expect(shareTiers(2_500, 2_000, true)).toEqual({ screen: 1_000, camera: 400 });
    expect(shareTiers(2_500, 100, true)).toEqual({ screen: SCREEN_TIERS[0], camera: 150 });
    // Camera closed: the screen alone.
    expect(shareTiers(2_500, 3_200, false).screen).toBe(2_500);
  });

  test("the screen tier goes down at once and up only after several readings in a row allow it (no flapping on a link at the edge)", () => {
    expect(steadyTier(1_000, 400, 0)).toEqual({ tier: 400, streak: 0 });
    expect(steadyTier(400, 400, 2)).toEqual({ tier: 400, streak: 0 });
    let step = { tier: 400 as const as 400 | 1_000, streak: 0 };
    for (let i = 1; i < SCREEN_UP_READINGS; i++) {
      step = steadyTier(step.tier, 1_000, step.streak) as typeof step;
      expect(step).toEqual({ tier: 400, streak: i });
    }
    expect(steadyTier(step.tier, 1_000, step.streak)).toEqual({ tier: 1_000, streak: 0 });
    // One reading that does not allow it starts the count again.
    expect(steadyTier(400, 400, 2)).toEqual({ tier: 400, streak: 0 });
  });
});
