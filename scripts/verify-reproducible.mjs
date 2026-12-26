#!/usr/bin/env node
// Reproducibility check: two clean builds of the
// committed sources, in two different temporary directories, must produce
// byte-identical release archives.
//
//   bun run verify:reproducible [-- --ref HEAD] [--keep]
//
// Each build: `git archive <ref>` into a fresh directory, `bun install
// --frozen-lockfile --ignore-scripts`, `node scripts/release.mjs` (unsigned)
// with the same SOURCE_DATE_EPOCH (commit time of <ref>). Differences are
// reported per file of the manifest.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256Hex } from "./release-lib.mjs";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const refIndex = process.argv.indexOf("--ref");
const ref = refIndex >= 0 ? process.argv[refIndex + 1] : "HEAD";
const keep = process.argv.includes("--keep");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed (${result.status}):\n${result.stderr || ""}`);
  }
  return result.stdout;
}

function cleanBuild(label, epoch) {
  const dir = mkdtempSync(join(tmpdir(), `qxchat-repro-${label}-`));
  const src = join(dir, "src-tree");
  mkdirSync(src);
  const tarball = join(dir, "source.tar");
  run("git", ["archive", "--format=tar", "-o", tarball, ref], { cwd: projectRoot });
  run("tar", ["-xf", tarball, "-C", src]);
  run("bun", ["install", "--frozen-lockfile", "--ignore-scripts"], { cwd: src, stdio: ["ignore", "ignore", "pipe"] });
  const out = run(process.execPath, [join(src, "scripts/release.mjs"), "--out-dir", join(dir, "out")], {
    cwd: src,
    env: { ...process.env, SOURCE_DATE_EPOCH: String(epoch), CI: "", QXP_MINISIGN_SECRET_KEY: "" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const summary = JSON.parse(out.slice(out.indexOf("{")));
  return { dir, summary, bytes: readFileSync(summary.archive) };
}

function manifestOf(bytes) {
  // manifest.json is the first entry of the archive.
  const size = parseInt(bytes.subarray(124, 136).toString("latin1").replace(/\0.*$/, "").trim(), 8);
  return JSON.parse(bytes.subarray(512, 512 + size).toString("utf8"));
}

const epoch = Number(run("git", ["log", "-1", "--format=%ct", ref], { cwd: projectRoot }).trim());
console.log(`verify-reproducible: ${ref} (SOURCE_DATE_EPOCH=${epoch})`);
const first = cleanBuild("a", epoch);
const second = cleanBuild("b", epoch);
try {
  const a = sha256Hex(first.bytes);
  const b = sha256Hex(second.bytes);
  console.log(`build A: ${a}  (${first.bytes.length} bytes, ${first.dir})`);
  console.log(`build B: ${b}  (${second.bytes.length} bytes, ${second.dir})`);
  if (a === b) {
    console.log("verify-reproducible: OK, byte-identical archives");
  } else {
    const ma = manifestOf(first.bytes).files;
    const mb = manifestOf(second.bytes).files;
    for (const path of new Set([...Object.keys(ma), ...Object.keys(mb)])) {
      if (ma[path]?.sha256 !== mb[path]?.sha256) console.log(`  differs: ${path}`);
    }
    console.error("verify-reproducible: FAILED, archives differ");
    process.exitCode = 1;
  }
} finally {
  if (!keep) {
    rmSync(first.dir, { recursive: true, force: true });
    rmSync(second.dir, { recursive: true, force: true });
  }
}
