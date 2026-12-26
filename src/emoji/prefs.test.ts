import { describe, expect, test } from "bun:test";
import { decodeWorkerMessage } from "@/qxp2/decode";
import { decodeShown as decodeRequest } from "@/qxp2/testing/requests";
import { MAX_RECENT, toneChar, toneIndex } from "./prefs";

const response = (result: unknown) => decodeWorkerMessage({ id: 1, op: "emoji.prefs", ok: true, result });
const request = (args: Record<string, unknown>) => decodeRequest({ id: 1, op: "emoji.prefs", ...args });

describe("emoji preferences across the worker boundary", () => {
  test("hostile answers are refused", () => {
    for (const result of [
      null,
      "",
      { recent: ["x"], tone: 0 },
      { recent: ["😀", "😀 "], tone: 0 },
      { recent: ["👍👍"], tone: 0 },
      { recent: [3], tone: 0 },
      { recent: Array(MAX_RECENT + 1).fill("😀"), tone: 0 },
      { recent: [], tone: 6 },
      { recent: [], tone: -1 },
      { recent: [], tone: 1.5 },
      { recent: [], tone: "1" },
      { recent: "😀", tone: 0 },
      { tone: 0 }
    ]) {
      expect(response(result)).toBeNull();
    }
  });

  test("a well-formed answer passes", () => {
    expect(response({ recent: ["🎉", "👍\u{1F3FD}"], tone: 3 })).toEqual({ id: 1, op: "emoji.prefs", ok: true, result: { recent: ["🎉", "👍\u{1F3FD}"], tone: 3 } });
  });

  test("requests carry one RGI emoji, a tone of 0 to 5 or a clear, nothing else", () => {
    for (const args of [
      { use: "x", tone: null, clear: false },
      { use: "😀😀", tone: null, clear: false },
      { use: null, tone: 6, clear: false },
      { use: null, tone: -1, clear: false },
      { use: null, tone: null, clear: "yes" },
      { use: null, tone: null }
    ]) {
      expect(request(args)).toBeNull();
    }
    expect(request({ use: "🎉", tone: null, clear: false })).toEqual({ id: 1, op: "emoji.prefs", use: "🎉", tone: null, clear: false });
    expect(request({ use: null, tone: 5, clear: true })).toEqual({ id: 1, op: "emoji.prefs", use: null, tone: 5, clear: true });
  });

  test("tone numbers map to the Fitzpatrick modifiers and back", () => {
    expect(toneChar(0)).toBe("");
    expect(toneChar(1)).toBe("\u{1F3FB}");
    expect(toneChar(5)).toBe("\u{1F3FF}");
    expect(toneChar(9)).toBe("");
    expect(toneIndex("\u{1F3FD}")).toBe(3);
    expect(toneIndex("")).toBe(0);
    expect(toneIndex("x")).toBe(0);
  });
});
