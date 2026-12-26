// Runtime configuration loading: JSON fetched next to the bundle, validated,
// never executed; failures keep safe defaults and are reported.
// Run: bun test src/config/runtime.test.ts
import "../test-shim";
import "./runtime-test-dom";
import { afterEach, describe, expect, test } from "bun:test";

// Loaded after the DOM stub (static imports of CommonJS `vue` would run first).
const {
  appRuntimeConfig,
  initializeRuntimeConfig,
  localRuntimeConfigUrl,
  runtimeConfigStatus
} = await import("./runtime");

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("runtime config loading", () => {
  test("resolves runtime-config.json against the bundle base, not the route", () => {
    expect(localRuntimeConfigUrl("/app/", "https://chat.example/app/chat/room-1")).toBe(
      "https://chat.example/app/runtime-config.json"
    );
  });

  test("a hostile document keeps the safe defaults and reports the rejected fields", async () => {
    const requested: string[] = [];
    Reflect.set(globalThis, "fetch", async (input: RequestInfo | URL) => {
      requested.push(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      return new Response(
        JSON.stringify({
          schema: 1,
          serverOrigin: "javascript:alert(document.domain)",
          wsUrl: "wss://evil.example/ws?x=1#y",
          rtc: { relayOnly: "no", servers: [{ id: "x", urls: ["https://evil.example"] }] }
        }),
        { headers: { "content-type": "application/json" } }
      );
    });

    await initializeRuntimeConfig();

    expect(requested).toEqual(["https://test.local/runtime-config.json"]);
    expect(runtimeConfigStatus.error).toBe("");
    expect(runtimeConfigStatus.source).toBe("local");
    expect(runtimeConfigStatus.rejectedFields.length).toBeGreaterThan(0);
    expect(appRuntimeConfig.serverOrigin).toBe("https://test.local");
    expect("wsUrl" in appRuntimeConfig).toBe(false);
  });
});
