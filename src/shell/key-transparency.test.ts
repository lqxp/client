// Contact-key changes and the household devices as the page keeps and shows them.
// Run: bun test src/shell/key-transparency.test.ts
import "../test-shim";
import { parseHtml, renderComponent, textOf } from "../test-vue";
import { describe, expect, test } from "bun:test";
import { conversationId } from "@/qxp2/decode";
import { deviceStatus, earliestExpiry, type HouseholdDevice } from "@/qxp2/household";
import { withCoreKeyChanges, withKeyChange, withNoticeHidden, withoutKeyChange } from "@/qxp2/store/keyChanges";

const BOB = conversationId("c1");
const CAROL = conversationId("c2");

describe("contact key changes", () => {
  test("one entry per conversation, the latest kind wins and shows its notice again", () => {
    let changes = withKeyChange([], BOB, "me", 1);
    changes = withNoticeHidden(changes, BOB);
    expect(changes).toEqual([{ conversation: BOB, by: "me", noticeHidden: true, atMs: 1 }]);
    changes = withKeyChange(withKeyChange(changes, CAROL, "peer", 1), BOB, "peer", 2);
    expect(changes).toEqual([
      { conversation: BOB, by: "peer", noticeHidden: false, atMs: 2 },
      { conversation: CAROL, by: "peer", noticeHidden: false, atMs: 1 }
    ]);
  });

  test("our own change never hides the contact's: its warning stays until it is compared again", () => {
    const theirs = withKeyChange([], BOB, "peer", 1);
    expect(withKeyChange(theirs, BOB, "me", 2)).toEqual(theirs);
    // Ours came first, and the core's mark says the contact's changed too.
    const ours = withKeyChange([], BOB, "me", 1);
    const marked = { conversation: BOB, displayName: "Bob", verified: false, blocked: false, keyChanged: true, keyChangedMs: 2, checkFailed: false, state: "active" as const, createdMs: 1 };
    expect(withCoreKeyChanges(ours, [marked])).toEqual([{ conversation: BOB, by: "peer", noticeHidden: false, atMs: 2 }]);
    expect(withCoreKeyChanges(ours, [{ ...marked, keyChanged: false }])).toEqual(ours);
  });

  test("after a reload the change has the time the core noted, never the reload's; unknown, it comes after the last message", () => {
    const marked = { conversation: BOB, displayName: "Bob", verified: false, blocked: false, keyChanged: true, keyChangedMs: 1_700_000_000_000, checkFailed: false, state: "active" as const, createdMs: 1 };
    expect(withCoreKeyChanges([], [marked])[0]?.atMs).toBe(1_700_000_000_000);
    expect(withCoreKeyChanges([], [{ ...marked, keyChangedMs: undefined }])[0]?.atMs).toBe(Infinity);
  });

  test("hiding the notice keeps the change; verifying again removes it", () => {
    const changes = withKeyChange(withKeyChange([], BOB, "peer", 1), CAROL, "peer", 1);
    expect(withNoticeHidden(changes, BOB).find((c) => c.conversation === BOB)?.noticeHidden).toBe(true);
    expect(withoutKeyChange(changes, BOB)).toEqual([{ conversation: CAROL, by: "peer", noticeHidden: false, atMs: 1 }]);
  });
});

const DAY = 20_400;

function device(over: Partial<HouseholdDevice>): HouseholdDevice {
  return { id: "d1", role: "ordinary", current: false, certificates: [], ...over };
}

describe("household devices", () => {
  test("a device shows its most urgent certificate", () => {
    const cert = (status: "valid" | "expiring" | "expired" | "unknown", expiresDay = DAY) => ({ conversation: BOB, status, expiresDay });
    expect(deviceStatus(device({}))).toBeNull();
    expect(deviceStatus(device({ certificates: [cert("valid"), cert("expiring")] }))).toBe("expiring");
    expect(deviceStatus(device({ certificates: [cert("expired"), cert("valid")] }))).toBe("expired");
    expect(deviceStatus(device({ certificates: [cert("valid"), cert("unknown"), cert("expired")] }))).toBe("unknown");
    expect(earliestExpiry(device({}))).toBeNull();
    expect(earliestExpiry(device({ certificates: [cert("valid", DAY + 30), cert("valid", DAY)] }))?.toISOString().slice(0, 10)).toBe("2025-11-08");
  });

  test("the list shows each device with its status; without the core's list only this browser", async () => {
    const { default: HouseholdDevices } = await import("./HouseholdDevices.vue");
    const devices: HouseholdDevice[] = [
      device({ id: "a", role: "authority", current: true, certificates: [{ conversation: BOB, status: "valid", expiresDay: DAY }] }),
      device({ id: "b", certificates: [{ conversation: BOB, status: "unknown", expiresDay: DAY }, { conversation: CAROL, status: "valid", expiresDay: DAY }] })
    ];
    const html = await renderComponent(HouseholdDevices, { devices });
    const statuses = (await parseHtml(html, "[data-device-status]")).map((e) => e.attrs.find(([k]) => k === "data-device-status")?.[1]);
    expect(statuses).toEqual(["valid", "unknown"]);
    const text = await textOf(html);
    expect(text).toContain("This browser");
    expect(text).toContain("2 conversations");
    expect(text).toContain("Not issued by you");
    expect(text).not.toContain("cannot list");

    const none = await textOf(await renderComponent(HouseholdDevices, { devices: null }));
    expect(none).toContain("This browser");
    expect(none).toContain("cannot list your other devices");
  });
});
