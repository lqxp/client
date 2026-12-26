// Release pipeline helpers: what scripts/release.mjs produces must be what
// the server accepts (lqxp crates/qxp-web/src/web/manifest.rs, archive.rs).
// Run: bun test scripts/release-lib.test.ts
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, brotliDecompressSync } from "node:zlib";
import {
  addSubresourceIntegrity,
  assertServerCompatibleTar,
  buildManifest,
  canonicalJson,
  compareVersions,
  contentTypeFor,
  createDeterministicTar,
  gzipDeterministic,
  inspectTar,
  isHashedAsset,
  pathError,
  precompress,
  sriSha384
} from "./release-lib.mjs";

function site(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "release-lib-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const INDEX = '<!doctype html><html><head><script type="module" crossorigin src="/app/assets/index-Ab12Cd34.js"></script>'
  + '<link rel="stylesheet" crossorigin href="/app/assets/index-Zz98Yy76.css"><link rel="icon" href="/app/favicon.svg"></head><body></body></html>';

describe("release-lib", () => {
  test("path rules match the server", () => {
    for (const ok of ["index.html", "assets/index-Ab12Cd34.js", "twemoji/svg/1f600-200d.svg", "a@b+c~d.txt"]) {
      expect(pathError(ok)).toBe("");
    }
    for (const bad of ["", "../x", "/abs", "a//b", "./a", ".hidden", "a/.b", "a\\b", "café.txt", "a b", "x".repeat(101), "a/".repeat(17) + "b"]) {
      expect(pathError(bad)).not.toBe("");
    }
  });

  test("content types and immutability", () => {
    expect(contentTypeFor("assets/x.js")).toBe("text/javascript; charset=utf-8");
    expect(contentTypeFor("x.woff2")).toBe("font/woff2");
    expect(contentTypeFor("x.unknown")).toBe("application/octet-stream");
    expect(isHashedAsset("assets/index-Ab12Cd_4.js")).toBe(true);
    expect(isHashedAsset("assets/wp_dark.jpg")).toBe(false);
    expect(isHashedAsset("fonts/x-Ab12Cd34.woff2")).toBe(false);
  });

  test("semver precedence", () => {
    expect(compareVersions("1.0.0-rc.1", "1.0.0")).toBe(-1);
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
    expect(compareVersions("1.0.0-beta.11", "1.0.0-beta.2")).toBe(1);
    expect(compareVersions("1.2.3+a", "1.2.3+b")).toBe(0);
  });

  test("integrity is added to every script and stylesheet", () => {
    const assets: Record<string, string> = { "assets/index-Ab12Cd34.js": "console.log(1)", "assets/index-Zz98Yy76.css": "body{}" };
    const html = addSubresourceIntegrity(INDEX, { base: "/app/", readAsset: (path: string) => Buffer.from(assets[path]) });
    expect(html).toContain(`src="/app/assets/index-Ab12Cd34.js" integrity="${sriSha384(Buffer.from("console.log(1)"))}"`);
    expect(html).toContain(`integrity="${sriSha384(Buffer.from("body{}"))}"`);
    expect(html).toContain('<link rel="icon" href="/app/favicon.svg">');
  });

  test("index.html incompatible with script-src 'self' is refused", () => {
    const read = () => Buffer.from("x");
    for (const hostile of [
      INDEX.replace("<body>", "<body><script>alert(1)</script>"),
      INDEX.replace("<body>", '<body onload="alert(1)">'),
      INDEX.replace("</head>", "<style>body{}</style></head>"),
      INDEX.replace("/app/assets/index-Ab12Cd34.js", "https://cdn.example/x.js"),
      INDEX.replace("/app/assets/index-Ab12Cd34.js", "/app/../secret.js"),
      INDEX.replace('<link rel="icon"', "<script type='module' src='/app/assets/index-Ab12Cd34.js'></script><link rel=\"icon\""),
      INDEX.replace('<link rel="icon" href="/app/favicon.svg">', "<link rel='stylesheet' href='/app/assets/index-Zz98Yy76.css'>")
    ]) {
      expect(() => addSubresourceIntegrity(hostile, { base: "/app/", readAsset: read })).toThrow();
    }
  });

  test("deterministic precompression", () => {
    const text = Buffer.from("const value = 42;\n".repeat(200));
    const a = gzipDeterministic(text);
    expect(a.equals(gzipDeterministic(text))).toBe(true);
    expect(a.readUInt32LE(4)).toBe(0);
    expect(a[9]).toBe(0xff);
    expect(gunzipSync(a).equals(text)).toBe(true);
    const root = site({ "index.html": "<p>".repeat(600), "assets/a-Ab12Cd34.js": "x;".repeat(1000), "small.js": "x", "img.png": "p".repeat(5000) });
    try {
      const written = precompress(root, { writeFile: (path: string, bytes: Buffer) => writeFileSync(path, bytes) });
      expect(written.sort()).toEqual(["assets/a-Ab12Cd34.js.br", "assets/a-Ab12Cd34.js.gz", "index.html.br", "index.html.gz"]);
      expect(brotliDecompressSync(readFileSync(join(root, "index.html.br"))).toString()).toBe("<p>".repeat(600));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("manifest: sorted, typed, refuses what the server refuses", () => {
    const root = site({ "index.html": "<!doctype html>", "assets/a-Ab12Cd34.js": "1", "assets/a-Ab12Cd34.js.gz": "gz", "assets/wp.jpg": "j" });
    try {
      const manifest = buildManifest(root, { version: "1.2.3", minVersion: "1.2.0", sourceDateEpoch: 1 });
      expect(Object.keys(manifest.files)).toEqual(["assets/a-Ab12Cd34.js", "assets/a-Ab12Cd34.js.gz", "assets/wp.jpg", "index.html"]);
      expect(manifest.files["assets/a-Ab12Cd34.js"].immutable).toBe(true);
      expect(manifest.files["assets/a-Ab12Cd34.js.gz"]).toMatchObject({ encoding: "gzip", type: "text/javascript; charset=utf-8" });
      expect(manifest.files["assets/wp.jpg"].immutable).toBe(undefined);
      const json = canonicalJson(manifest);
      expect(json.indexOf('"files"')).toBeLessThan(json.indexOf('"format"'));
      expect(() => buildManifest(root, { version: "1.2" })).toThrow();
      expect(() => buildManifest(root, { version: "1.2.3", minVersion: "2.0.0" })).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    for (const bad of [{ "index.html": "x", "app.js.map": "{}" }, { "index.html": "x", "runtime-config.js": "x" }, { "index.html": "x", "orphan.js.br": "x" }, { "a.html": "x" }]) {
      const root = site(bad);
      try {
        expect(() => buildManifest(root, { version: "1.0.0" })).toThrow();
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  });

  test("tar archive is deterministic and plain ustar", () => {
    const build = () => {
      const root = site({ "index.html": "<!doctype html>", "assets/b-Ab12Cd34.js": "b", "assets/a-Ab12Cd34.js": "a", "manifest.json": "{}" });
      const file = join(root, "..", `${root.split("/").pop()}.tar`);
      try {
        createDeterministicTar(root, file, { mtime: 1_700_000_000 });
        return readFileSync(file);
      } finally {
        rmSync(root, { recursive: true, force: true });
        rmSync(file, { force: true });
      }
    };
    const first = build();
    const second = build();
    expect(first.equals(second)).toBe(true);
    expect(assertServerCompatibleTar(first, { mtime: 1_700_000_000 })).toBe(4);
    const packed = ["manifest.json", "assets/a-Ab12Cd34.js", "assets/b-Ab12Cd34.js", "index.html"];
    expect(assertServerCompatibleTar(first, { mtime: 1_700_000_000, expected: packed })).toBe(4);
    expect(() => assertServerCompatibleTar(first, { mtime: 1_700_000_000, expected: [...packed, "missing.js"] })).toThrow();
    expect(inspectTar(first).map((entry) => entry.path)).toEqual(["manifest.json", "assets/a-Ab12Cd34.js", "assets/b-Ab12Cd34.js", "index.html"]);
    // A tampered header (symlink type) is caught by the self-check.
    const tampered = Buffer.from(first);
    tampered[156] = "2".charCodeAt(0);
    expect(() => assertServerCompatibleTar(tampered, { mtime: 1_700_000_000 })).toThrow();
  });
});
