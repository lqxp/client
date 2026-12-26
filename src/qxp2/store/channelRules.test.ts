import { describe, expect, test } from "bun:test";
import { byteLength, isChannelLink, moderatorIdOf } from "./channelRules";

const ID = "A".repeat(43);

describe("channel rules", () => {
  test("a channel link names a 43 character id in its fragment", () => {
    expect(isChannelLink(`https://qx.example/ch/#channel=${ID}`)).toBe(true);
    expect(isChannelLink(`  https://qx.example/ch/#channel=${ID}\n`)).toBe(true);
    expect(isChannelLink(`https://qx.example/ch/#channel=${ID}x`)).toBe(false);
    expect(isChannelLink("https://qx.example/ch/#channel=short")).toBe(false);
    expect(isChannelLink(`https://qx.example/#/join?invite=group=${ID}`)).toBe(false);
    expect(isChannelLink("")).toBe(false);
  });

  test("byte length counts UTF-8 bytes", () => {
    expect(byteLength("abc")).toBe(3);
    expect(byteLength("é")).toBe(2);
  });

  test("the moderator id is the SHA-256 of the key, base64url", async () => {
    // SHA-256 of one zero byte, "AA" in base64url.
    expect(await moderatorIdOf("AA")).toBe("bjQLnP-zepicpUTmu3gKLHiQHT-zNzh2hRGjBhevoB0");
  });
});
