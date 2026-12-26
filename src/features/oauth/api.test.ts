// Run: bun test src/features/oauth/api.test.ts
import { describe, expect, test } from "bun:test";
import { authorizeErrorOf, decodeAuthRequest, decodeGrants, decodeRedirect, decodeRevoked, requestIdOf } from "./api";

const REQUEST = { client_id: "c_7Hq2", client_name: "Plume Notes", redirect_host: "notes.example", scopes: ["openid", "profile"], expires_in: 600 };

describe("oauth decoders", () => {
  test("a request without openid, or with a host that carries a path, is refused", () => {
    expect(decodeAuthRequest(REQUEST).scopes).toEqual(["openid", "profile"]);
    expect(() => decodeAuthRequest({ ...REQUEST, scopes: ["profile"] })).toThrow();
    expect(() => decodeAuthRequest({ ...REQUEST, scopes: ["openid", "contacts"] })).toThrow();
    expect(() => decodeAuthRequest({ ...REQUEST, redirect_host: "evil.example/notes.example" })).toThrow();
    expect(() => decodeAuthRequest({ ...REQUEST, redirect_host: "user@notes.example" })).toThrow();
    expect(() => decodeAuthRequest({ ...REQUEST, redirect_host: "notes.example:8443" })).toThrow();
  });

  test("the browser only goes back to https on the host the person saw", () => {
    const request = decodeAuthRequest(REQUEST);
    expect(decodeRedirect({ redirect_to: "https://notes.example/cb?code=x" }, request).host).toBe("notes.example");
    const loopback = decodeAuthRequest({ ...REQUEST, redirect_host: "127.0.0.1" });
    expect(decodeRedirect({ redirect_to: "http://127.0.0.1:51234/cb?code=x" }, loopback).port).toBe("51234");
    expect(() => decodeRedirect({ redirect_to: "http://127.0.0.2/cb" }, loopback)).toThrow();
    const app = decodeAuthRequest({ ...REQUEST, redirect_host: "com.example.notes" });
    expect(decodeRedirect({ redirect_to: "com.example.notes:/cb?code=x" }, app).protocol).toBe("com.example.notes:");
    expect(() => decodeRedirect({ redirect_to: "com.example.other:/cb" }, app)).toThrow();
    for (const to of ["http://notes.example/cb", "https://notes.example.evil.example/cb", "https://evil.example/cb", "https://a@notes.example/cb", "javascript:alert(1)"]) {
      expect(() => decodeRedirect({ redirect_to: to }, request)).toThrow();
    }
  });

  test("grants keep only known claims", () => {
    const grant = { grant_id: "g1", client_name: "Plume Notes", claims: ["sub", "name"], created_day: 20_400, last_used_week: 2_914 };
    expect(decodeGrants({ grants: [grant] })[0]?.claims).toEqual(["sub", "name"]);
    expect(() => decodeGrants([grant])).toThrow();
    expect(() => decodeGrants({ grants: [{ ...grant, claims: ["sub", "email"] }] })).toThrow();
    expect(() => decodeGrants({ grants: [{ ...grant, created_day: -1 }] })).toThrow();
    expect(decodeRevoked({ revoked: true })).toBe(true);
    expect(() => decodeRevoked({})).toThrow();
  });

  test("route queries", () => {
    expect(requestIdOf("Zq3_x-9aaaaaaaaaaaaa")).toBe("Zq3_x-9aaaaaaaaaaaaa");
    expect(requestIdOf("short")).toBeNull();
    expect(requestIdOf("a/b/cccccccccccccccc")).toBeNull();
    expect(requestIdOf(["Zq3_x-9aaaaaaaaaaaaa"])).toBeNull();
    expect(authorizeErrorOf("bad_redirect")).toBe("bad_redirect");
    expect(authorizeErrorOf("whatever")).toBe("bad_request");
  });
});
