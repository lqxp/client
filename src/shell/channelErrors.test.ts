import { describe, expect, test } from "bun:test";
import en from "@/i18n/en.json";
import { channelErrorText } from "./errors";

const t = (key: string): string => {
  let node: unknown = en;
  for (const part of key.split(".")) node = node !== null && typeof node === "object" ? Reflect.get(node, part) : undefined;
  return typeof node === "string" ? node : key;
};

describe("channel errors", () => {
  test("a spent day of creations says so, other failures keep their words", () => {
    expect(channelErrorText(t, "unavailable", "create")).toBe("You can create two channels a day. Try again tomorrow.");
    expect(channelErrorText(t, "network", "create")).toBe(t("qxp2.errors.network"));
  });

  test("a bad link, key or post is named for what it was", () => {
    expect(channelErrorText(t, "notFound", "follow")).toBe("No channel found for that link.");
    expect(channelErrorText(t, "invalid", "follow")).toBe("That link does not work.");
    expect(channelErrorText(t, "invalid", "addModerator")).toBe("That is not a valid moderator key.");
    expect(channelErrorText(t, "invalid", "post")).toBe("The post was not sent.");
    expect(channelErrorText(t, "unavailable", "follow")).toBe(t("qxp2.errors.unavailable"));
  });
});
