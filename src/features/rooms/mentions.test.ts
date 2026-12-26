// Run: bun test src/features/rooms/mentions.test.ts
import { describe, expect, test } from "bun:test";
import { contactKeyId } from "@/qxp2/decode";
import type { GroupMemberView } from "@/qxp2/protocol";
import { insertMention, mentionAt, mentionCandidates, mentionsKept, offersEveryone } from "./mentions";

const people: GroupMemberView[] = ["Ada", "Bob", "Bobby", "Rob", "Zed"].map((name, i) => ({ member: contactKeyId(String(i).repeat(43)), devices: 1, leaves: [i + 1], me: i === 0, displayName: name, verified: false }));
const [ada, bob, bobby] = people;

describe("mentions", () => {
  test("an @ starts a mention only at the start or after a space", () => {
    expect(mentionAt("hi @bo", 6)).toEqual({ start: 3, query: "bo" });
    expect(mentionAt("@", 1)).toEqual({ start: 0, query: "" });
    expect(mentionAt("mail@bo", 7)).toBeNull();
    expect(mentionAt("hi @bo there", 12)).toBeNull();
  });

  test("names starting with the query come first; we and nameless members are never offered", () => {
    expect(mentionCandidates(people, "bo").map((m) => m.displayName)).toEqual(["Bob", "Bobby"]);
    expect(mentionCandidates(people, "ob").map((m) => m.displayName)).toEqual(["Bob", "Bobby", "Rob"]);
    expect(mentionCandidates(people, "ad")).toEqual([]);
    expect(mentionCandidates([{ member: contactKeyId("9".repeat(43)), devices: 1, leaves: [9], me: false, verified: false }], "")).toEqual([]);
  });

  test("@everyone is offered only to roles allowed to use it", () => {
    expect(offersEveryone(false, "", "everyone")).toBe(false);
    expect(offersEveryone(true, "ev", "everyone")).toBe(true);
    expect(offersEveryone(true, "bo", "everyone")).toBe(false);
  });

  test("a picked name replaces the query and the caret goes after it", () => {
    expect(insertMention("hi @bo and", { start: 3, query: "bo" }, "Bobby")).toEqual({ text: "hi @Bobby  and", caret: 10 });
  });

  test("only mentions still in the text are sent, each once", () => {
    if (!ada || !bob || !bobby) throw new Error("fixture");
    expect(mentionsKept("hi @Bob and @Bob", [bob, bob, bobby])).toEqual([bob.member]);
    expect(mentionsKept("hi @Bobby", [bob, bobby])).toEqual([bobby.member]);
    expect(mentionsKept("hi", [ada])).toEqual([]);
  });
});
