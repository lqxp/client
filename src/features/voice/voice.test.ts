// Voice notes: the pure parts (waveform, clock, gesture, WAV, played set).
// Run: bun test src/features/voice/voice.test.ts
import { describe, expect, test } from "bun:test";
import { CANCEL_PX, LOCK_PX, TAP_MS, clock, gestureOf, positions, remember, rms, waveformOf, wavOf } from "./voice";
import { resampler } from "./recorder";

describe("waveformOf", () => {
  test("at most 64 points, the loudest at 255, one point per level when short", () => {
    const long = waveformOf(Array.from({ length: 1000 }, (_, i) => (i >= 500 && i <= 520 ? 900 : 30)));
    expect(long.length).toBe(64);
    expect(Math.max(...long)).toBe(255);
    expect(waveformOf([1, 2, 4])).toEqual([63, 127, 255]);
  });
  test("silence and empty input still give a valid waveform", () => {
    expect(waveformOf([])).toEqual([0]);
    expect(waveformOf([0, 0])).toEqual([0, 0]);
  });
});

describe("rms and clock", () => {
  test("root mean square of the samples", () => {
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5, 6);
    expect(rms(new Float32Array(0))).toBe(0);
  });
  test("m:ss, rounded down", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(59_999)).toBe("0:59");
    expect(clock(61_000)).toBe("1:01");
  });
});

describe("gestureOf", () => {
  test("left past the threshold cancels, up locks, a small move does neither", () => {
    expect(gestureOf(-CANCEL_PX, 0)).toBe("cancel");
    expect(gestureOf(0, -LOCK_PX)).toBe("lock");
    expect(gestureOf(-CANCEL_PX + 1, -LOCK_PX + 1)).toBe("none");
    expect(gestureOf(CANCEL_PX * 2, 0)).toBe("none");
  });
  test("the stronger direction wins", () => {
    expect(gestureOf(-CANCEL_PX * 2, -LOCK_PX)).toBe("cancel");
    expect(gestureOf(-CANCEL_PX, -LOCK_PX * 3)).toBe("lock");
  });
  test("a tap is shorter than the hold time", () => {
    expect(TAP_MS).toBeGreaterThan(100);
  });
});

describe("wavOf", () => {
  test("a 16-bit mono RIFF header around the samples, clipped", () => {
    const wav = wavOf(new Float32Array([0, 1, -1, 2]), 48000);
    const v = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe("RIFF");
    expect(new TextDecoder().decode(wav.subarray(8, 12))).toBe("WAVE");
    expect(v.getUint32(24, true)).toBe(48000);
    expect(v.getUint32(40, true)).toBe(8);
    expect(v.getInt16(44 + 2, true)).toBe(32767);
    expect(v.getInt16(44 + 4, true)).toBe(-32768);
    expect(v.getInt16(44 + 6, true)).toBe(32767);
  });
});

describe("resampler", () => {
  test("equal rates pass samples through", () => {
    const same = resampler(48_000);
    expect([...same(Float32Array.from([0.1, 0.2, 0.3]))].map((v) => Math.round(v * 10))).toEqual([1, 2, 3]);
  });
  test("44.1 kHz chunks become 48 kHz with no drift or jump between chunks", () => {
    const up = resampler(44_100);
    const ramp = (from: number) => Float32Array.from({ length: 4096 }, (_, i) => (from + i) / 1e6);
    let total = 0;
    let previous = -1;
    for (let k = 0; k < 20; k++) {
      const out = up(ramp(k * 4096));
      for (const v of out) {
        expect(v).toBeGreaterThan(previous);
        previous = v;
      }
      total += out.length;
    }
    expect(Math.abs(total - Math.round((20 * 4096 * 48_000) / 44_100))).toBeLessThanOrEqual(1);
  });
});

describe("resume positions", () => {
  test("the latest 500 are kept, a re-paused note counts as recent", () => {
    positions.clear();
    for (let i = 0; i < 500; i++) remember(`m${i}`, i);
    remember("m0", 7);
    remember("m500", 1);
    expect(positions.size).toBe(500);
    expect(positions.get("m0")).toBe(7);
    expect(positions.has("m1")).toBe(false);
  });
});
