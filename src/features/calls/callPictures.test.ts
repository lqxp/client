// Whose picture a call shows. Only the conversation's own contact, in a 1:1
// call: a group member names itself, so a name never finds a picture.
// Run: bun test src/features/calls/callPictures.test.ts
import "../../test-shim";
import { parseHtml, renderComponent } from "../../test-vue";
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { shallowRef } from "vue";

const PICTURE = "blob:ana";
const state = {} as Record<string, unknown>;
const snapshot = { login: "mia", contacts: [{ conversation: "c-ana", displayName: "Ana Morel", verified: true, keyChanged: false }], groups: [{ conversation: "g", name: "Design team", members: 2 }] };

mock.module("@/qxp2/client", () => ({ errorCode: () => "internal", call: () => Promise.resolve(null), onPush: () => () => undefined }));
mock.module("@/qxp2/store/session", () => ({ session: { state: { snapshot } } }));
mock.module("@/qxp2/store/avatars", () => ({ avatars: { state: { own: "" }, of: (id: string) => (id === "c-ana" ? PICTURE : "") } }));
mock.module("@/qxp2/store/groups", () => ({ groups: { state: { detail: {} }, nameOf: () => null } }));
mock.module("./callStore", () => ({ calls: { state, peerStreams: shallowRef(new Map()), localStream: shallowRef(null), screenPreview: shallowRef(null), noticeHidden: () => true } }));

/** Someone in the call who announced Ana's name. */
const ana = { peer: 1, name: "Ana Morel", verified: true, leaf: 2, refused: false, media: null };

async function pictures(call: Record<string, unknown>): Promise<string[]> {
  Object.assign(state, { phase: "active", conversation: "c-ana", group: false, video: false, microphone: true, camera: false, participants: [ana], ended: null, problem: null, support: "ok", host: null, activeSinceMs: null, presenting: false, screenPicked: false, screenEnded: null, layout: "gallery", pinned: null, selfView: { hidden: false, corner: "bottomEnd" }, network: "good", peerVerified: true }, call);
  const { default: CallPanel } = await import("./CallPanel.vue");
  const html = await renderComponent(CallPanel, {});
  expect(html).toContain("data-call-phase");
  return (await parseHtml(html, "img")).flatMap((img) => img.attrs.filter(([name]) => name === "src").map(([, value]) => value));
}

describe("pictures in a call", () => {
  beforeEach(() => {
    snapshot.contacts[0]!.keyChanged = false;
  });

  test("a 1:1 ring shows the contact's picture", async () => {
    expect(await pictures({ phase: "incoming" })).toContain(PICTURE);
  });

  test("a 1:1 call shows the contact's picture on its tile", async () => {
    expect(await pictures({})).toContain(PICTURE);
  });

  test("someone announcing a contact's name in a group does not get its picture", async () => {
    expect(await pictures({ conversation: "g", group: true })).toEqual([]);
    expect(await pictures({ conversation: "g", group: true, phase: "incoming" })).toEqual([]);
    // Even a group whose identifier the picture store knew would show none.
    expect(await pictures({ group: true })).toEqual([]);
  });

  test("an announcement that did not verify, or a changed key, gets no picture", async () => {
    expect(await pictures({ participants: [{ ...ana, verified: false, refused: true }] })).toEqual([]);
    snapshot.contacts[0]!.keyChanged = true;
    expect(await pictures({})).toEqual([]);
  });
});
