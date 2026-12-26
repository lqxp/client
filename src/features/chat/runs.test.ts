// Runs of one author shape the bubbles; days get a chip.
// Run: bun test src/features/chat/runs.test.ts
import { describe, expect, test } from "bun:test";
import { dayLabel, groupMessages, RUN_GAP_MS, runsOf } from "./runs";
import type { MessageView } from "./types";

const NOON = new Date(2026, 10, 7, 12, 0).getTime();

function msg(id: string, author: string, atMs: number): MessageView {
  return {
    id,
    author: { id: author, displayName: author, avatarSrc: "", accent: "blue" },
    own: author === "me",
    body: { kind: "text", text: id, format: "plain" },
    sentAtMs: atMs,
    status: author === "me" ? "included" : "received",
    edited: false,
    editable: false,
    deletable: false,
    reactions: [],
    replyTo: null,
    threadReplies: 0
  };
}

const runs = (messages: MessageView[]) => groupMessages(messages).map((d) => d.entries.map((e) => `${e.message.id}:${e.run}`));

describe("groupMessages", () => {
  test("one author in a row forms a run: start, middle, end", () => {
    expect(runs([msg("a", "bob", NOON), msg("b", "bob", NOON + 1000), msg("c", "bob", NOON + 2000)])).toEqual([["a:start", "b:middle", "c:end"]]);
  });

  test("another author, or a long pause, starts a new run", () => {
    const list = [msg("a", "bob", NOON), msg("b", "me", NOON + 1000), msg("c", "me", NOON + 2000), msg("d", "me", NOON + 2000 + RUN_GAP_MS)];
    expect(runs(list)).toEqual([["a:single", "b:start", "c:end", "d:single"]]);
  });

  test("a run never crosses midnight; each day keeps its first time", () => {
    const late = new Date(2026, 10, 7, 23, 59).getTime();
    const days = groupMessages([msg("a", "bob", late), msg("b", "bob", late + 2 * 60 * 1000)]);
    expect(days.map((d) => d.entries.map((e) => e.run))).toEqual([["single"], ["single"]]);
    expect(days[1]?.firstMs).toBe(late + 2 * 60 * 1000);
  });

  // The cases the app checks too.
  type Case = [name: string, messages: [by: string, minute: number, day?: number][], newBefore: number | null, places: string[]];
  const SHARED: Case[] = [
    ["same person", [["a", 0], ["a", 1], ["a", 2]], null, ["start", "middle", "end"]],
    ["same person, too far apart", [["a", 0], ["a", 3]], null, ["single", "single"]],
    ["two people", [["a", 0], ["a", 1], ["b", 1], ["a", 2]], null, ["start", "end", "single", "single"]],
    ["another day", [["a", 0], ["a", 1, 1], ["a", 2, 1]], null, ["single", "start", "end"]],
    ["new line in the middle", [["a", 0], ["a", 1], ["a", 2], ["a", 3]], 2, ["start", "end", "start", "end"]],
  ];
  for (const [name, messages, newBefore, places] of SHARED) {
    test(`shared case: ${name}`, () => {
      const list = messages.map(([by, minute, day = 0], i) => msg(String(i), by, NOON + minute * 60_000 + day * 86_400_000));
      const days = groupMessages(list, new Set(newBefore === null ? [] : [String(newBefore)]));
      expect(days.flatMap((d) => d.entries.map((e) => e.run) as string[])).toEqual(places);
      expect(days.flatMap((d) => runsOf(d.entries)).map((run) => run.entries.length)).toEqual(places.flatMap((p, i) => (p === "single" ? [1] : p === "start" ? [places.indexOf("end", i) - i + 1] : [])));
    });
  }

  test("a deleted message keeps its place in its run", () => {
    const gone: MessageView = { ...msg("b", "bob", NOON + 1000), body: { kind: "deleted" } };
    expect(runs([msg("a", "bob", NOON), gone, msg("c", "bob", NOON + 2000)])).toEqual([["a:start", "b:middle", "c:end"]]);
  });

  test("no message, no day", () => {
    expect(groupMessages([])).toEqual([]);
  });
});

describe("dayLabel", () => {
  test("today and yesterday by name, capitalised; older days as dates", () => {
    expect(dayLabel(NOON, NOON + 3600_000, "en")).toBe("Today");
    expect(dayLabel(NOON - 86_400_000, NOON, "en")).toBe("Yesterday");
    expect(dayLabel(NOON - 86_400_000, NOON, "fr")).toBe("Hier");
    expect(dayLabel(NOON - 3 * 86_400_000, NOON, "en")).toBe("Nov 4, 2026");
  });
});
