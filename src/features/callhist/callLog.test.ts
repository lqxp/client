// Call history rows: kind, outcome and what the call-back places.
// Run: bun test src/features/callhist/callLog.test.ts
import { describe, expect, test } from "bun:test";
import type { CallLogEntry } from "@/qxp2/protocol";
import { callId, conversationId, decodeWorkerMessage } from "@/qxp2/decode";
import { decodeShown as decodeRequest } from "@/qxp2/testing/requests";
import { byDay, callDay, describeCall, shownCall, visible } from "./callLog";

const base: CallLogEntry = {
  id: callId("a".repeat(43)),
  conversation: conversationId("c1"),
  direction: "incoming",
  media: { audio: true, video: false, screen: false },
  end: { reason: "missed" },
  startedMs: 1_000,
  answered: false,
  durationMs: 0,
  missed: true
};

describe("describeCall", () => {
  test("a missed voice call", () => {
    expect(describeCall(base)).toEqual({ kind: "missed", video: false, labelKey: "callLog.missed.voice", outcomeKey: null, durationMs: null });
  });

  test("an answered incoming video call shows its duration", () => {
    const e = { ...base, media: { audio: true, video: true, screen: false }, missed: false, answered: true, durationMs: 65_000, end: { reason: "remoteHungUp" as const } };
    expect(describeCall(e)).toEqual({ kind: "incoming", video: true, labelKey: "callLog.incoming.video", outcomeKey: null, durationMs: 65_000 });
  });

  test("an outgoing call nobody answered says why", () => {
    const e = { ...base, direction: "outgoing" as const, missed: false, end: { reason: "noAnswer" as const } };
    expect(describeCall(e).outcomeKey).toBe("callLog.outcome.noAnswer");
    expect(describeCall({ ...e, end: { reason: "declined" } }).outcomeKey).toBe("callLog.outcome.declined");
    expect(describeCall({ ...e, end: { reason: "cancelled" } }).outcomeKey).toBe("callLog.outcome.cancelled");
  });

  test("a ring answered on another device is not missed", () => {
    const e = { ...base, missed: false, end: { reason: "answeredElsewhere" as const } };
    const row = describeCall(e);
    expect([row.kind, row.outcomeKey]).toEqual(["incoming", "callLog.outcome.elsewhere"]);
  });
});

describe("visible", () => {
  test("hides entries whose disappearing time has come", () => {
    const kept = { ...base, expiresMs: 5_000 };
    const gone = { ...base, id: callId("b".repeat(43)), expiresMs: 2_000 };
    expect(visible([kept, gone, base], 3_000)).toEqual([kept, base]);
  });
});

describe("the list by day", () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
  const id = (letter: string) => callId(letter.repeat(43));

  test("one head per local day, newest first", () => {
    const list = [at(26, 14), at(26, 0), at(25, 23)].map((startedMs) => ({ ...base, startedMs }));
    expect(byDay(list).map((d) => d.entries.length)).toEqual([2, 1]);
  });

  test("today, yesterday, a weekday for a week, then the date", () => {
    const now = at(26, 15);
    expect([at(26, 1), at(25, 23), at(20, 9), at(19, 9), new Date(2025, 11, 26).getTime()].map((ms) => callDay(ms, now, "en"))).toEqual(["Today", "Yesterday", "Sunday", "December 19", "December 26, 2025"]);
    expect([at(25, 23), at(20, 9), at(12, 9)].map((ms) => callDay(ms, now, "fr"))).toEqual(["Hier", "Dimanche", "12 décembre"]);
  });

  test("the page keeps its person when the chosen call is deleted, and starts on the newest call where there is room", () => {
    const a = { ...base, id: id("a") };
    const b = { ...base, id: id("b"), conversation: conversationId("c2") };
    const c = { ...base, id: id("c"), conversation: conversationId("c2") };
    expect(shownCall([a, b, c], c, false)).toBe(c);
    expect(shownCall([a, b], c, false)).toBe(b);
    expect(shownCall([a], c, false)).toBeNull();
    expect(shownCall([a], c, true)).toBe(a);
    expect(shownCall([a, b], null, false)).toBeNull();
  });
});

describe("worker answers", () => {
  test("a history entry decodes, an unknown direction or a fractional time does not", () => {
    const ok = decodeWorkerMessage({ id: 1, op: "callLog.list", ok: true, result: [{ ...base, expiresMs: 9 }] });
    expect(ok).toEqual({ id: 1, op: "callLog.list", ok: true, result: [{ ...base, expiresMs: 9 }] });
    expect(decodeWorkerMessage({ id: 1, op: "callLog.list", ok: true, result: [{ ...base, direction: "sideways" }] })).toBeNull();
    expect(decodeWorkerMessage({ id: 1, op: "callLog.list", ok: true, result: [{ ...base, durationMs: 1.5 }] })).toBeNull();
  });

  test("delete names one call id", () => {
    expect(decodeRequest({ id: 2, op: "callLog.delete", call: base.id })).toEqual({ id: 2, op: "callLog.delete", call: base.id });
    expect(decodeRequest({ id: 2, op: "callLog.delete", call: "short" })).toBeNull();
  });
});
