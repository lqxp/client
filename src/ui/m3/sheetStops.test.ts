// Run: bun test src/ui/m3/sheetStops.test.ts
import { describe, expect, test } from "bun:test";
import { settleStop, sheetStops } from "./sheetStops";

const T = 56;
const F = 125;

describe("sheetStops", () => {
  test("a tall sheet rests at full, half the viewport, or hidden", () => {
    expect(sheetStops(800, 844, true)).toEqual({ full: 0, half: 378, hidden: 800 });
  });

  test("a sheet no taller than half the viewport has no half stop", () => {
    expect(sheetStops(400, 844, true).half).toBeNull();
    expect(sheetStops(800, 844, false).half).toBeNull();
  });
});

describe("settleStop", () => {
  const tall = sheetStops(800, 844, true);
  const short = sheetStops(300, 844, false);

  test("a small move springs back", () => {
    expect(settleStop(tall, "full", 40, 0, T, F)).toBe("full");
    expect(settleStop(tall, "half", 378 + 50, 0, T, F)).toBe("half");
    expect(settleStop(short, "full", 50, 0, T, F)).toBe("full");
  });

  test("past the threshold the next stop wins, either way", () => {
    expect(settleStop(tall, "full", 60, 0, T, F)).toBe("half");
    expect(settleStop(tall, "half", 378 - 60, 0, T, F)).toBe("full");
    expect(settleStop(tall, "half", 378 + 60, 0, T, F)).toBe("hidden");
    expect(settleStop(short, "full", 60, 0, T, F)).toBe("hidden");
  });

  test("a long drag lands on the nearest stop", () => {
    expect(settleStop(tall, "full", 700, 0, T, F)).toBe("hidden");
    expect(settleStop(tall, "full", 400, 0, T, F)).toBe("half");
  });

  test("a fling goes to the next stop in its direction", () => {
    expect(settleStop(tall, "full", 10, 400, T, F)).toBe("half");
    expect(settleStop(tall, "half", 370, -400, T, F)).toBe("full");
    expect(settleStop(tall, "half", 390, 400, T, F)).toBe("hidden");
    expect(settleStop(short, "full", 5, 200, T, F)).toBe("hidden");
  });

  test("a slow release below the fling speed is positional", () => {
    expect(settleStop(tall, "full", 10, 100, T, F)).toBe("full");
  });
});
