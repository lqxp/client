// Run: bun test src/features/rooms/adminLog.test.ts
import { describe, expect, test } from "bun:test";
import { contactKeyId } from "@/qxp2/decode";
import { logLine } from "./adminLog";

const bob = contactKeyId("B".repeat(43));
const nameOf = (m: string) => (m === bob ? "Bob" : "?");
const role = (r: string | undefined) => r ?? "member";

describe("admin log lines", () => {
  test("each action names its actor and target", () => {
    expect(logLine({ removed: { member: bob } }, "Ann", nameOf, role)).toEqual({ key: "groups.log.removed", params: { by: "Ann", name: "Bob" } });
    expect(logLine({ roleChanged: { member: bob, role: undefined } }, "Ann", nameOf, role)).toEqual({ key: "groups.log.role", params: { by: "Ann", name: "Bob", role: "member" } });
    expect(logLine("settingsChanged", "Ann", nameOf, role)).toEqual({ key: "groups.log.settingsChanged", params: { by: "Ann" } });
    expect(logLine({ messagesDeleted: { count: 3 } }, "Ann", nameOf, role)).toEqual({ key: "groups.log.deleted", params: { by: "Ann", count: "3" } });
  });
});
