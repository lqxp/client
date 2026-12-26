// Which messages arrive with motion: new ones at the bottom, never the
// history the list opens with or an older page added at the top.
// Run: bun test src/features/chat/arrivals.test.ts
import { describe, expect, test } from "bun:test";
import { arrivals } from "./arrivals";

describe("arrivals", () => {
  test("the history a conversation opens with does not move", () => {
    expect(arrivals(["a", "b", "c"], undefined, false)).toEqual([]);
  });

  test("the first message of an empty, loaded conversation moves", () => {
    expect(arrivals(["a"], undefined, true)).toEqual(["a"]);
  });

  test("messages after the previous last one move", () => {
    expect(arrivals(["a", "b", "c", "d"], "b", true)).toEqual(["c", "d"]);
    expect(arrivals(["a", "b", "c"], "b", false)).toEqual(["c"]);
  });

  test("an older page added at the top moves nothing", () => {
    expect(arrivals(["x", "y", "a", "b"], "b", true)).toEqual([]);
  });

  test("a last message that left the list moves nothing", () => {
    expect(arrivals(["a", "b"], "gone", true)).toEqual([]);
  });
});
