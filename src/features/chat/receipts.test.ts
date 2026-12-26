// Run: bun test src/features/chat/receipts.test.ts
import { describe, expect, test } from "bun:test";
import { receiptOf } from "./receipts";
import type { DeliveryStatus, MessageView } from "./types";

const ana = { id: "ana", displayName: "Ana", avatarSrc: "", accent: "blue" } as const;

function msg(own: boolean, status: DeliveryStatus, receipt?: MessageView["receipt"]): MessageView {
  return {
    id: "m", author: ana, own, body: { kind: "text", text: "hi", format: "plain" }, sentAtMs: 0, status,
    edited: false, editable: false, deletable: false, reactions: [], replyTo: null, threadReplies: 0, ...(receipt ? { receipt } : {}),
  };
}

describe("receiptOf", () => {
  test("without the core's state it falls back on the delivery status and leaves incoming messages alone", () => {
    expect(receiptOf(msg(true, "queued"))?.tick).toBe("sending");
    expect(receiptOf(msg(true, "sent"))?.tick).toBe("sent");
    expect(receiptOf(msg(true, "included"))?.tick).toBe("sent");
    expect(receiptOf(msg(false, "received"))).toBeNull();
  });

  test("there is no failed tick", () => {
    expect(JSON.stringify(receiptOf(msg(true, "queued")))).not.toContain("failed");
  });

  test("a receipt from the core wins", () => {
    expect(receiptOf(msg(true, "included", { tick: "read", seenBy: [ana] }))).toEqual({ tick: "read", seenBy: [ana] });
  });
});
