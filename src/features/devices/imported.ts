/**
 * D02 in a conversation: the messages this browser copied from the user's
 * other device when it was linked are among the others, in feed order; one
 * line after the newest of them says where they came from. They expire
 * and take deletions like any other message: the line follows what is
 * still kept (the core's `importedHistory`).
 */
import { ref, watch, type Ref } from "vue";
import { call } from "@/qxp2/client";
import type { ConversationId } from "@/qxp2/protocol";
import { shownAccount } from "@/qxp2/store/shown";
import type { TimelineEvent } from "@/features/chat/types";
import { importedLine, type Translate } from "@/features/devices/importedLine";

/** The imported line of the open conversation, read again whenever its messages change. */
export function useImportedLine(conversation: () => ConversationId | null | undefined, messages: () => number, t: Translate): Ref<TimelineEvent[]> {
  const line = ref<TimelineEvent[]>([]);
  watch(
    [conversation, messages] as const,
    async ([id]) => {
      if (!id) {
        line.value = [];
        return;
      }
      try {
        const view = await call("devices.imported", { account: shownAccount(), contact: id });
        if (conversation() === id) line.value = importedLine(view, t);
      } catch {
        // A conversation not readable now shows no line; the next change asks again.
        line.value = [];
      }
    },
    { immediate: true }
  );
  return line;
}
