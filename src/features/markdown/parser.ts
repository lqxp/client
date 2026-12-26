/**
 * Markdown subset of QxChat messages: text in, a bounded
 * node tree out. It never produces markup: the renderer builds elements from
 * the nodes, so no message text can become HTML. The Kotlin parser of the
 * apps (`MarkdownParser.kt`) follows the same rules, and both are tested
 * against the same vectors (lqxp `crates/qxp-vectors/data/markdown.json`).
 * Keep the two in step: a rule changed here changes a vector, then the other file.
 *
 * Whitespace here means space, tab, line feed and carriage return only (no
 * Unicode spaces), so both languages agree on it.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "br" }
  | { t: "strong" | "em" | "del" | "spoiler"; c: Inline[] }
  | { t: "code" | "math-inline" | "mention"; v: string }
  | { t: "link"; href: string; c: Inline[] };

export type Align = "none" | "left" | "center" | "right";

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: number; c: Inline[] }
  | { t: "quote"; c: Block[] }
  | { t: "ul" | "ol"; items: Block[][] }
  | { t: "code"; lang: string; v: string }
  | { t: "math-block"; v: string }
  | { t: "diagram"; lang: string; v: string }
  | { t: "table"; align: Align[]; head: Inline[][]; rows: Inline[][][] };

/** Longer input is shown as plain text, unparsed (a message holds at most 1 024 bytes; this is a safety net). */
export const MAX_INPUT = 4096;
/** Nesting of quotes and of inline marks; deeper text stays literal. */
export const MAX_DEPTH = 6;
/** List levels. */
const MAX_LIST_LEVEL = 5;
const MAX_COLUMNS = 20;
const MAX_ROWS = 100;
const MAX_URL = 2048;
const MAX_LANG = 20;

const ESCAPABLE = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
const LIST_RE = /^( *)([-*+]|\d{1,9}[.)])[ \t]+([^ \t].*)$/;
const FENCE_RE = /^ {0,3}```([^`]*)$/;
const FENCE_END_RE = /^ {0,3}```[ \t]*$/;
const HEADING_RE = /^ {0,3}(#{1,4})[ \t]+(.*)$/;
const QUOTE_RE = /^ {0,3}>/;
const QUOTE_REST_RE = /^ {0,3}>>>[ ]?/;
const QUOTE_STRIP_RE = /^ {0,3}>[ ]?/;
const MENTION_RE = /@([A-Za-z0-9_.]{2,32})/y;
const ALNUM_RE = /^[\p{L}\p{Nd}]$/u;

const isWs = (c: string | undefined): boolean => c === " " || c === "\t" || c === "\n" || c === "\r";
const isAlnum = (c: string | undefined): boolean => c !== undefined && ALNUM_RE.test(c);
const isBlank = (s: string): boolean => trimWs(s) === "";

function trimWs(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && isWs(s[a])) a++;
  while (b > a && isWs(s[b - 1])) b--;
  return s.slice(a, b);
}

/** Only http, https and mailto, no space or control character, a host or a mailbox. */
export function safeHref(url: string): boolean {
  if (url.length === 0 || url.length > MAX_URL) return false;
  for (let i = 0; i < url.length; i++) {
    const c = url.charCodeAt(i);
    // Controls, spaces (also no-break) and invisible format characters.
    if (c <= 0x20 || (c >= 0x7f && c <= 0xa0) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202f) || (c >= 0x2060 && c <= 0x206f) || c === 0xfeff) return false;
  }
  return /^https?:\/\/[^/?#]+/i.test(url) || /^mailto:[^\s]+/i.test(url);
}

function plainInline(s: string): Inline[] {
  const out: Inline[] = [];
  const lines = s.split("\n");
  lines.forEach((line, i) => {
    if (i > 0) out.push({ t: "br" });
    if (line) out.push({ t: "text", v: line });
  });
  return out;
}

// ---------------------------------------------------------------- inline

/** The end of a closer of `delim` (a run of one mark) at or after `from`, or -1. */
function findCloser(s: string, delim: string, from: number): number {
  const mark = delim[0] ?? "";
  let j = from;
  for (;;) {
    const idx = s.indexOf(delim, j);
    if (idx < 0) return -1;
    let run = 0;
    while (s[idx + run] === mark) run++;
    const escaped = s[idx - 1] === "\\";
    const wsBefore = isWs(s[idx - 1]);
    if (delim.length === 1) {
      // A single mark closes only a single mark.
      if (run === 1 && !escaped && !wsBefore && !(mark === "_" && isAlnum(s[idx + 1]))) return idx;
      j = idx + run;
    } else {
      const at = idx + run - delim.length;
      if (!escaped && !wsBefore && !(mark === "_" && isAlnum(s[at + delim.length]))) return at;
      j = idx + run;
    }
  }
}

function parseInline(s: string, depth: number, inLink = false): Inline[] {
  if (depth > MAX_DEPTH) return plainInline(s);
  const out: Inline[] = [];
  let buf = "";
  const flush = (): void => {
    if (buf) out.push({ t: "text", v: buf });
    buf = "";
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i] ?? "";
    if (c === "\\") {
      const next = s[i + 1];
      if (next !== undefined && ESCAPABLE.includes(next)) {
        buf += next;
        i += 2;
      } else {
        buf += c;
        i++;
      }
    } else if (c === "\n") {
      flush();
      out.push({ t: "br" });
      i++;
    } else if (c === "`") {
      let k = 0;
      while (s[i + k] === "`") k++;
      let j = i + k;
      let end = -1;
      while (j < s.length) {
        const at = s.indexOf("`", j);
        if (at < 0) break;
        let r = 0;
        while (s[at + r] === "`") r++;
        if (r === k) {
          end = at;
          break;
        }
        j = at + r;
      }
      if (end < 0) {
        buf += "`".repeat(k);
        i += k;
      } else {
        let code = s.slice(i + k, end);
        if (code.length >= 2 && code.startsWith(" ") && code.endsWith(" ") && trimWs(code) !== "") code = code.slice(1, -1);
        flush();
        out.push({ t: "code", v: code });
        i = end + k;
      }
    } else if (c === "$") {
      if (s[i + 1] === "$") {
        buf += "$$";
        i += 2;
        continue;
      }
      let j = i + 1;
      while (j < s.length && s[j] !== "$") j += s[j] === "\\" ? 2 : 1;
      const body = s.slice(i + 1, j);
      const digit = /^[0-9]$/.test(s[j + 1] ?? "");
      if (j < s.length && body !== "" && !isWs(body[0]) && !isWs(body[body.length - 1]) && !body.includes("\n") && !digit) {
        flush();
        out.push({ t: "math-inline", v: body });
        i = j + 1;
      } else {
        buf += "$";
        i++;
      }
    } else if (c === "|" && s[i + 1] === "|") {
      const j = s.indexOf("||", i + 2);
      const body = j < 0 ? "" : s.slice(i + 2, j);
      if (j > 0 && trimWs(body) !== "") {
        flush();
        out.push({ t: "spoiler", c: parseInline(body, depth + 1, inLink) });
        i = j + 2;
      } else {
        buf += "|";
        i++;
      }
    } else if (c === "[" && !inLink) {
      const link = tryLink(s, i);
      if (link) {
        flush();
        out.push({ t: "link", href: link.href, c: parseInline(link.label, depth + 1, true) });
        i = link.end;
      } else {
        buf += c;
        i++;
      }
    } else if (c === "*" || c === "_" || c === "~") {
      const delim = s.startsWith(c + c, i) ? c + c : c;
      const kind = c === "~" ? (delim.length === 2 ? "del" : null) : delim.length === 2 ? "strong" : "em";
      const after = s[i + delim.length];
      const opens = kind !== null && after !== undefined && !isWs(after) && !(c === "_" && isAlnum(s[i - 1]));
      const close = opens ? findCloser(s, delim, i + delim.length + 1) : -1;
      if (kind !== null && close > 0) {
        flush();
        out.push({ t: kind, c: parseInline(s.slice(i + delim.length, close), depth + 1, inLink) });
        i = close + delim.length;
      } else {
        buf += c;
        i++;
      }
    } else if (c === "@" && !/^[A-Za-z0-9_.]$/.test(s[i - 1] ?? " ")) {
      MENTION_RE.lastIndex = i;
      const m = MENTION_RE.exec(s);
      const name = (m?.[1] ?? "").replace(/\.+$/, "");
      const next = s[i + 1 + (m?.[1] ?? "").length];
      if (m && name.length >= 2 && !(next !== undefined && /^[A-Za-z0-9_.]$/.test(next))) {
        flush();
        out.push({ t: "mention", v: name });
        i += 1 + name.length;
      } else {
        buf += c;
        i++;
      }
    } else {
      buf += c;
      i++;
    }
  }
  flush();
  return out;
}

/** `[label](url)` at `i`: label without a line break, url without space, balanced brackets of parentheses. */
function tryLink(s: string, i: number): { label: string; href: string; end: number } | null {
  let k = i + 1;
  while (k < s.length && s[k] !== "]") {
    if (s[k] === "\n") return null;
    k += s[k] === "\\" ? 2 : 1;
  }
  if (k >= s.length || s[k + 1] !== "(") return null;
  let m = k + 2;
  let open = 1;
  while (m < s.length) {
    const ch = s[m];
    if (ch === "(") open++;
    else if (ch === ")" && --open === 0) break;
    m++;
  }
  if (m >= s.length) return null;
  const label = s.slice(i + 1, k);
  const href = s.slice(k + 2, m);
  if (trimWs(label) === "" || !safeHref(href)) return null;
  return { label, href, end: m + 1 };
}

// ----------------------------------------------------------------- block

function splitRow(line: string): string[] | null {
  let t = trimWs(line);
  if (!t.includes("|")) return null;
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < t.length; i++) {
    const ch = t[i] ?? "";
    if (ch === "|" && t[i - 1] !== "\\") {
      cells.push(cur);
      cur = "";
    } else cur += ch;
  }
  cells.push(cur);
  return cells.map(trimWs);
}

function alignOf(cell: string): Align | null {
  if (!/^:?-+:?$/.test(cell)) return null;
  const left = cell.startsWith(":");
  const right = cell.endsWith(":");
  return left && right ? "center" : left ? "left" : right ? "right" : "none";
}

/** The delimiter row under a header at `i`, as column alignments. */
function tableAt(lines: string[], i: number): Align[] | null {
  const head = splitRow(lines[i] ?? "");
  const rule = splitRow(lines[i + 1] ?? "");
  if (!head || !rule || head.length !== rule.length || head.length > MAX_COLUMNS) return null;
  const align = rule.map(alignOf);
  return align.every((a): a is Align => a !== null) ? align : null;
}

function startsBlock(lines: string[], i: number): boolean {
  const line = lines[i] ?? "";
  return FENCE_RE.test(line) || HEADING_RE.test(line) || QUOTE_RE.test(line) || LIST_RE.test(line) || isBlank(line) || trimWs(line) === "$$" || tableAt(lines, i) !== null;
}

function parseList(lines: string[]): Block[] {
  const rows = lines.map((l) => LIST_RE.exec(l) ?? []);
  const levels: number[] = [];
  rows.forEach((r, n) => {
    const raw = Math.floor((r[1] ?? "").length / 2);
    levels.push(Math.min(raw, (levels[n - 1] ?? -1) + 1, MAX_LIST_LEVEL));
  });
  let at = 0;
  const build = (level: number): Block => {
    const ordered = /^\d/.test(rows[at]?.[2] ?? "");
    const items: Block[][] = [];
    while (at < rows.length && (levels[at] ?? 0) >= level) {
      const item: Block[] = [{ t: "p", c: parseInline(trimWs(rows[at]?.[3] ?? ""), 0) }];
      at++;
      if (at < rows.length && (levels[at] ?? 0) > level) item.push(build(level + 1));
      items.push(item);
    }
    return { t: ordered ? "ol" : "ul", items };
  };
  const out: Block[] = [];
  while (at < rows.length) out.push(build(0));
  return out;
}

function parseBlocks(lines: string[], depth: number): Block[] {
  if (depth > MAX_DEPTH) return [{ t: "p", c: plainInline(lines.join("\n")) }];
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (isBlank(line)) {
      i++;
      continue;
    }
    const fence = FENCE_RE.exec(line);
    if (fence) {
      let j = i + 1;
      while (j < lines.length && !FENCE_END_RE.test(lines[j] ?? "")) j++;
      const first = trimWs(fence[1] ?? "").split(/[ \t]/)[0] ?? "";
      const lang = first.length <= MAX_LANG && /^[A-Za-z0-9_+#.-]+$/.test(first) ? first.toLowerCase() : "";
      const v = lines.slice(i + 1, j).join("\n");
      out.push(lang === "mermaid" ? { t: "diagram", lang, v } : { t: "code", lang, v });
      i = j + 1;
      continue;
    }
    const one = /^[ \t]*\$\$(.+)\$\$[ \t]*$/.exec(line);
    if (one && !(one[1] ?? "").includes("$$") && !isBlank(one[1] ?? "")) {
      out.push({ t: "math-block", v: trimWs(one[1] ?? "") });
      i++;
      continue;
    }
    if (trimWs(line) === "$$") {
      let j = i + 1;
      while (j < lines.length && trimWs(lines[j] ?? "") !== "$$") j++;
      if (j < lines.length) {
        out.push({ t: "math-block", v: lines.slice(i + 1, j).join("\n") });
        i = j + 1;
        continue;
      }
    }
    const heading = HEADING_RE.exec(line);
    if (heading && !isBlank(heading[2] ?? "")) {
      out.push({ t: "h", level: (heading[1] ?? "").length, c: parseInline(trimWs(heading[2] ?? ""), 0) });
      i++;
      continue;
    }
    if (QUOTE_REST_RE.test(line)) {
      const rest = [line.replace(QUOTE_REST_RE, ""), ...lines.slice(i + 1)];
      out.push({ t: "quote", c: parseBlocks(rest, depth + 1) });
      break;
    }
    if (QUOTE_RE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE_RE.test(lines[i] ?? "")) {
        body.push((lines[i] ?? "").replace(QUOTE_STRIP_RE, ""));
        i++;
      }
      out.push({ t: "quote", c: parseBlocks(body, depth + 1) });
      continue;
    }
    if (LIST_RE.test(line)) {
      let j = i;
      while (j < lines.length && LIST_RE.test(lines[j] ?? "")) j++;
      out.push(...parseList(lines.slice(i, j)));
      i = j;
      continue;
    }
    const align = tableAt(lines, i);
    if (align) {
      const head = (splitRow(line) ?? []).map((c) => parseInline(c, 0));
      const rows: Inline[][][] = [];
      let j = i + 2;
      while (j < lines.length && rows.length < MAX_ROWS && !isBlank(lines[j] ?? "")) {
        const cells = splitRow(lines[j] ?? "");
        if (!cells) break;
        rows.push(align.map((_, n) => parseInline(cells[n] ?? "", 0)));
        j++;
      }
      out.push({ t: "table", align, head, rows });
      i = j;
      continue;
    }
    let j = i + 1;
    while (j < lines.length && !startsBlock(lines, j)) j++;
    out.push({ t: "p", c: parseInline(lines.slice(i, j).map(trimWs).join("\n"), 0) });
    i = j;
  }
  return out;
}

/** The node tree of a message text. */
export function parseMarkdown(input: string): Block[] {
  if (input.length > MAX_INPUT) return [{ t: "p", c: input ? [{ t: "text", v: input }] : [] }];
  return parseBlocks(input.replace(/\r\n?/g, "\n").split("\n"), 0);
}

/** Whether the tree holds anything beyond plain text, so a send is worth marking as Markdown. */
export function usesMarkdown(blocks: readonly Block[]): boolean {
  const inlineUses = (nodes: readonly Inline[]): boolean => nodes.some((n) => n.t !== "text" && n.t !== "br" && n.t !== "mention");
  return blocks.some((b) => b.t !== "p" || inlineUses(b.c));
}
