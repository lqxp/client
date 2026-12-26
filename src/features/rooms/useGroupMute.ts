/** Until when a conversation is quiet here: read from its settings, changed there. */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { conversations } from "@/qxp2/store/conversations";
import type { ConversationId } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";

export function useGroupMute(id: ConversationId) {
  const { t } = useI18n();
  const saved = ref(0);
  const error = ref("");
  const account = shownAccount();
  async function attempt(act: () => Promise<{ mutedUntilMs?: number }>): Promise<void> {
    error.value = "";
    try {
      saved.value = (await act()).mutedUntilMs ?? 0;
    } catch (err) {
      error.value = errorText(t, errorCode(err));
    }
  }
  return {
    error,
    /** 0 when it is not quiet. */
    until: computed(() => (saved.value > Date.now() ? saved.value : 0)),
    read: () => attempt(() => conversations.settingsOf(id, account)),
    set: (ms: number) =>
      attempt(async () => {
        const { mutedUntilMs: _was, ...kept } = await conversations.settingsOf(id, account);
        return conversations.setSettings(id, ms ? { ...kept, mutedUntilMs: Date.now() + ms } : kept, account);
      })
  };
}
export type GroupMute = ReturnType<typeof useGroupMute>;
