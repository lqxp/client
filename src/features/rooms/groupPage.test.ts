// The lines of a group's page and its questions. Run: bun test src/features/rooms/groupPage.test.ts
import { describe, expect, test } from "bun:test";
import en from "@/i18n/en.json";
import es from "@/i18n/es.json";
import fr from "@/i18n/fr.json";
import pl from "@/i18n/pl.json";
import ru from "@/i18n/ru.json";
import { questionParts, subjectAfter, subjectsFor } from "./groupPage";

describe("the lines of a group's page", () => {
  const all = ["group", "members", "requests", "invite", "rights", "messages", "notifications", "media", "leave"] as const;
  const plain = ["group", "members", "notifications", "media", "leave"];

  test("who runs the group has them all, Requests only while somebody waits", () => {
    for (const ownRole of ["owner", "admin"] as const) {
      expect(subjectsFor({ kind: "community", ownRole, removed: false }, 2)).toEqual([...all]);
      expect(subjectsFor({ kind: "community", ownRole, removed: false }, 0)).toEqual(all.filter((s) => s !== "requests"));
    }
  });

  test("a moderator and a plain member have no line they could not use; a small group lets everybody invite", () => {
    expect(subjectsFor({ kind: "community", ownRole: "moderator", removed: false }, 2)).toEqual(plain);
    expect(subjectsFor({ kind: "community", removed: false }, 2)).toEqual(plain);
    expect(subjectsFor({ kind: "classic", removed: false }, 0)).toEqual(["group", "members", "invite", "notifications", "media", "leave"]);
  });

  test("out of the group, only what is left to read", () => {
    expect(subjectsFor({ kind: "community", ownRole: "owner", removed: true }, 2)).toEqual(["group", "members", "media"]);
  });

  test("the last request answered, the page goes to the members", () => {
    expect(subjectAfter("requests", ["group", "members"])).toBe("members");
    expect(subjectAfter("group", ["group", "members"])).toBe("group");
    expect(subjectAfter(null, ["group"])).toBeNull();
  });
});

test("each question splits into a title and what follows, in every language, whatever the name holds", () => {
  for (const { groups } of [en, es, fr, pl, ru]) {
    for (const text of [groups.member.removeConfirm, groups.member.banConfirm, groups.leave.confirm]) {
      const { title, body } = questionParts((name) => text.replaceAll("{name}", name), "Who? Me");
      expect(title.endsWith("?")).toBe(true);
      expect(title.includes("Who? Me")).toBe(text.split("?")[0]!.includes("{name}"));
      expect(body.length).toBeGreaterThan(20);
      expect(body.endsWith(".")).toBe(true);
    }
  }
});
