import { call } from "@/qxp2/client";
import { conversationId, messageId } from "@/qxp2/decode";
import type { ForwardInfo, ForwardedMessage } from "@/qxp2/protocol";
import { shownAccount } from "@/qxp2/store/shown";

/** Whether the message can be forwarded and what it needs; rejects when it cannot (`notFound`, `invalid`). */
export function forwardInfo(message: string, account = shownAccount()): Promise<ForwardInfo> {
  return call("conversations.forwardInfo", { account, message: messageId(message) });
}

/** One copy per target; a file is read from this device's media cache by the worker. */
export function forwardTo(message: string, targets: readonly string[], account = shownAccount()): Promise<ForwardedMessage[]> {
  return call("conversations.forward", { account, message: messageId(message), targets: targets.map((t) => conversationId(t)) });
}
