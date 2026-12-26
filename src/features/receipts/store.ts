import { call } from "@/qxp2/client";
import { conversationId, messageId } from "@/qxp2/decode";
import type { MessageInfo } from "@/qxp2/protocol";
import { shownAccount } from "@/qxp2/store/shown";

/** Sent, delivered and read times of one of our messages; the times are arrivals on this device. */
export function messageInfo(conversation: string, message: string, account = shownAccount()): Promise<MessageInfo> {
  return call("conversations.messageInfo", { account, contact: conversationId(conversation), message: messageId(message) });
}
