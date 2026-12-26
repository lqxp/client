// Which entries the message menu offers for forward, pin, try now and delete for me.
// Run: bun test src/features/actsActions.test.ts
import { describe, expect, test } from "bun:test";
import { collectFeatures, type FeatureModule, type MessageActionContext } from "./registry";
import { feature as forward } from "./forward/feature";
import { feature as pin } from "./pin/feature";
import { feature as receipts } from "./receipts/feature";
import { feature as deleteforme } from "./deleteforme/feature";
import type { GroupView } from "@/qxp2/protocol";
import type { MessageView } from "./chat/types";

const registry = collectFeatures({ "./forward/feature.ts": forward, "./pin/feature.ts": pin, "./receipts/feature.ts": receipts, "./deleteforme/feature.ts": deleteforme } satisfies Record<string, FeatureModule>);
const offered = (ctx: MessageActionContext) => registry.messageActions.filter((a) => a.available(ctx)).map((a) => a.id);

const text: MessageView = {
  id: "m1", author: { id: "a", displayName: "A", avatarSrc: "", accent: "blue" }, own: false, body: { kind: "text", text: "hi", format: "plain" },
  sentAtMs: Date.now(), status: "received", edited: false, editable: false, deletable: false, reactions: [], replyTo: null, threadReplies: 0
};
const direct = (message: MessageView): MessageActionContext => ({ conversationId: "c", group: null, message });
const group = (ownRole: GroupView["ownRole"], message: MessageView): MessageActionContext => ({ conversationId: "g", group: { kind: "community", ownRole, removed: false } as GroupView, message });

describe("forward", () => {
  test("texts and files can be forwarded; polls, timer lines, deleted and unsupported messages cannot", () => {
    expect(offered(direct(text))).toContain("forward");
    expect(offered(direct({ ...text, body: { kind: "attachment", attachment: { kind: "file", name: "a", size: 1, full: { phase: "remote" }, preview: null } } }))).toContain("forward");
    for (const body of [{ kind: "deleted" }, { kind: "unsupported" }, { kind: "timer", timer: "hour1" }] as const) expect(offered(direct({ ...text, body }))).not.toContain("forward");
  });
});

describe("pin", () => {
  test("one-to-one: pin, or unpin when pinned", () => {
    expect(offered(direct(text))).toContain("pin");
    expect(offered(direct(text))).not.toContain("unpin");
    expect(offered(direct({ ...text, pinned: true }))).toContain("unpin");
    expect(offered(direct({ ...text, pinned: true }))).not.toContain("pin");
  });

  test("a group: only owner, admin and moderator are offered it", () => {
    for (const role of ["owner", "admin", "moderator"] as const) expect(offered(group(role, text))).toContain("pin");
    expect(offered(group(undefined, text))).not.toContain("pin");
    expect(offered(group(undefined, { ...text, pinned: true }))).not.toContain("unpin");
  });

  test("a deleted message cannot be pinned", () => {
    expect(offered(direct({ ...text, body: { kind: "deleted" } }))).not.toContain("pin");
  });
});

describe("try now", () => {
  const sending: MessageView = { ...text, own: true, status: "queued", receipt: { tick: "sending", seenBy: null } };
  test("offered once a message has waited 60 seconds", () => {
    expect(offered(direct({ ...sending, sentAtMs: Date.now() - 61_000 }))).toContain("tryNow");
    expect(offered(direct({ ...sending, sentAtMs: Date.now() - 5_000 }))).not.toContain("tryNow");
    expect(offered(direct({ ...text, own: true, sentAtMs: 0, receipt: { tick: "sent", seenBy: null } }))).not.toContain("tryNow");
  });
});

describe("delete for me", () => {
  test("offered on any message, refused for our own still sending", () => {
    expect(offered(direct(text))).toContain("deleteForMe");
    expect(offered(direct({ ...text, own: true, status: "queued", receipt: { tick: "sending", seenBy: null } }))).not.toContain("deleteForMe");
    expect(offered(direct({ ...text, own: true, receipt: { tick: "read", seenBy: null } }))).toContain("deleteForMe");
  });
});
