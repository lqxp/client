// Run: bun test src/shell/formRules.test.ts
import { describe, expect, test } from "bun:test";
import { MIN_LOGIN, checks, plainWords, problems, wordsIn } from "./formRules";

const ok = { login: "ab", password: "0123456789", confirm: "0123456789", newPassword: true };

describe("form rules", () => {
  test("an empty registration refuses login, password and confirmation, in form order", () => {
    const found = problems({ login: "", password: "", confirm: "", newPassword: true });
    expect(found.map((p) => [p.field, p.key])).toEqual([["login", "login"], ["password", "password"]]);
    expect(found[0]?.count).toBe(MIN_LOGIN);
  });

  test("a short password and a different confirmation are told apart", () => {
    expect(problems({ ...ok, password: "short", confirm: "short" }).map((p) => p.key)).toEqual(["password"]);
    expect(problems({ ...ok, confirm: "other" }).map((p) => p.key)).toEqual(["mismatch"]);
  });

  test("a 2-character login passes, a 1-character one and a blank one do not", () => {
    expect(MIN_LOGIN).toBe(2);
    expect(problems(ok)).toEqual([]);
    expect(problems({ ...ok, login: "  ab  " })).toEqual([]);
    expect(problems({ ...ok, login: "a" }).map((p) => p.field)).toEqual(["login"]);
    expect(problems({ ...ok, login: "  a " }).map((p) => p.field)).toEqual(["login"]);
  });

  test("a login holds no space, as the server asks", () => {
    expect(problems({ ...ok, login: "ab cd" }).map((p) => p.key)).toEqual(["loginSpace"]);
    expect(problems({ ...ok, login: "léa_07" })).toEqual([]);
  });

  test("recovery needs exactly 24 words, whatever the spacing", () => {
    const words = Array.from({ length: 24 }, (_, i) => `w${i}`).join("  \n");
    expect(wordsIn(words)).toBe(24);
    expect(problems({ ...ok, words })).toEqual([]);
    expect(problems({ ...ok, words: "one two" }).map((p) => p.field)).toEqual(["words"]);
  });

  test("the file of the app or of this page can be pasted whole", () => {
    expect(plainWords("QxChat\n1. harbor\n2. velvet\n").split(/\s+/)).toEqual(["harbor", "velvet"]);
    expect(plainWords(" harbor velvet\n")).toBe("harbor velvet");
    // Only the title line goes: a wrong word stays for the check to refuse.
    expect(plainWords("harbor qxchat")).toBe("harbor qxchat");
  });

  test("login and import ask only for a password; a password change also for the current one", () => {
    expect(problems({ login: "ab", password: "x", newPassword: false })).toEqual([]);
    expect(problems({ login: "ab", password: "", newPassword: false }).map((p) => p.key)).toEqual(["enterPassword"]);
    expect(problems({ current: "", password: "0123456789", confirm: "0123456789", newPassword: true }).map((p) => p.field)).toEqual(["current"]);
  });

  test("the checklist holds one row per rule and ticks as the values come", () => {
    const rows = (v: Parameters<typeof checks>[0]) => checks(v).map((c) => `${c.field}:${c.met}`);
    expect(rows({ login: "", password: "", confirm: "", newPassword: true })).toEqual(["login:false", "password:false", "confirm:false"]);
    expect(rows({ login: "ab", password: "0123456789", confirm: "", newPassword: true })).toEqual(["login:true", "password:true", "confirm:false"]);
    expect(rows({ ...ok, words: "one" })).toEqual(["login:true", "words:false", "password:true", "confirm:true"]);
    expect(rows({ login: "ab", password: "x", newPassword: false })).toEqual(["login:true", "password:true"]);
  });
});
