// Run: bun test src/features/search/search.test.ts
import "../../test-shim";
import { describe, expect, test } from "bun:test";
import { SEARCH_MAX_OFFSET } from "@/qxp2/protocol";
import { hasMore, SEARCH_AT_ONCE } from "./paging";

describe("paging", () => {
  test("another page exists only after a full one, below the core's bound", () => {
    expect(hasMore(SEARCH_AT_ONCE, SEARCH_AT_ONCE)).toBe(true);
    expect(hasMore(SEARCH_AT_ONCE - 1, SEARCH_AT_ONCE - 1)).toBe(false);
    expect(hasMore(SEARCH_MAX_OFFSET, SEARCH_AT_ONCE)).toBe(false);
    expect(hasMore(SEARCH_MAX_OFFSET - 1, SEARCH_AT_ONCE)).toBe(true);
    expect(SEARCH_MAX_OFFSET).toBe(10_000);
  });
});
