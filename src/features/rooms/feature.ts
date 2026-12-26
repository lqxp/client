/**
 * Groups in the chat UI: the poll entry of the tray, closing a poll and a
 * moderator's delete in the message menu, each offered only in a group and
 * only to who may (the core checks again). The store loads on use, so this
 * module stays free of the worker.
 */
import { barChart, close, deleteSymbol } from "@/ui/icons/symbols";
import type { FeatureModule } from "@/features/registry";
import { powersOf } from "@/qxp2/store/groupRules";
import { shownAccount } from "@/qxp2/store/shown";
import { conversationId, messageId } from "@/qxp2/decode";
import { emptyPoll, workOf } from "@/features/chat/chatWork";

export const feature: FeatureModule = {
  id: "rooms",
  composerTray: [
    {
      id: "poll",
      order: 10,
      labelKey: "composer.tray.poll",
      icon: barChart,
      available: ({ group }) => group !== null && !group.removed,
      run: ({ conversationId: id }) => {
        workOf(id).poll = emptyPoll();
      }
    }
  ],
  messageActions: [
    {
      id: "closePoll",
      order: 50,
      labelKey: "groups.poll.close",
      icon: close,
      available: ({ group, message }) => group !== null && message.body.kind === "poll" && message.body.poll.canClose,
      run: async ({ conversationId: id, message }) => {
        const account = shownAccount();
        const { groups } = await import("@/qxp2/store/groups");
        await groups.closePoll(conversationId(id), messageId(message.id), account);
      }
    },
    {
      id: "moderatorDelete",
      order: 90,
      labelKey: "groups.moderation.delete",
      icon: deleteSymbol,
      available: ({ group, message }) => group !== null && powersOf(group).moderate && message.body.kind !== "deleted",
      run: ({ conversationId: id, message }) => {
        workOf(id).moderating = message.id;
      }
    }
  ]
};
