#!/usr/bin/env node
// Reproducible, signed web release.
//
//   bun run release [-- --out-dir release] [--version X.Y.Z] [--min-version X.Y.Z]
//                   [--sign-key path/to/minisign.key] [--verify-key path/to/minisign.pub]
//                   [--ci]
//
// 1. `vite build` with base /app/, minified, hidden source maps, honouring
//    SOURCE_DATE_EPOCH (default: the commit time of HEAD).
// 2. Source maps are moved next to the archive (never inside it).
// 3. `integrity` (sha384) on every script/stylesheet/modulepreload of index.html.
// 4. Deterministic .br/.gz siblings, manifest.json (sorted; sha256, size, type).
// 5. Deterministic ustar archive qxchat-web-<version>.tar + .sha256.
// 6. minisign signature (.minisig) with the `minisign` or `rsign` CLI when a
//    secret key is given. With --ci (or CI=true) a missing key is an error.
//
// Environment: QXP_MINISIGN_SECRET_KEY, QXP_MINISIGN_PUBLIC_KEY (verify after
// signing), QXP_MINISIGN_BIN (minisign|rsign path), QXP_MINISIGN_PASSWORDLESS=1
// (unencrypted key: no password prompt), QXP_WEB_MIN_VERSION.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  addSubresourceIntegrity,
  assertServerCompatibleTar,
  buildManifest,
  canonicalJson,
  createDeterministicTar,
  isValidVersion,
  listFiles,
  MANIFEST_FILE,
  precompress,
  sha256Hex
} from "./release-lib.mjs";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "/app/";

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function fail(message) {
  console.error(`release: ${message}`);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: ["inherit", "inherit", "inherit"], ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${basename(command)} exited with status ${result.status}`);
  return result;
}

function sourceDateEpoch(ci) {
  const raw = process.env.SOURCE_DATE_EPOCH;
  if (raw !== undefined && raw !== "") {
    if (!/^\d{1,12}$/.test(raw)) fail("SOURCE_DATE_EPOCH must be a Unix timestamp");
    return Number(raw);
  }
  const git = spawnSync("git", ["log", "-1", "--format=%ct"], { cwd: projectRoot, encoding: "utf8" });
  const fromGit = git.status === 0 ? git.stdout.trim() : "";
  if (/^\d+$/.test(fromGit)) return Number(fromGit);
  if (ci) fail("SOURCE_DATE_EPOCH is not set and HEAD has no commit time");
  console.warn("release: SOURCE_DATE_EPOCH unset and no git commit time; using 0");
  return 0;
}

function findSigner() {
  const explicit = process.env.QXP_MINISIGN_BIN;
  const candidates = explicit ? [explicit] : ["minisign", "rsign"];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ["--help"], { encoding: "utf8" });
    if (!probe.error) {
      const flavour = /Usage:\s*rsign\b/.test(`${probe.stdout}${probe.stderr}`) ? "rsign" : "minisign";
      return { bin: candidate, flavour };
    }
  }
  return null;
}

function sign(archive, { secretKey, publicKey, version, archiveSha256, epoch }) {
  const signer = findSigner();
  if (!signer) fail("no minisign-compatible signer found (install `minisign` or `rsign2`, or set QXP_MINISIGN_BIN)");
  const signature = `${archive}.minisig`;
  const trusted = `qxchat-web ${version} sha256:${archiveSha256} sde:${epoch}`;
  const passwordless = process.env.QXP_MINISIGN_PASSWORDLESS === "1";
  if (signer.flavour === "rsign") {
    run(signer.bin, ["sign", "-s", secretKey, "-x", signature, "-t", trusted, ...(passwordless ? ["-W"] : []), archive]);
    if (publicKey) run(signer.bin, ["verify", "-p", publicKey, "-x", signature, "-q", archive]);
  } else {
    run(signer.bin, ["-S", "-s", secretKey, "-m", archive, "-x", signature, "-t", trusted]);
    if (publicKey) run(signer.bin, ["-V", "-q", "-p", publicKey, "-m", archive, "-x", signature]);
  }
  return signature;
}

async function main() {
  const ci = process.argv.includes("--ci") || ["1", "true"].includes(String(process.env.CI || "").toLowerCase());
  const packageJson = JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf8"));
  const version = argValue("--version") || String(packageJson.version || "");
  if (!isValidVersion(version)) fail(`invalid version ${JSON.stringify(version)}`);
  const minVersion = argValue("--min-version") || process.env.QXP_WEB_MIN_VERSION || undefined;
  const outDir = resolve(projectRoot, argValue("--out-dir") || "release");
  const secretKey = argValue("--sign-key") || process.env.QXP_MINISIGN_SECRET_KEY || "";
  const publicKey = argValue("--verify-key") || process.env.QXP_MINISIGN_PUBLIC_KEY || "";
  if (ci && !secretKey) fail("CI mode refuses to produce an unsigned release (set QXP_MINISIGN_SECRET_KEY or --sign-key)");
  if (secretKey && !existsSync(secretKey)) fail(`secret key ${secretKey} does not exist`);

  const epoch = sourceDateEpoch(ci);
  process.env.SOURCE_DATE_EPOCH = String(epoch);
  process.env.NODE_ENV = "production";

  const work = mkdtempSync(join(tmpdir(), "qxchat-web-release-"));
  const site = join(work, "site");
  try {
    const { build } = await import("vite");
    await build({
      root: projectRoot,
      configFile: join(projectRoot, "vite.config.ts"),
      base: BASE,
      mode: "production",
      logLevel: "warn",
      build: { outDir: site, emptyOutDir: true }
    });

    mkdirSync(outDir, { recursive: true });
    const name = `qxchat-web-${version}`;
    const mapsDir = join(outDir, `${name}.sourcemaps`);
    rmSync(mapsDir, { recursive: true, force: true });
    for (const path of listFiles(site)) {
      if (path.endsWith(".map")) {
        const target = join(mapsDir, path);
        mkdirSync(dirname(target), { recursive: true });
        renameSync(join(site, path), target);
      } else if (path === "runtime-config.js" || path === "runtime-config.json" || path === MANIFEST_FILE) {
        rmSync(join(site, path));
      }
    }

    const indexPath = join(site, "index.html");
    const html = addSubresourceIntegrity(readFileSync(indexPath, "utf8"), {
      base: BASE,
      readAsset: (path) => readFileSync(join(site, path))
    });
    writeFileSync(indexPath, html);

    precompress(site, { writeFile: (path, bytes) => writeFileSync(path, bytes) });
    const manifest = buildManifest(site, { version, minVersion, sourceDateEpoch: epoch });
    writeFileSync(join(site, MANIFEST_FILE), canonicalJson(manifest));

    const archive = join(outDir, `${name}.tar`);
    rmSync(archive, { force: true });
    rmSync(`${archive}.minisig`, { force: true });
    const packed = createDeterministicTar(site, archive, { mtime: epoch });
    const bytes = readFileSync(archive);
    const entries = assertServerCompatibleTar(bytes, { mtime: epoch, expected: packed });
    const archiveSha256 = sha256Hex(bytes);
    writeFileSync(`${archive}.sha256`, `${archiveSha256}  ${basename(archive)}\n`);

    let signature = "";
    if (secretKey) {
      signature = sign(archive, { secretKey, publicKey, version, archiveSha256, epoch });
    } else {
      console.warn("release: no signing key given, the archive is NOT signed (the server will refuse it)");
    }

    console.log(
      JSON.stringify(
        {
          version,
          archive,
          archiveSha256,
          signature: signature || null,
          manifestSha256: sha256Hex(readFileSync(join(site, MANIFEST_FILE))),
          files: entries,
          sourceDateEpoch: epoch,
          sourceMaps: mapsDir
        },
        null,
        2
      )
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
