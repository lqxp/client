import { expect, test } from "bun:test";
import { nextCell } from "./cells";

test("the arrows go by one and by a row, and stop at the edges", () => {
  expect(nextCell("ArrowRight", 0, 20, 7)).toBe(1);
  expect(nextCell("ArrowDown", 3, 20, 7)).toBe(10);
  expect(nextCell("ArrowUp", 10, 20, 7)).toBe(3);
  expect(nextCell("ArrowUp", 3, 20, 7)).toBe(3);
  expect(nextCell("ArrowDown", 15, 20, 7)).toBe(15);
  expect(nextCell("ArrowLeft", 0, 20, 7)).toBe(0);
  expect(nextCell("End", 4, 20, 7)).toBe(19);
  expect(nextCell("Home", 4, 20, 7)).toBe(0);
  expect(nextCell("a", 4, 20, 7)).toBeNull();
});
