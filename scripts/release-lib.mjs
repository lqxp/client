// Pure helpers of the web release pipeline (scripts/release.mjs): manifest,
// Subresource Integrity, deterministic precompression and tar archive.
// The rules mirror what the server verifies (lqxp `crates/qxp-web/src/web/manifest.rs`
// and `archive.rs`): an archive this module accepts is one the server accepts.

import { createHash } from "node:crypto";
import { chmodSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs";
import { join, posix } from "node:path";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import * as tar from "tar";

export const MANIFEST_FILE = "manifest.json";
export const MANIFEST_FORMAT = "qxchat-web-manifest";
export const MANIFEST_FORMAT_VERSION = 1;
export const RELEASE_NAME = "qxchat-web";
/** Files the server generates itself; a release may not contain them. */
export const RESERVED_PATHS = new Set([MANIFEST_FILE, "runtime-config.js", "runtime-config.json"]);
/** Smallest file worth a precompressed sibling. */
export const PRECOMPRESS_MIN_BYTES = 1024;

const MAX_PATH_BYTES = 200;
const MAX_COMPONENT_BYTES = 100;
const MAX_DEPTH = 16;
const VERSION_RE = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
/** Vite/Rollup content hash: `<name>-<8 chars>.<ext>`. */
const HASHED_ASSET_RE = /^assets\/[^/]+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$/;

const CONTENT_TYPES = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  webmanifest: "application/manifest+json",
  txt: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  otf: "font/otf",
  wasm: "application/wasm",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
  pdf: "application/pdf",
  xml: "application/xml"
};

const COMPRESSIBLE = new Set(["html", "htm", "js", "mjs", "css", "json", "webmanifest", "txt", "svg", "wasm", "xml", "ttf", "otf", "ico"]);

function extension(path) {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function contentTypeFor(path) {
  return CONTENT_TYPES[extension(path)] || "application/octet-stream";
}

export function isCompressible(path) {
  return COMPRESSIBLE.has(extension(path));
}

export function isHashedAsset(path) {
  return HASHED_ASSET_RE.test(path);
}

export function isValidVersion(version) {
  return typeof version === "string" && version.length <= 64 && VERSION_RE.test(version);
}

/** Semantic-versioning precedence (core and prerelease; build metadata ignored). */
export function compareVersions(a, b) {
  const parse = (v) => {
    const [core, pre] = v.split("+")[0].split(/-(.*)/s);
    return { core: core.split(".").map(Number), pre: pre ? pre.split(".") : null };
  };
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < 3; i += 1) {
    if (left.core[i] !== right.core[i]) return left.core[i] < right.core[i] ? -1 : 1;
  }
  if (!left.pre || !right.pre) return left.pre === right.pre ? 0 : left.pre ? -1 : 1;
  for (let i = 0; i < Math.max(left.pre.length, right.pre.length); i += 1) {
    const l = left.pre[i];
    const r = right.pre[i];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    const ln = /^\d+$/.test(l);
    const rn = /^\d+$/.test(r);
    if (ln && rn && Number(l) !== Number(r)) return Number(l) < Number(r) ? -1 : 1;
    if (ln !== rn) return ln ? -1 : 1;
    if (l !== r) return l < r ? -1 : 1;
  }
  return 0;
}

/** Same rules as the server's `validate_path`; returns an error string or "". */
export function pathError(path) {
  if (!path || Buffer.byteLength(path) > MAX_PATH_BYTES) return "path length out of bounds";
  if (!/^[A-Za-z0-9._~@+\-/]+$/.test(path)) return "path contains a forbidden character";
  const components = path.split("/");
  if (components.length > MAX_DEPTH) return "path too deep";
  for (const component of components) {
    if (!component) return "path has an empty component";
    if (component.startsWith(".")) return "path has a hidden, '.' or '..' component";
    if (component.length > MAX_COMPONENT_BYTES) return "path component too long";
  }
  return "";
}

export function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function sriSha384(bytes) {
  return `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
}

/** Relative paths of every regular file under `root`, sorted (byte order). */
export function listFiles(root) {
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), relative);
      else if (entry.isFile()) out.push(relative);
      else throw new Error(`refusing ${relative}: only regular files and directories are allowed`);
    }
  };
  walk(root, "");
  return out.sort(compareBytes);
}

export function compareBytes(a, b) {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/**
 * Adds `integrity` to every `<script src>` and `<link rel=stylesheet|modulepreload>`
 * of the index. Fails on inline scripts, inline event handlers, `<style>`
 * blocks or external URLs: the page must run under `script-src 'self'`.
 */
export function addSubresourceIntegrity(html, { base, readAsset }) {
  if (/<style[\s>]/i.test(html)) throw new Error("index.html contains an inline <style> block");
  if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(html)) throw new Error("index.html contains an inline event handler");
  if (/<script\b(?![^>]*\bsrc=)[^>]*>/i.test(html)) throw new Error("index.html contains an inline <script>");
  const resolve = (url) => {
    if (!url.startsWith(base)) throw new Error(`subresource ${url} is outside ${base}`);
    const path = url.slice(base.length).split(/[?#]/)[0];
    if (pathError(path)) throw new Error(`subresource ${url}: ${pathError(path)}`);
    return path;
  };
  const withIntegrity = (tag, url) => {
    if (/\sintegrity=/i.test(tag)) throw new Error(`subresource ${url} already has an integrity attribute`);
    const integrity = sriSha384(readAsset(resolve(url)));
    const crossorigin = /\scrossorigin\b/i.test(tag) ? "" : " crossorigin";
    return tag.replace(/\s*\/?>$/, (end) => ` integrity="${integrity}"${crossorigin}${end}`);
  };
  let count = 0;
  const out = html
    .replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi, (tag, url) => {
      count += 1;
      return withIntegrity(tag, url);
    })
    .replace(/<link\b[^>]*>/gi, (tag) => {
      const rel = (tag.match(/\brel="([^"]+)"/i)?.[1] || "").toLowerCase().split(/\s+/);
      if (!rel.includes("stylesheet") && !rel.includes("modulepreload")) return tag;
      const url = tag.match(/\bhref="([^"]+)"/i)?.[1];
      if (!url) throw new Error("stylesheet/modulepreload link without href");
      count += 1;
      return withIntegrity(tag, url);
    });
  if (count === 0) throw new Error("index.html references no script or stylesheet");
  // Every script and stylesheet/modulepreload link must now carry integrity
  // (catches markup the patterns above did not understand, e.g. single quotes).
  for (const tag of out.match(/<script\b[^>]*>|<link\b[^>]*>/gi) || []) {
    const isLink = /^<link/i.test(tag);
    const rel = (tag.match(/\brel=["']?([^"'>]+)/i)?.[1] || "").toLowerCase();
    if (isLink && !/\b(stylesheet|modulepreload)\b/.test(rel)) continue;
    if (!/\sintegrity="sha384-[A-Za-z0-9+/=]+"/.test(tag)) throw new Error(`subresource without integrity: ${tag}`);
  }
  return out;
}

/** Deterministic gzip: fixed level, zero mtime, OS byte forced to "unknown". */
export function gzipDeterministic(bytes) {
  const out = gzipSync(bytes, { level: 9, memLevel: 9, windowBits: 15, strategy: zlibConstants.Z_DEFAULT_STRATEGY });
  out.writeUInt32LE(0, 4);
  out[9] = 0xff;
  return out;
}

export function brotliDeterministic(bytes, path) {
  const text = /^text\/|javascript|json|svg|xml/.test(contentTypeFor(path));
  return brotliCompressSync(bytes, {
    params: {
      [zlibConstants.BROTLI_PARAM_MODE]: text ? zlibConstants.BROTLI_MODE_TEXT : zlibConstants.BROTLI_MODE_GENERIC,
      [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
      [zlibConstants.BROTLI_PARAM_LGWIN]: 22,
      [zlibConstants.BROTLI_PARAM_SIZE_HINT]: bytes.length
    }
  });
}

/** JSON with keys sorted at every level (canonical, reproducible). */
export function canonicalJson(value) {
  const sort = (v) => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.keys(v).sort(compareBytes).map((key) => [key, sort(v[key])]));
    }
    return v;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

/**
 * Builds manifest.json for the files of `root` (which must not contain it).
 * Precompressed siblings must already be on disk.
 */
export function buildManifest(root, { version, minVersion, sourceDateEpoch, index = "index.html" }) {
  if (!isValidVersion(version)) throw new Error(`invalid release version ${JSON.stringify(version)}`);
  if (minVersion !== undefined) {
    if (!isValidVersion(minVersion)) throw new Error(`invalid minVersion ${JSON.stringify(minVersion)}`);
    if (compareVersions(minVersion, version) > 0) throw new Error("minVersion is above the release version");
  }
  const files = {};
  const lowercase = new Set();
  for (const path of listFiles(root)) {
    const problem = pathError(path);
    if (problem) throw new Error(`${path}: ${problem}`);
    if (RESERVED_PATHS.has(path)) throw new Error(`${path} is reserved for the server`);
    if (path.endsWith(".map")) throw new Error(`${path}: source maps must not be released`);
    if (lowercase.has(path.toLowerCase())) throw new Error(`${path} collides case-insensitively`);
    lowercase.add(path.toLowerCase());
    const bytes = readFileSync(join(root, path));
    const encoding = path.endsWith(".br") ? "br" : path.endsWith(".gz") ? "gzip" : undefined;
    const original = encoding ? path.slice(0, path.lastIndexOf(".")) : path;
    const entry = { sha256: sha256Hex(bytes), size: bytes.length, type: contentTypeFor(original) };
    if (encoding) entry.encoding = encoding;
    else if (isHashedAsset(path)) entry.immutable = true;
    files[path] = entry;
  }
  for (const [path, entry] of Object.entries(files)) {
    if (entry.encoding && (!files[path.slice(0, path.lastIndexOf("."))] || files[path.slice(0, path.lastIndexOf("."))].encoding)) {
      throw new Error(`${path} has no uncompressed original`);
    }
  }
  if (!files[index] || !files[index].type.startsWith("text/html")) throw new Error(`${index} is missing`);
  return {
    format: MANIFEST_FORMAT,
    formatVersion: MANIFEST_FORMAT_VERSION,
    name: RELEASE_NAME,
    version,
    ...(minVersion !== undefined ? { minVersion } : {}),
    ...(sourceDateEpoch !== undefined ? { sourceDateEpoch } : {}),
    index,
    files
  };
}

/** Writes `.br`/`.gz` siblings for compressible files when they are smaller. */
export function precompress(root, { writeFile }) {
  const written = [];
  for (const path of listFiles(root)) {
    if (!isCompressible(path) || path.endsWith(".br") || path.endsWith(".gz")) continue;
    const bytes = readFileSync(join(root, path));
    if (bytes.length < PRECOMPRESS_MIN_BYTES) continue;
    for (const [suffix, compress] of [[".br", (b) => brotliDeterministic(b, path)], [".gz", gzipDeterministic]]) {
      const compressed = compress(bytes);
      if (compressed.length < bytes.length) {
        writeFile(join(root, path + suffix), compressed);
        written.push(path + suffix);
      }
    }
  }
  return written;
}

/**
 * Deterministic ustar archive: `manifest.json` first, then every file in byte
 * order; fixed mtime, mode 0644, uid/gid 0, no user/group names, no PAX or
 * GNU extension headers, no directory entries.
 */
export function createDeterministicTar(root, file, { mtime }) {
  const entries = [MANIFEST_FILE, ...listFiles(root).filter((path) => path !== MANIFEST_FILE)];
  const date = new Date(mtime * 1000);
  for (const path of entries) {
    chmodSync(join(root, path), 0o644);
    utimesSync(join(root, path), date, date);
  }
  tar.create(
    {
      cwd: root,
      file,
      sync: true,
      portable: true,
      noPax: true,
      noDirRecurse: true,
      follow: false,
      strict: true,
      mtime: date
    },
    entries
  );
  return entries;
}

function readOctal(block, offset, length) {
  const text = block.subarray(offset, offset + length).toString("latin1").replace(/[\0 ]+$/, "").trim();
  return text ? parseInt(text, 8) : 0;
}

function readString(block, offset, length) {
  const raw = block.subarray(offset, offset + length);
  const end = raw.indexOf(0);
  return raw.subarray(0, end === -1 ? length : end).toString("utf8");
}

/** Parses ustar headers (read only) to check what the archive really holds. */
export function inspectTar(buffer) {
  const entries = [];
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const block = buffer.subarray(offset, offset + 512);
    if (block.every((byte) => byte === 0)) break;
    const name = readString(block, 0, 100);
    const prefix = readString(block, 345, 155);
    const size = readOctal(block, 124, 12);
    entries.push({
      path: prefix ? `${prefix}/${name}` : name,
      type: String.fromCharCode(block[156] || 0x30),
      mode: readOctal(block, 100, 8),
      uid: readOctal(block, 108, 8),
      gid: readOctal(block, 116, 8),
      size,
      mtime: readOctal(block, 136, 12),
      magic: block.subarray(257, 265).toString("latin1"),
      uname: readString(block, 265, 32),
      gname: readString(block, 297, 32),
      linkname: readString(block, 157, 100)
    });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

/** Throws unless every entry is a plain ustar regular file the server accepts. */
export function assertServerCompatibleTar(buffer, { mtime, expected }) {
  const seen = new Set();
  const entries = inspectTar(buffer);
  if (expected && JSON.stringify(entries.map((entry) => entry.path)) !== JSON.stringify(expected)) {
    throw new Error("archive entries differ from the files that were packed");
  }
  for (const entry of entries) {
    const problems = [];
    if (entry.magic !== "ustar\u000000") problems.push(`magic ${JSON.stringify(entry.magic)}`);
    if (entry.type !== "0") problems.push(`type ${entry.type}`);
    if (entry.mode !== 0o644) problems.push(`mode ${entry.mode.toString(8)}`);
    if (entry.uid || entry.gid || entry.uname || entry.gname) problems.push("owner metadata");
    if (entry.mtime !== mtime) problems.push(`mtime ${entry.mtime}`);
    if (entry.linkname) problems.push("link target");
    if (pathError(entry.path)) problems.push(pathError(entry.path));
    if (seen.has(entry.path)) problems.push("duplicate");
    seen.add(entry.path);
    if (problems.length) throw new Error(`archive entry ${entry.path}: ${problems.join(", ")}`);
  }
  if (!seen.has(MANIFEST_FILE)) throw new Error("archive has no manifest.json");
  return seen.size;
}

export function relativeTo(base, url) {
  return posix.relative(base, url);
}

export function fileSize(path) {
  return statSync(path).size;
}
