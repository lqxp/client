/** The pile of an empty chats list, one state each, for the screenshot harness. Development only. */
import type { PileActions, PileSheet } from "@/features/chatlist/pile";
import { Qxp2Error } from "@/qxp2/client";

export interface PileFixture {
  readonly actions: PileActions;
  readonly start: PileSheet;
  readonly online: boolean;
}

const LINK = "https://qxchat.example/#/join?invite=Zk3vPq8sTn5yBc1xLw7eRj4uMg9hAd2f";

export function pileFixture(start: PileSheet = "qr", online = true): PileFixture {
  return {
    start,
    online,
    actions: {
      invite: () => (online ? Promise.resolve(LINK) : Promise.reject(new Qxp2Error("network"))),
      makeCode: () => Promise.resolve({ code: "8QXT-3M7C", expiresAtMs: Date.now() + 581_000 }),
      useCode: () => Promise.reject(new Qxp2Error("notFound")),
      join: () => Promise.resolve("notALink"),
    },
  };
}
