/** The chat list's calls to the core: flags, read from the list, clear history. Each answers with the new snapshot. */
import { call } from "@/qxp2/client";
import { conversations } from "@/qxp2/store/conversations";
import { session } from "@/qxp2/store/session";
import { shownAccount } from "@/qxp2/store/shown";
import type { ChatFlags, ConversationId } from "@/qxp2/protocol";
import { flagsOf } from "./flags";

export const chatFlags = {
  of: (id: string): ChatFlags => flagsOf(session.state.snapshot.chatFlags, id),
  /** Changes some flags of a conversation and keeps the others. */
  async change(id: ConversationId, change: Partial<ChatFlags>, account = shownAccount()): Promise<void> {
    const { nickname, ...rest } = { ...flagsOf(session.state.snapshot.chatFlags, id), ...change };
    session.setSnapshot(await call("chatFlags.set", { account, contact: id, flags: nickname ? { ...rest, nickname } : rest }));
  },
  /** No read receipt leaves: the conversation was not opened. */
  async markRead(id: ConversationId, account = shownAccount()): Promise<void> {
    session.setSnapshot(await call("chatFlags.markRead", { account, contact: id }));
  },
  async clearHistory(id: ConversationId, account = shownAccount()): Promise<void> {
    session.setSnapshot(await call("chatFlags.clearHistory", { account, contact: id }));
    await conversations.reload(id, account);
  },
};
