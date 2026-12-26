// Whiteboard ops from peers are decoded and bounded before use.
// Run: bun test src/features/rooms/whiteboard.test.ts
import { describe, expect, test } from "bun:test";
import { decodeWhiteboardOp } from "./whiteboard";

describe("whiteboard ops", () => {
  test("valid strokes decode; values are clamped and filtered", () => {
    expect(decodeWhiteboardOp({ k: "pts", id: "s1", tool: "pen", c: "#ff0000", w: 99, p: [0.1, 0.2, 2, -1, 0.3, "x", 0.4] })).toEqual({
      k: "pts",
      id: "s1",
      tool: "pen",
      c: "#ff0000",
      w: 24,
      p: [0.1, 0.2, 0.3, 0.4]
    });
    expect(decodeWhiteboardOp({ k: "lock", v: true })).toEqual({ k: "lock", v: true });
    const sync = decodeWhiteboardOp({ k: "sync", lock: false, s: [{ id: "a", tool: "rect", c: "red", w: 2, p: [0, 0, 1, 1], a: "m1" }, { id: 1 }] });
    expect(sync).toEqual({ k: "sync", lock: false, s: [{ id: "a", tool: "rect", c: "#2090ea", w: 2, p: [0, 0, 1, 1], a: "m1" }] });
  });

  test("anything else is dropped", () => {
    for (const raw of [null, [], { k: "eval" }, { k: "pts", id: "s", tool: "laser", p: [] }, { k: "del" }, { k: "lock", v: "yes" }, { k: "sync", lock: true }, { k: "pts", id: "s", tool: "pen", p: new Array(20_001).fill(0) }]) {
      expect(decodeWhiteboardOp(raw)).toBeNull();
    }
  });
});
