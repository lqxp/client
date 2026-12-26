// Run: bun test src/features/chatlist/pile.test.ts
import { expect, test } from "bun:test";
import { CODE_LENGTH, formatCode } from "./pile";

test("a code takes capitals and its dash while it is typed, pasted or erased", () => {
  expect(["k7mp", "k7mp4", "K7MP-", " k7mp 49tr ", "K7MP-49TRXX", ""].map(formatCode)).toEqual(["K7MP", "K7MP-4", "K7MP", "K7MP-49TR", "K7MP-49TR", ""]);
  expect(formatCode("k7mp49tr")).toHaveLength(CODE_LENGTH);
});
