// Run: bun test src/features/devportal/types.test.ts
import { expect, test } from "bun:test";
import { inviteLink, redirectProblem } from "./types";

test("redirect URIs: https, loopback http or a reverse-DNS scheme, exact", () => {
  expect(redirectProblem("https://notes.example/callback")).toBeNull();
  expect(redirectProblem("http://127.0.0.1:8765/callback")).toBeNull();
  expect(redirectProblem("http://[::1]:8765/callback")).toBeNull();
  expect(redirectProblem("example.notes:/callback")).toBeNull();
  expect(redirectProblem("http://localhost:8765/callback")).toBe("http");
  expect(redirectProblem("http://notes.example/callback")).toBe("http");
  expect(redirectProblem("https://*.notes.example/callback")).toBe("wildcard");
  expect(redirectProblem("https://notes.example/callback#x")).toBe("fragment");
  expect(redirectProblem("https://a:b@notes.example/callback")).toBe("userinfo");
  expect(redirectProblem("plume:/callback")).toBe("scheme");
  expect(redirectProblem("javascript:alert(1)")).toBe("scheme");
  expect(redirectProblem("notes.example")).toBe("invalid");
});

test("the bot invite secret, places and permissions are only in the fragment", () => {
  const link = new URL(inviteLink("https://chat.example", "tide", "Vb7Qm2xT9pLr4Zc8", ["group", "ker"], ["read", "send"], "h24", true));
  expect(link.pathname).toBe("/app/");
  expect(link.search).toBe("");
  expect(link.hash).toBe("#/bot/tide?k=Vb7Qm2xT9pLr4Zc8&places=group%2Cker&can=read%2Csend&exp=h24&once=1");
});
