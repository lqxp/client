import { expect, test } from "bun:test";
import type { ConversationSummary } from "@/features/chat/types";
import { friendsOf } from "./friends";

const row = (title: string, kind: ConversationSummary["kind"] = "direct") => ({ id: title, title, kind }) as ConversationSummary;
const ROWS = [row("Zoé"), row("Élise"), row("LAN", "group"), row("adam")];

test("people come by name, whatever the accents and capitals, without the groups", () => {
  expect(friendsOf(ROWS, "", "fr").map((c) => c.title)).toEqual(["adam", "Élise", "Zoé"]);
});

test("the search keeps the names that hold the words typed", () => {
  expect(friendsOf(ROWS, " éL", "fr").map((c) => c.title)).toEqual(["Élise"]);
});

test("verified between friends is the shield everywhere, never a check", async () => {
  for (const file of ["PeopleList.vue", "../../shell/settings/PrivacyPage.vue"]) {
    const source = await Bun.file(new URL(file, import.meta.url).pathname).text();
    const signs = [...source.matchAll(/c\.verified[^\n]*?:icon="(\w+)"/g)].map((m) => m[1]);
    expect([file, signs]).toEqual([file, ["verifiedUser"]]);
  }
});
