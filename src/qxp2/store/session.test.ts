// Persistent core contact state rebuilds the security notice after a reload.
// Run: bun test src/qxp2/store/session.test.ts
import "../../test-shim";
import { expect, mock, test } from "bun:test";
import { conversationId } from "../decode";
import type { Snapshot } from "../protocol";

// No worker in this test: the page side of the client is replaced by inert functions.
mock.module("@/qxp2/client", () => ({
  call: () => Promise.reject(new Error("no worker in this test")),
  errorCode: () => "internal",
  onPush: () => () => {},
  onWorkerFailure: () => {},
  startWorker: () => false
}));

const { session } = await import("./session");

const conversation = conversationId("c_1-AZ");
const contact = (keyChanged: boolean, verified = false) => ({
  conversation,
  displayName: "Alice",
  verified,
  blocked: false,
  keyChanged,
  keyChangedMs: keyChanged ? 1_700_000_000_000 : undefined,
  checkFailed: false,
  state: "active" as const,
  createdMs: 1
});

test("a contact key-change alert comes back from the core snapshot", () => {
  const base = session.state.snapshot as Snapshot;
  session.setSnapshot({ ...base, loggedIn: true, contacts: [contact(true)] });
  const restored = session.state.keyChanges.find((change) => change.conversation === conversation);
  expect(restored?.by).toBe("peer");
  expect(restored?.noticeHidden).toBe(false);
  expect(restored?.atMs).toBe(1_700_000_000_000);

  // Our own key change does not take its place.
  session.noteKeyChange(conversation, "me");
  expect(session.state.keyChanges.find((change) => change.conversation === conversation)).toEqual(restored);

  session.setSnapshot({ ...base, loggedIn: true, contacts: [contact(true)] });
  expect(session.state.keyChanges.find((change) => change.conversation === conversation)?.atMs).toBe(restored?.atMs);

  session.setSnapshot({ ...base, loggedIn: true, contacts: [contact(false, true)] });
  expect(session.state.keyChanges.some((change) => change.conversation === conversation)).toBe(false);
});

test("a notice put aside is not shown again by the next snapshot", () => {
  const base = session.state.snapshot as Snapshot;
  session.setSnapshot({ ...base, loggedIn: true, contacts: [contact(true)] });
  session.hideKeyChangeNotice(conversation);
  session.setSnapshot({ ...base, loggedIn: true, contacts: [contact(true)] });
  expect(session.state.keyChanges.find((change) => change.conversation === conversation)?.noticeHidden).toBe(true);
  session.setSnapshot({ ...base, loggedIn: true, contacts: [] });
});
