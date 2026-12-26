// A file goes to the conversation it was picked in, even when another one is
// opened before it leaves.
// Run: bun test src/qxp2/store/sendTarget.test.ts
import "../../test-shim";
import { expect, mock, test } from "bun:test";
import { conversationId } from "../decode";
import type { AttachmentDraft } from "../protocol";

const asked: { op: string; contact: unknown }[] = [];
await mock.module("@/qxp2/client", () => ({
  Qxp2Error: class extends Error {},
  call: (op: string, args: { contact?: unknown }) => {
    asked.push({ op, contact: args.contact });
    return new Promise(() => undefined);
  },
  errorCode: () => "internal",
  onPush: () => () => undefined,
  onWorkerFailure: () => undefined,
  startWorker: () => false,
  terminateWorker: () => undefined,
  transformWorker: () => null
}));

test("a file goes to the conversation it was picked in", async () => {
  const { conversations } = await import("./conversations");
  const alice = conversationId("a".repeat(32));
  const bob = conversationId("b".repeat(32));
  const report: AttachmentDraft = { kind: "file", mime: "application/pdf", name: "report.pdf", bytes: new Uint8Array(1) };
  void conversations.open(bob);
  void conversations.sendAttachment(alice, report);
  expect(asked.filter((a) => a.op === "attachments.send")).toEqual([{ op: "attachments.send", contact: alice }]);
});
