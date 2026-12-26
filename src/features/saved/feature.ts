/** Save: star and unstar in the message menu. The mark is only on this
 * device, so any conversation offers it, whatever our role in a group. */
import { star } from "@/ui/icons/symbols";
import type { FeatureModule, MessageActionContext } from "@/features/registry";
import { shownAccount } from "@/qxp2/store/shown";

function starable({ message }: MessageActionContext): boolean {
  return message.body.kind !== "deleted" && message.body.kind !== "timer";
}

async function change(on: boolean, { conversationId, message }: MessageActionContext): Promise<void> {
  const account = shownAccount();
  const { saved } = await import("./store");
  await saved.set(conversationId, message.id, on, account);
}

export const feature: FeatureModule = {
  id: "saved",
  messageActions: [
    { id: "save", order: 32, labelKey: "saved.save", icon: star, available: (ctx) => starable(ctx) && ctx.message.saved !== true, run: (ctx) => change(true, ctx) },
    { id: "unsave", order: 33, labelKey: "saved.unsave", icon: star, available: (ctx) => starable(ctx) && ctx.message.saved === true, run: (ctx) => change(false, ctx) }
  ]
};
