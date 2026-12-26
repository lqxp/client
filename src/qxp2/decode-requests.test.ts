import { describe, expect, test } from "bun:test";
import { accountId, contactKeyId, conversationId, decodeRequest, inviteId, messageId } from "./decode";
import { ANY_ACCOUNT, SENDS, type AnyAccountOp, type ArgsOf, type AttachmentDraft, type GroupChange, type Op } from "./protocol";
import { decodeShown, EXAMPLES } from "./testing/requests";

const CONTACT = conversationId("contact_1");
const GROUP = conversationId("group_1");
const MESSAGE = messageId("message_1");
const OTHER_MESSAGE = messageId("message_2");
const MEMBER = contactKeyId("k".repeat(43));
const ACCOUNT = accountId("0123456789abcdef0123456789abcdef");
const IMAGE = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

const GROUP_CHANGES: readonly GroupChange[] = [
  { kind: "remove", member: MEMBER },
  { kind: "ban", member: MEMBER },
  { kind: "unban", member: MEMBER },
  { kind: "role", member: MEMBER, role: "moderator" },
  { kind: "role", member: MEMBER, role: null },
  { kind: "mute", member: MEMBER, untilMs: 1_800_000_000_000 },
  { kind: "mute", member: MEMBER, untilMs: null },
  { kind: "decide", request: "request_1", accept: true },
  { kind: "policy", change: { join: "open", locked: false, slowModeSeconds: 5, memberCap: 500, callsEnabled: false, callsAdminsOnly: true } },
  { kind: "timer", timer: "week1" },
  { kind: "delete", targets: [MESSAGE, OTHER_MESSAGE] },
  { kind: "leave" },
  { kind: "revokeLink", invite: inviteId("invite_1") },
  { kind: "description", description: "Weekend hikes" },
  { kind: "image", image: IMAGE },
  { kind: "image", image: null }
];

const DRAFTS: readonly AttachmentDraft[] = [
  { kind: "file", mime: "application/pdf", name: "report.pdf", bytes: new Uint8Array([1, 2, 3]) },
  { kind: "image", mime: "image/webp", name: null, bytes: IMAGE },
  { kind: "voice", bitrate: "kbps24", frames: new Uint8Array([1, 2, 3, 4]), lengths: new Uint8Array([4]), waveform: [0, 64, 128, 255] }
];

describe("worker request round trips", () => {
  test("every Op preserves a request with all its optional fields populated", () => {
    for (const [op, args] of Object.entries(EXAMPLES)) {
      const request = { id: 42, op, ...args };
      expect(decodeShown(request)).toEqual(request);
    }
  });

  test("a request without the account shown is refused, unless `ANY_ACCOUNT` lists it", () => {
    for (const [op, args] of Object.entries(EXAMPLES)) {
      const request = { id: 46, op, ...args, ...(Object.hasOwn(SENDS, op) ? { onScreen: null } : {}) };
      if (Object.hasOwn(ANY_ACCOUNT, op)) {
        expect(decodeRequest(request)).toEqual(request);
        continue;
      }
      for (const account of [undefined, "", "alice", 1, {}]) expect([op, decodeRequest({ ...request, account })]).toEqual([op, null]);
      expect(decodeRequest(request)).toBeNull();
      for (const account of [null, ACCOUNT]) expect(decodeRequest({ ...request, account })).toEqual({ ...request, account });
    }
  });

  test("the types ask for it too: `call` takes no other request without an account", () => {
    // `accounts.switch` names one, but the account to open.
    type Exempt = Exclude<AnyAccountOp, "accounts.switch">;
    type Unnamed = { [K in Op]: "account" extends keyof ArgsOf<K> ? never : K }[Op];
    const same: [Unnamed] extends [Exempt] ? ([Exempt] extends [Unnamed] ? true : false) : false = true;
    expect(same).toBe(true);
  });

  test("a send without the chat on screen is refused, and keeps the one it names", () => {
    for (const [op, args] of Object.entries(EXAMPLES).filter(([name]) => Object.hasOwn(SENDS, name))) {
      const send = { id: 46, op, ...args, account: null };
      expect(decodeRequest(send)).toBeNull();
      for (const onScreen of ["../x", 1]) expect(decodeRequest({ ...send, onScreen })).toBeNull();
      for (const onScreen of ["contact_9", null]) expect(Reflect.get(decodeRequest({ ...send, onScreen }) ?? {}, "onScreen")).toBe(onScreen);
    }
  });

  test("a Saved star accepts only a boolean", () => {
    for (const saved of ["yes", 1, null, undefined]) {
      expect(decodeShown({ id: 45, op: "saved.set", conversation: CONTACT, message: MESSAGE, saved })).toBeNull();
    }
  });

  test("every GroupChange variant preserves its fields", () => {
    for (const change of GROUP_CHANGES) {
      const request = { id: 43, op: "groups.change", group: GROUP, change };
      expect(decodeShown(request)).toEqual(request);
    }
  });

  test("every AttachmentDraft variant preserves its fields", () => {
    for (const draft of DRAFTS) {
      const request = { id: 44, op: "attachments.send", contact: CONTACT, draft };
      expect(decodeShown(request)).toEqual(request);
    }
  });
});
