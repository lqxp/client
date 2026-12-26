/** Delete for me: this device only, behind an undo snackbar; refused while our own message is still sending. */
import { deleteSymbol } from "@/ui/icons/symbols";
import type { FeatureModule } from "@/features/registry";
import { shownAccount } from "@/qxp2/store/shown";

export const feature: FeatureModule = {
  id: "deleteforme",
  messageActions: [
    {
      id: "deleteForMe",
      order: 80,
      labelKey: "deleteLocal.action",
      icon: deleteSymbol,
      available: ({ message }) => message.body.kind !== "timer" && !(message.own && message.receipt?.tick === "sending" && (!message.notSent || message.notSent === "edit" || message.notSent === "delete")),
      run: async ({ conversationId, message }) => {
        const account = shownAccount();
        const { pending } = await import("./store");
        // Another account came on screen while the store loaded: nothing of this one is pending there.
        if (account === shownAccount()) pending.start(conversationId, message.id);
      }
    }
  ]
};
