import { describe, expect, test } from "bun:test";
import { FORBIDDEN_FIELDS, loadAdmin } from "./admin";
import { ADMIN_FIXTURE } from "./admin.fixture";
import { decodeWorkerMessage } from "./decode";
import { decodeShown as decodeRequest } from "./testing/requests";

function keys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) for (const v of value) keys(v, out);
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      keys(v, out);
    }
  }
  return out;
}

describe("admin adapter", () => {
  test("the admin view has no field that could name a user", () => {
    const found = keys(ADMIN_FIXTURE).filter((k) => FORBIDDEN_FIELDS.some((f) => k.toLowerCase().includes(f.toLowerCase())));
    expect(found).toEqual([]);
  });
  test("no admin client in this build: nothing is loaded", async () => {
    expect(await loadAdmin()).toBeNull();
  });
  test("admin requests cross to the worker bounded, and only badge ids come back (D-220)", () => {
    expect(decodeRequest({ id: 1, op: "admin.grant", login: "dave", badge: "early" })).toEqual({ id: 1, op: "admin.grant", login: "dave", badge: "early" });
    expect(decodeRequest({ id: 2, op: "admin.connect", url: "http://127.0.0.1:8092", key: "k".repeat(65) })).toBeNull();
    expect(decodeRequest({ id: 3, op: "admin.revoke", login: "dave" })).toBeNull();
    expect(decodeWorkerMessage({ id: 4, op: "admin.accountBadges", ok: true, result: ["early"] })).toEqual({ id: 4, op: "admin.accountBadges", ok: true, result: ["early"] });
    expect(decodeWorkerMessage({ id: 5, op: "admin.accountBadges", ok: true, result: ["Not A Badge"] })).toBeNull();
    expect(decodeWorkerMessage({ id: 6, op: "admin.grant", ok: false, error: { code: "unauthorized" } })).toEqual({ id: 6, op: "admin.grant", ok: false, error: { code: "unauthorized" } });
  });
});
