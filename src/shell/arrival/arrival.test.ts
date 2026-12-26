// Run: bun test src/shell/arrival/arrival.test.ts
import { expect, test } from "bun:test";
import { inviteBytes, readSignupInvite } from "@/shell/signupInvite";
import { isAtName } from "./atName";

test("a public name: 3 characters, letters, digits, _ and ., a letter or digit at both ends, never two signs in a row", () => {
  for (const name of ["abc", "lea.m", "a_1", "Lea_07.x"]) expect([name, isAtName(name)]).toEqual([name, true]);
  for (const name of ["", "a", "ab", ".a", "a.", "_ab", "a..b", "a._b", "a b", "léa", "a-b"]) expect([name, isAtName(name)]).toEqual([name, false]);
});

test("an invitation: the link, a message around it or the token alone; nothing else passes", () => {
  const token = `${"Ab-_".repeat(10)}xyA`;
  for (const text of [token, ` ${token}\n`, `https://chat.example/app/signup#${token}`, `Join me: https://a.example/app/signup/#${token}. Bye`]) expect(readSignupInvite(text)).toBe(token);
  for (const text of ["", token.slice(1), `${token}A`, `${token.slice(0, 42)}B`, `https://a.example/app/signup#${token}A`, `https://a.example/app/#/join?invite=${token}`, `hello ${token}`]) expect([text, readSignupInvite(text)]).toEqual([text, ""]);
  expect(inviteBytes(token)).toEqual(new Uint8Array(Buffer.from(token, "base64url")));
  expect(inviteBytes("")).toBeNull();
});
