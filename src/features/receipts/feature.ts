/** "Try now": a message still sending after 60 s runs the core's background work at once. */
import { refresh } from "@/ui/icons/symbols";
import type { FeatureModule } from "@/features/registry";
import { conversationId as parseConversationId } from "@/qxp2/decode";
import { shownAccount } from "@/qxp2/store/shown";
import { canSendAgain, notSentFor } from "./notSent";

export const feature: FeatureModule = {
  id: "receipts",
  messageActions: [
    {
      id: "sendAgain",
      order: 39,
      labelKey: "receipts.sendAgain",
      icon: refresh,
      available: ({ message }) => canSendAgain(message),
      run: async ({ conversationId, message }) => {
        const account = shownAccount();
        const [{ forwardTo }, { conversations }] = await Promise.all([import("@/features/forward/store"), import("@/qxp2/store/conversations")]);
        // To its own conversation: the core takes it for the same file tried again, in its place.
        await forwardTo(message.id, [conversationId], account);
        await conversations.reload(parseConversationId(conversationId), account);
      }
    },
    {
      id: "tryNow",
      order: 40,
      labelKey: "receipts.tryNow",
      icon: refresh,
      available: ({ message }) => notSentFor(message, Date.now()) !== null,
      run: async () => {
        const account = shownAccount();
        const { call } = await import("@/qxp2/client");
        await call("maintenance.now", { account });
      }
    }
  ]
};
