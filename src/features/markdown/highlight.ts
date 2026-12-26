/**
 * Syntax colouring of code blocks: colours only, the font
 * stays SN Pro. One small tokenizer for the usual families, no dependency;
 * the code block loads it on first use. Unknown languages stay uncoloured.
 */

export type TokenKind = "plain" | "keyword" | "string" | "comment" | "number" | "literal" | "type";
export interface Token {
  kind: TokenKind;
  text: string;
}

interface Lang {
  words: ReadonlySet<string>;
  literals: ReadonlySet<string>;
  line: readonly string[];
  block?: readonly [string, string];
  quotes: string;
  /** Capitalised names are types. */
  types?: boolean;
}

const set = (s: string): ReadonlySet<string> => new Set(s.split(" "));
const CLIKE = "if else for while do switch case break continue return fn func function def class struct enum interface trait impl type typealias let var val const static final public private protected internal override abstract import export from package use mod pub new this self super async await try catch finally throw throws in is as match where when object companion data sealed open lateinit suspend yield extends implements namespace using void int long short byte char float double bool boolean string unsigned signed mut ref dyn crate extern unsafe";
const C_LITERALS = "true false null nil undefined None NaN Infinity";

const CLIKE_LANG: Lang = { words: set(CLIKE), literals: set(C_LITERALS), line: ["//"], block: ["/*", "*/"], quotes: "\"'`", types: true };
const PYTHON: Lang = {
  words: set("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case"),
  literals: set("True False None"),
  line: ["#"],
  quotes: "\"'",
  types: true
};
const SHELL: Lang = {
  words: set("if then else elif fi for while until do done case esac in function select time export local readonly return exit cd echo set unset source alias sudo"),
  literals: set("true false"),
  line: ["#"],
  quotes: "\"'`"
};
const SQL: Lang = {
  words: set("select from where and or not insert into values update set delete create table alter drop index join left right inner outer full on group by order having limit offset as distinct union all primary key foreign references default unique check in is like between exists case when then else end begin commit rollback with"),
  literals: set("true false null"),
  line: ["--"],
  block: ["/*", "*/"],
  quotes: "\"'"
};
const JSON_LANG: Lang = { words: set(""), literals: set("true false null"), line: [], quotes: "\"" };
const MARKUP: Lang = { words: set(""), literals: set(""), line: [], block: ["<!--", "-->"], quotes: "\"'" };
const CSS: Lang = { words: set("important media import font-face keyframes supports layer"), literals: set("none auto inherit initial unset"), line: [], block: ["/*", "*/"], quotes: "\"'" };

const LANGS: Readonly<Record<string, Lang>> = {
  js: CLIKE_LANG, jsx: CLIKE_LANG, ts: CLIKE_LANG, tsx: CLIKE_LANG, javascript: CLIKE_LANG, typescript: CLIKE_LANG,
  rust: CLIKE_LANG, rs: CLIKE_LANG, kotlin: CLIKE_LANG, kt: CLIKE_LANG, java: CLIKE_LANG, c: CLIKE_LANG, cpp: CLIKE_LANG,
  "c++": CLIKE_LANG, h: CLIKE_LANG, cs: CLIKE_LANG, csharp: CLIKE_LANG, go: CLIKE_LANG, swift: CLIKE_LANG, php: CLIKE_LANG,
  dart: CLIKE_LANG, scala: CLIKE_LANG,
  py: PYTHON, python: PYTHON,
  sh: SHELL, bash: SHELL, shell: SHELL, zsh: SHELL, toml: SHELL, yaml: SHELL, yml: SHELL, ruby: SHELL, rb: SHELL,
  sql: SQL, json: JSON_LANG,
  html: MARKUP, xml: MARKUP, svg: MARKUP,
  css: CSS
};

/** Longer code is shown uncoloured. */
export const MAX_HIGHLIGHT = 8000;

export function canHighlight(lang: string): boolean {
  return Object.hasOwn(LANGS, lang);
}

/** The tokens of `code` (their texts joined give `code` back); one plain token when there is no colouring. */
export function highlight(lang: string, code: string): Token[] {
  const spec = Object.hasOwn(LANGS, lang) ? LANGS[lang] : undefined;
  if (!spec || code.length > MAX_HIGHLIGHT) return [{ kind: "plain", text: code }];
  const out: Token[] = [];
  const push = (kind: TokenKind, text: string): void => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  while (i < code.length) {
    const c = code[i] ?? "";
    const line = spec.line.find((l) => code.startsWith(l, i));
    if (line) {
      const end = code.indexOf("\n", i);
      const stop = end < 0 ? code.length : end;
      push("comment", code.slice(i, stop));
      i = stop;
    } else if (spec.block && code.startsWith(spec.block[0], i)) {
      const end = code.indexOf(spec.block[1], i + spec.block[0].length);
      const stop = end < 0 ? code.length : end + spec.block[1].length;
      push("comment", code.slice(i, stop));
      i = stop;
    } else if (spec.quotes.includes(c)) {
      let j = i + 1;
      while (j < code.length && code[j] !== c && (c === "`" || code[j] !== "\n")) j += code[j] === "\\" ? 2 : 1;
      const stop = Math.min(code.length, j + 1);
      push("string", code.slice(i, stop));
      i = stop;
    } else if (/[0-9]/.test(c)) {
      const m = /^(?:0[xX][0-9a-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[A-Za-z]{0,3}/.exec(code.slice(i, i + 40));
      const text = m?.[0] ?? c;
      push("number", text);
      i += text.length;
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < code.length && /[\w$]/.test(code[j] ?? "")) j++;
      const word = code.slice(i, j);
      push(spec.words.has(word) ? "keyword" : spec.literals.has(word) ? "literal" : spec.types && /^[A-Z]/.test(word) ? "type" : "plain", word);
      i = j;
    } else {
      push("plain", c);
      i++;
    }
  }
  return out;
}
