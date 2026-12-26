// Linked devices across the worker boundary: well-formed requests and
// results pass; hostile ones (an index past the three codes, a long name,
// a device without an id, a non-boolean answer) are refused.
// Run: bun test src/features/devices/decode.test.ts
import { describe, expect, test } from "bun:test";
import { decodeWorkerMessage } from "@/qxp2/decode";
import { decodeShown as decodeRequest } from "@/qxp2/testing/requests";

const DEVICE = { id: "rLz1zzjUG57Kjp3LCxO-6vjruvvWnnI5Zj-Jl3TL9Qc", name: "Laptop", addedDay: 20420, thisDevice: false };

describe("devices requests and results", () => {
  test("well-formed ones pass", () => {
    expect(decodeRequest({ id: 1, op: "devices.list" })).toEqual({ id: 1, op: "devices.list" });
    expect(decodeRequest({ id: 1, op: "devices.revoke", device: DEVICE.id })).toEqual({ id: 1, op: "devices.revoke", device: DEVICE.id });
    expect(decodeRequest({ id: 1, op: "devices.pairChoose", index: 2 })).toEqual({ id: 1, op: "devices.pairChoose", index: 2 });
    expect(decodeRequest({ id: 1, op: "devices.pairScan", code: "QX-7F3K", name: "Web browser" })).toEqual({ id: 1, op: "devices.pairScan", code: "QX-7F3K", name: "Web browser" });
    expect(decodeWorkerMessage({ id: 1, op: "devices.list", ok: true, result: [DEVICE] })).toEqual({ id: 1, op: "devices.list", ok: true, result: [DEVICE] });
    expect(decodeWorkerMessage({ id: 1, op: "devices.pairCodes", ok: true, result: null })).toEqual({ id: 1, op: "devices.pairCodes", ok: true, result: null });
    expect(decodeWorkerMessage({ id: 1, op: "devices.pairCodes", ok: true, result: ["1", "2", "3"] })).toEqual({ id: 1, op: "devices.pairCodes", ok: true, result: ["1", "2", "3"] });
    expect(decodeWorkerMessage({ id: 1, op: "devices.pairFinish", ok: true, result: false })).toEqual({ id: 1, op: "devices.pairFinish", ok: true, result: false });
  });

  test("hostile ones are refused", () => {
    expect(decodeRequest({ id: 1, op: "devices.pairChoose", index: 3 })).toBeNull();
    expect(decodeRequest({ id: 1, op: "devices.pairChoose", index: -1 })).toBeNull();
    expect(decodeRequest({ id: 1, op: "devices.pairStart", name: "x".repeat(65) })).toBeNull();
    expect(decodeRequest({ id: 1, op: "devices.revoke" })).toBeNull();
    for (const result of [[{ ...DEVICE, id: 1 }], [{ name: "Laptop", addedDay: 1, thisDevice: false }], "Laptop", [{ ...DEVICE, thisDevice: "yes" }]]) {
      expect(decodeWorkerMessage({ id: 1, op: "devices.list", ok: true, result })).toBeNull();
    }
    expect(decodeWorkerMessage({ id: 1, op: "devices.pairCodes", ok: true, result: ["1", "2", "3", "4"] })).toBeNull();
    expect(decodeWorkerMessage({ id: 1, op: "devices.pairJoined", ok: true, result: "true" })).toBeNull();
    expect(decodeWorkerMessage({ id: 1, op: "devices.pairChoose", ok: true, result: 0 })).toBeNull();
  });
});

describe("imported history across the worker boundary", () => {
  const CONTACT = "AAAAAAAAAAAAAAAAAAAAAA";
  const VIEW = { source: "Pixel phone", count: 12, untilMs: 1764460800000 };

  test("well-formed ones pass", () => {
    expect(decodeRequest({ id: 1, op: "devices.imported", contact: CONTACT })).toEqual({ id: 1, op: "devices.imported", contact: CONTACT });
    expect(decodeWorkerMessage({ id: 1, op: "devices.imported", ok: true, result: VIEW })).toEqual({ id: 1, op: "devices.imported", ok: true, result: VIEW });
    expect(decodeWorkerMessage({ id: 1, op: "devices.imported", ok: true, result: null })).toEqual({ id: 1, op: "devices.imported", ok: true, result: null });
  });

  test("hostile ones are refused", () => {
    expect(decodeRequest({ id: 1, op: "devices.imported" })).toBeNull();
    expect(decodeRequest({ id: 1, op: "devices.imported", contact: "not an id" })).toBeNull();
    for (const result of [{ ...VIEW, source: 7 }, { ...VIEW, source: "x".repeat(257) }, { ...VIEW, count: -1 }, { ...VIEW, untilMs: 1.5 }, { source: "Pixel phone" }, "Pixel phone"]) {
      expect(decodeWorkerMessage({ id: 1, op: "devices.imported", ok: true, result })).toBeNull();
    }
  });
});
