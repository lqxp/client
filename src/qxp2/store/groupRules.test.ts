import { describe, expect, test } from "bun:test";
import { canModerate, choiceBits, choiceIndices, groupNameProblem, isGroupLink, pollDraftProblem, powersOf, rolesFor } from "./groupRules";

describe("group powers", () => {
  test("follow the core's default rights per role and kind", () => {
    expect(powersOf({ kind: "classic" })).toEqual({ invite: true, managePolicy: false, manageRoles: false, moderate: false, mentionEveryone: false });
    expect(powersOf({ kind: "community" }).invite).toBe(false);
    expect(powersOf({ kind: "community", ownRole: "moderator" })).toEqual({ invite: false, managePolicy: false, manageRoles: false, moderate: true, mentionEveryone: false });
    expect(powersOf({ kind: "community", ownRole: "admin" })).toEqual({ invite: true, managePolicy: true, manageRoles: false, moderate: true, mentionEveryone: true });
    expect(powersOf({ kind: "classic", ownRole: "owner" }).manageRoles).toBe(true);
  });

  test("only the owner removes a role holder, nobody removes themselves", () => {
    const admin = { kind: "community", ownRole: "admin" } as const;
    expect(canModerate(admin, { me: false })).toBe(true);
    expect(canModerate(admin, { me: false, role: "moderator" })).toBe(false);
    expect(canModerate({ kind: "community", ownRole: "owner" }, { me: false, role: "admin" })).toBe(true);
    expect(canModerate({ kind: "community", ownRole: "owner" }, { me: true, role: "owner" })).toBe(false);
    expect(canModerate({ kind: "classic" }, { me: false })).toBe(false);
  });

  test("moderators exist only in communities", () => {
    expect(rolesFor("classic")).toEqual(["admin"]);
    expect(rolesFor("community")).toEqual(["admin", "moderator"]);
  });
});

describe("group inputs", () => {
  test("a name is 1 to 64 bytes once trimmed", () => {
    expect(groupNameProblem("  ")).toBe("empty");
    expect(groupNameProblem("é".repeat(33))).toBe("tooLong");
    expect(groupNameProblem(" Hikers ")).toBeNull();
  });

  test("a group link carries group= and a 32-byte secret, nothing else matches", () => {
    const secret = "A".repeat(43);
    expect(isGroupLink(`https://chat.example/#/join?invite=group=${secret}`)).toBe(true);
    expect(isGroupLink(`https://chat.example/#/join?invite=${secret}`)).toBe(false);
    expect(isGroupLink(`https://chat.example/#/join?invite=group=${secret}A`)).toBe(false);
    expect(isGroupLink("group=" + secret)).toBe(false);
  });

  test("a poll needs a question and 2 to 10 distinct answers within the core's bounds", () => {
    expect(pollDraftProblem({ question: " ", options: ["a", "b"], multi: false })).toBe("question");
    expect(pollDraftProblem({ question: "q", options: ["a"], multi: false })).toBe("options");
    expect(pollDraftProblem({ question: "q", options: ["a", "A"], multi: false })).toBe("duplicate");
    expect(pollDraftProblem({ question: "q", options: ["a", "x".repeat(101)], multi: false })).toBe("tooLong");
    expect(pollDraftProblem({ question: "q", options: ["a", "b"], multi: true })).toBeNull();
  });

  test("choices round-trip through the bit set", () => {
    expect(choiceBits([0, 3])).toBe(9);
    expect(choiceIndices(9)).toEqual([0, 3]);
    expect(choiceIndices(choiceBits([]))).toEqual([]);
  });
});
