// Run: bun test src/features/profile/blocks.test.ts
import { describe, expect, test } from "bun:test";
import { moved, shownBlocks, type ProfileBlocks } from "./blocks";

const none: ProfileBlocks = { links: [], badges: [] };

describe("profile blocks", () => {
  test("a block without data is not there", () => {
    expect(shownBlocks(none)).toEqual([]);
    expect(shownBlocks({ ...none, links: [{ label: "", url: "https://a.example" }], localTime: "" })).toEqual(["links"]);
    expect(shownBlocks(none, ["links"])).toEqual(["links"]);
  });

  test("the owner's chosen blocks, in their order, and only those", () => {
    const blocks: ProfileBlocks = { links: [{ label: "", url: "u" }], badges: ["b"], localTime: "14:36", order: ["localTime", "voice", "badges"] };
    expect(shownBlocks(blocks)).toEqual(["localTime", "badges"]);
  });

  test("a block moves and stays inside the pile", () => {
    expect(moved(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
    expect(moved(["a", "b", "c"], "a", 9)).toEqual(["b", "c", "a"]);
    expect(moved(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
  });
});
