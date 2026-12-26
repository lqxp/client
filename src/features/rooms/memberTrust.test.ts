// "They don't match" in a group: the member's mark goes, and the panel says
// what to do. MemberTrust runs on a bare renderer, VerifyPane is a stand-in.
// Run: bun test src/features/rooms/memberTrust.test.ts
import "../../test-shim";
import "../../test-vue";
import { expect, mock, test } from "bun:test";
import { createRenderer, nextTick } from "vue";
import { contactKeyId, conversationId } from "@/qxp2/decode";

const asked: { op: string; args: unknown }[] = [];
await mock.module("@/qxp2/client", () => ({
  call: (op: string, args: unknown) => {
    asked.push({ op, args });
    return Promise.resolve(op === "groups.memberSafety" ? { digits: "1".repeat(60), words: null } : null);
  },
  errorCode: () => "internal",
  onPush: () => () => undefined,
  onWorkerFailure: () => undefined,
  startWorker: () => false,
  terminateWorker: () => undefined,
  transformWorker: () => null
}));
type Given = Record<string, unknown>;
const given: Record<string, Given> = {};
const standIn = (name: string) => ({ default: { inheritAttrs: false, setup: (_: unknown, { attrs, slots }: { attrs: Given; slots: Record<string, (() => unknown) | undefined> }) => ((given[name] = attrs), () => slots["default"]?.()) } });
await mock.module("@/features/verify/VerifyPane.vue", () => standIn("pane"));

const { createApp } = createRenderer<object, object>({
  insert: () => undefined, remove: () => undefined, patchProp: (_, key, _was, value) => key === "onClick" && (given["row"] = { onClick: value }), createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  setText: () => undefined, setElementText: () => undefined, parentNode: () => ({}), nextSibling: () => null
});
async function raise(name: string, event: string): Promise<void> {
  (given[name]?.[event] as () => void)();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await nextTick();
}

test("words that do not match take a verified member's mark away and leave the advice on screen", async () => {
  const [group, member] = [conversationId("c".repeat(32)), contactKeyId("k".repeat(43))];
  const { default: MemberTrust } = await import("./MemberTrust.vue");
  const { useI18n } = await import("@/composables/useI18n");
  const app = createApp(MemberTrust, { group, member: { member, displayName: "Ana", verified: true } });
  app.provide("i18n", useI18n());
  app.mount({});
  await raise("row", "onClick");
  expect(asked.map((a) => a.op)).toEqual(["groups.memberSafety"]);
  await raise("pane", "onDeny");
  expect(asked[1]).toEqual({ op: "groups.setVerified", args: { account: null, group, member, verified: false } });
  expect(given["pane"]?.["result"]).toBe("saidNo");
  expect(given["pane"]?.["denied"]).toBe(useI18n().t("groupTrust.denied"));
});
