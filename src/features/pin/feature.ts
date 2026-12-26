/** Pin: pin and unpin in the message menu. A group offers it to roles that may delete any message; the core decides. */
import { keep } from "@/ui/icons/symbols";
import type { FeatureModule, MessageActionContext } from "@/features/registry";
import { powersOf } from "@/qxp2/store/groupRules";
import { shownAccount } from "@/qxp2/store/shown";

function allowed({ group, message }: MessageActionContext): boolean {
  return message.body.kind !== "deleted" && message.body.kind !== "timer" && (group === null || powersOf(group).moderate);
}

async function change(kind: "pin" | "unpin", { conversationId, message }: MessageActionContext): Promise<void> {
  const account = shownAccount();
  const { pins } = await import("./store");
  await pins[kind](conversationId, message.id, account);
}

export const feature: FeatureModule = {
  id: "pin",
  messageActions: [
    { id: "pin", order: 30, labelKey: "pins.pin", icon: keep, available: (ctx) => allowed(ctx) && ctx.message.pinned !== true, run: (ctx) => change("pin", ctx) },
    { id: "unpin", order: 31, labelKey: "pins.unpin", icon: keep, available: (ctx) => allowed(ctx) && ctx.message.pinned === true, run: (ctx) => change("unpin", ctx) }
  ]
};
