// Run: bun test src/shell/placeBar.test.ts
import { expect, test } from "bun:test";
import { halfPath, tabEdges } from "./placeBar";

test("a tab keeps 2 px from its neighbours; the first and the last run out of the window", () => {
  expect(tabEdges(0, 4, 400)).toEqual([-20, 98]);
  expect(tabEdges(1, 4, 400)).toEqual([102, 198]);
  expect(tabEdges(3, 4, 400)).toEqual([302, 420]);
});

test("half a tab: hollow corner 12, round corner 20", () => {
  expect(halfPath(75, 54)).toBe("M-12 0Q0 0 0 12V34Q0 54 20 54H75");
});
