// Runtime configuration validation: the server document is data,
// every field is checked, hostile values never reach the app.
// Run: bun test src/config/runtimeSchema.test.ts
import "../test-shim";
import { describe, expect, test } from "bun:test";
import { clientConfig } from "../qxp2/clientConfig";
import {
  MAX_RUNTIME_CONFIG_BYTES,
  parseRuntimeConfigText,
  validateHttpUrl,
  validateRuntimeConfig,
  validateWebSocketUrl
} from "./runtimeSchema";

const SERVER_DOCUMENT = {
  schema: 1,
  serverOrigin: "https://chat.qxp.example",
  latestVersion: "1.21.0"
};

describe("validateRuntimeConfig", () => {
  test("accepts the document the server writes", () => {
    const result = validateRuntimeConfig(structuredClone(SERVER_DOCUMENT));
    expect(result.usable).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.config.serverOrigin).toBe("https://chat.qxp.example");
  });

  test("ignores unknown fields (newer servers)", () => {
    const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, guichetUrl: "https://guichet.qxp.example", future: { x: 1 } });
    expect(result.usable).toBe(true);
    expect(result.errors).toEqual([]);
    expect("guichetUrl" in result.config).toBe(false);
  });

  test("rejects documents that are not usable", () => {
    for (const raw of [null, 42, "x", [], [SERVER_DOCUMENT], true]) {
      expect(validateRuntimeConfig(raw).usable).toBe(false);
    }
    expect(validateRuntimeConfig({ schema: 2 }).usable).toBe(false);
    expect(validateRuntimeConfig({ schema: "1" }).usable).toBe(false);
    expect(validateRuntimeConfig({ schema: 0.5 }).usable).toBe(false);
    expect(parseRuntimeConfigText("window.__QXP_RUNTIME__ = {}").usable).toBe(false);
    expect(parseRuntimeConfigText("{").usable).toBe(false);
    expect(parseRuntimeConfigText(" ".repeat(MAX_RUNTIME_CONFIG_BYTES + 1)).usable).toBe(false);
  });

  test("drops fields of the wrong type", () => {
    const result = validateRuntimeConfig({
      serverOrigin: 1,
      latestVersion: 1.2
    });
    expect(result.usable).toBe(true);
    expect(result.config.serverOrigin).toBe(undefined);
    expect(result.config.latestVersion).toBe(undefined);
    expect(result.errors.length).toBe(2);
  });

  test("rejects script, data and credential-bearing URLs", () => {
    for (const url of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      " javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:x",
      "file:///etc/passwd",
      "blob:https://a.example/x",
      "https://user:pass@a.example",
      "https://a.example/?redirect=evil",
      "https://a.example/#x",
      "//evil.example",
      "evil.example"
    ]) {
      expect(validateHttpUrl(url)).toBeNull();
      expect(validateRuntimeConfig({ serverOrigin: url }).config.serverOrigin).toBe(undefined);
    }
    for (const url of ["javascript:alert(1)", "https://a.example/ws", "ws://u:p@a.example/ws", "wss://a.example/ws#x"]) {
      expect(validateWebSocketUrl(url)).toBeNull();
    }
    expect(validateHttpUrl("https://a.example/app/")).toBe("https://a.example/app");
    expect(validateWebSocketUrl("ws://127.0.0.1:4560/ws")).toBe("ws://127.0.0.1:4560/ws");
  });

  test("bounds oversized strings", () => {
    const long = "a".repeat(5000);
    const result = validateRuntimeConfig({
      serverOrigin: `https://${long}.example`,
      latestVersion: "1.2.3-" + long
    });
    expect(result.config.serverOrigin).toBe(undefined);
    expect(result.config.latestVersion).toBe(undefined);
  });

  test("never adopts prototype-polluting keys", () => {
    const parsed = parseRuntimeConfigText('{"__proto__":{"serverOrigin":"https://evil.example"},"constructor":{"x":1}}');
    expect(parsed.usable).toBe(true);
    expect(parsed.config.serverOrigin).toBe(undefined);
    expect(({} as Record<string, unknown>).serverOrigin).toBe(undefined);
  });
});

describe("qxp2 section", () => {
  const b64 = (n: number) => Buffer.from(new Uint8Array(n).fill(7)).toString("base64");
  const QXP2 = {
    enabled: true,
    guichetUrl: "wss://chat.qxp.example/v2/guichet/rpc",
    posteRpcUrl: "wss://chat.qxp.example/v2/poste/rpc",
    posteFeedUrl: "wss://chat.qxp.example/v2/poste/feed",
    vitrineUrl: "https://chat.qxp.example/v2/vitrine",
    guichetStatic: b64(1216),
    posteStatic: b64(1216),
    checkpointKey: b64(1952),
    logKey: b64(32),
    issuer: "guichet.qxp.example",
    origin: "poste.qxp.example",
    feedId: 1,
    witnesses: [b64(1952)],
    witnessThreshold: 1
  };

  test("a valid section is kept", () => {
    const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: QXP2 });
    expect(result.errors).toEqual([]);
    expect(result.config.qxp2).toEqual(QXP2);
  });

  test("witness keys and their threshold are kept (review B-4)", () => {
    const section = { ...QXP2, witnesses: [b64(1952), Buffer.from(new Uint8Array(1952).fill(8)).toString("base64")], witnessThreshold: 2 };
    const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: section });
    expect(result.errors).toEqual([]);
    expect(result.config.qxp2).toEqual(section);
  });

  test("a section that trusts the feed without a witness is refused", () => {
    const { witnesses: _keys, witnessThreshold: _threshold, ...unwitnessed } = QXP2;
    for (const section of [unwitnessed, { ...QXP2, witnessThreshold: 0 }]) {
      const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: section });
      expect(result.config.qxp2).toBe(undefined);
      expect(result.errors).toEqual(["qxp2.witnessThreshold: invalid"]);
      expect(parseRuntimeConfigText(JSON.stringify({ qxp2: section })).config.qxp2).toBe(undefined);
    }
  });

  test("a signed configuration (VIA) is kept as base64 for the core to verify", () => {
    const section = { ...QXP2, signedConfig: b64(7900) };
    const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: section });
    expect(result.errors).toEqual([]);
    expect(result.config.qxp2?.signedConfig).toBe(section.signedConfig);
  });

  test("feed tuning set by the operator is kept, and handed to the core", () => {
    const section = { ...QXP2, decoyLabels: 0, gapAlarmMs: 120_000, maxWatchLabels: 1024 };
    const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: section });
    expect(result.errors).toEqual([]);
    expect(result.config.qxp2).toEqual(section);
    const config = result.config.qxp2 ? clientConfig(result.config.qxp2, "https://a.example/#/join?invite=") : null;
    expect(config && { d: config.decoyLabels, g: config.gapAlarmMs, m: config.maxWatchLabels }).toEqual({ d: 0, g: 120_000, m: 1024 });
    const plain = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: QXP2 }).config.qxp2;
    const defaults = plain ? clientConfig(plain, "https://a.example/#/join?invite=") : null;
    expect(defaults && ["decoyLabels", "gapAlarmMs", "maxWatchLabels"].filter((k) => k in defaults)).toEqual([]);
  });

  test("absent section: qxp.2 off, no error", () => {
    const result = validateRuntimeConfig(SERVER_DOCUMENT);
    expect(result.config.qxp2).toBe(undefined);
    expect(result.errors).toEqual([]);
  });

  const hostile: Array<[string, unknown]> = [
    ["guichetUrl", "https://chat.qxp.example/v2/guichet/rpc"],
    ["posteFeedUrl", "wss://user:pw@chat.qxp.example/feed"],
    ["vitrineUrl", "javascript:alert(1)"],
    ["guichetStatic", b64(1215)],
    ["posteStatic", "not base64!"],
    ["checkpointKey", b64(32)],
    ["logKey", b64(33)],
    ["issuer", "evil host"],
    ["origin", "<script>"],
    ["feedId", 0],
    ["feedId", 2 ** 32],
    ["feedId", "1"],
    ["enabled", "yes"],
    ["witnesses", b64(1952)],
    ["witnesses", [b64(32)]],
    ["witnesses", [b64(1952), b64(1952)]],
    ["witnesses", Array.from({ length: 17 }, (_, i) => Buffer.from(new Uint8Array(1952).fill(i)).toString("base64"))],
    ["witnessThreshold", 2],
    ["witnessThreshold", -1],
    ["witnessThreshold", "0"],
    ["signedConfig", ""],
    ["signedConfig", "not base64!"],
    ["signedConfig", 42],
    ["signedConfig", "A".repeat(88 * 1024 + 4)],
    ["decoyLabels", -1],
    ["decoyLabels", 65536],
    ["decoyLabels", 1.5],
    ["gapAlarmMs", 999],
    ["gapAlarmMs", 7 * 86_400_000 + 1],
    ["gapAlarmMs", "600000"],
    ["maxWatchLabels", 63],
    ["maxWatchLabels", 2 ** 32],
    ["maxWatchLabels", null]
  ];
  for (const [field, value] of hostile) {
    test(`invalid ${field} (${String(value).slice(0, 20)}) drops the whole section`, () => {
      const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: { ...QXP2, [field]: value } });
      expect(result.usable).toBe(true);
      expect(result.config.qxp2).toBe(undefined);
      expect(result.errors.some((e) => e.startsWith(`qxp2.${field}`))).toBe(true);
    });
  }

  test("a missing key drops the section", () => {
    const { logKey: _omitted, ...partial } = QXP2;
    const result = validateRuntimeConfig({ ...SERVER_DOCUMENT, qxp2: partial });
    expect(result.config.qxp2).toBe(undefined);
  });

  test("prototype pollution attempts are ignored", () => {
    const raw: unknown = JSON.parse(`{"qxp2": {"__proto__": {"enabled": true}}}`);
    const result = validateRuntimeConfig(raw);
    expect(result.config.qxp2).toBe(undefined);
  });
});
