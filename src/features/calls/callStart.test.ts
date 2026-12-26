// What happens between the call button and the call.
// Run: bun test src/features/calls/callStart.test.ts
import "../../test-shim";
import { beforeEach, expect, mock, test } from "bun:test";
import type { ConversationId } from "@/qxp2/protocol";

const asked: { op: string; request: unknown }[] = [];
const snapshot = { loggedIn: true, contacts: [{ conversation: "c-ana" }], groups: [{ conversation: "g" }] };
mock.module("@/qxp2/client", () => ({ errorCode: () => "internal", onPush: () => () => undefined, transformWorker: () => null, call: (op: string, request: unknown) => (asked.push({ op, request }), Promise.resolve(op === "calls.start" ? "call-1" : null)) }));
mock.module("@/qxp2/store/session", () => ({ session: { state: { snapshot }, onEvents: () => () => undefined, onClosing: () => () => undefined } }));
mock.module("@/qxp2/store/groups", () => ({ groups: { state: { detail: {} }, nameOf: () => null } }));
mock.module("./support", () => ({ callSupport: () => "ok" }));

const stored = new Map<string, string>();
Reflect.set(globalThis, "localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) });
const track = { kind: "audio", enabled: true, stop: () => undefined, getSettings: () => ({ deviceId: "mic" }) };
let refused = false;
const media = { getUserMedia: () => (refused ? Promise.reject(new Error("no")) : Promise.resolve({ getTracks: () => [track], getAudioTracks: () => [track], getVideoTracks: () => [] })), enumerateDevices: () => Promise.resolve([]) };
Object.defineProperty(globalThis.navigator, "mediaDevices", { value: media, configurable: true });

const { calls } = await import("./callStore");
const settled = () => new Promise((done) => setTimeout(done, 5));
const ANA = "c-ana" as ConversationId;

beforeEach(() => {
  calls.dismiss();
  asked.length = 0;
  stored.clear();
  refused = false;
});

test("the first voice call tells about the IP address, then starts with nothing between", async () => {
  calls.request(ANA, false);
  expect([calls.state.phase, asked.length]).toEqual(["notice", 0]);
  calls.confirmNotice(true);
  expect(calls.state.phase).toBe("outgoing");
  await settled();
  expect(asked.find((a) => a.op === "calls.start")?.request).toMatchObject({ contact: ANA, media: { audio: true, video: false } });
});

test("a video call, and a voice call to a group, look at themselves before they start", async () => {
  calls.request(ANA, true);
  calls.confirmNotice(true);
  await settled();
  expect(calls.state.phase).toBe("prejoin");
  calls.dismiss();
  calls.request("g" as ConversationId, false);
  await settled();
  expect(calls.state.phase).toBe("prejoin");
  expect(asked.some((a) => a.op.startsWith("calls.start"))).toBe(false);
});

test("a microphone that does not open calls nobody, and says why", async () => {
  refused = true;
  calls.request(ANA, false);
  calls.confirmNotice(false);
  await settled();
  expect([calls.state.phase, calls.state.problem, asked.some((a) => a.op === "calls.start")]).toEqual(["ended", "devices", false]);
});
