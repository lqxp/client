// The imported line: one after the newest imported message, naming the
// device; none when nothing imported is kept.
// Run: bun test src/features/devices/imported.test.ts
import { describe, expect, test } from "bun:test";
import { importedLine } from "@/features/devices/importedLine";

const t = (key: string, values?: Record<string, string>) => `${key}:${values?.["device"] ?? ""}`;

describe("imported line", () => {
  test("after the newest imported message, with the device's name", () => {
    const [line] = importedLine({ source: "Pixel phone", count: 3, untilMs: 1000 }, t);
    expect(line?.atMs).toBe(1001);
    expect(line?.text).toBe("devices.imported:Pixel phone");
  });

  test("an unnamed device, and nothing kept", () => {
    expect(importedLine({ source: "", count: 1, untilMs: 5 }, t)[0]?.text).toBe("devices.importedUnnamed:");
    expect(importedLine({ source: "Pixel phone", count: 0, untilMs: 5 }, t)).toEqual([]);
    expect(importedLine(null, t)).toEqual([]);
  });
});
