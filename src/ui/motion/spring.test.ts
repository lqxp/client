import { describe, expect, test } from "bun:test";
import { springState } from "@/design/spring";
import { tokenSource } from "@/design/tokens";
import { planSpring, sampleRunning, sizePlan } from "./spring";

const spatial = tokenSource.motion.springs.expressive["default-spatial"];

describe("springTo planning", () => {
  test("a plan starts at the current value and lands exactly on the target", () => {
    const plan = planSpring(spatial, 40, -120);
    expect(plan.keyframes[0]).toEqual({ offset: 0, value: 40 });
    expect(plan.keyframes[plan.keyframes.length - 1]).toEqual({ offset: 1, value: -120 });
    // Settles in 412 ms from rest (0.2 % band), within the solver's 0.5 ms step.
    expect(Math.abs(plan.durationMs - 412)).toBeLessThanOrEqual(1);
  });

  test("retargeting keeps position and velocity continuous", () => {
    const first = { from: 0, to: 100, spring: spatial, v0: 0 };
    const at = sampleRunning(first, 80);
    expect(at.value).toBeGreaterThan(20);
    expect(at.velocity).toBeGreaterThan(0);

    const plan = planSpring(spatial, at.value, 30, at.velocity);
    expect(plan.keyframes[0]?.value).toBeCloseTo(at.value, 9);
    // The new curve leaves with the old velocity: 0.5 ms later it has moved by v * dt within 2 %.
    const v0 = at.velocity / (30 - at.value);
    const moved = springState(spatial, 0.0005, 0, v0).x * (30 - at.value);
    expect(Math.abs(moved / (at.velocity * 0.0005) - 1)).toBeLessThan(0.02);
    // It keeps going the old way for a moment before turning back.
    expect(Math.max(...plan.keyframes.map((k) => k.value))).toBeGreaterThan(at.value);
  });

  test("no distance means no animation", () => {
    expect(planSpring(spatial, 12, 12)).toEqual({ durationMs: 0, keyframes: [{ offset: 0, value: 12 }, { offset: 1, value: 12 }] });
  });

  test("an effects plan never passes its target", () => {
    const plan = planSpring(tokenSource.motion.springs.standard["default-effects"], 0, 1);
    for (const k of plan.keyframes) expect(k.value).toBeLessThanOrEqual(1);
  });
});

describe("growing a box with its content", () => {
  test("the size keyframes run from the old height to the new one on the standard spring, never past it", () => {
    const plan = sizePlan(56, 80);
    expect(plan.keyframes[0]).toEqual({ offset: 0, blockSize: "56px" });
    expect(plan.keyframes[plan.keyframes.length - 1]).toEqual({ offset: 1, blockSize: "80px" });
    expect(plan.durationMs).toBeGreaterThan(0);
    for (const k of plan.keyframes) expect(Number.parseFloat(k.blockSize)).toBeLessThanOrEqual(80.5);
  });

  test("no change, no motion", () => {
    expect(sizePlan(56, 56).durationMs).toBe(0);
  });
});
