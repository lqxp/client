/** What a form asks of its fields, and the first words of why a field is refused (shared by onboarding and the password change). */
export const MIN_LOGIN = 2;
export const MIN_PASSWORD = 10;
export const WORD_COUNT = 24;

export type Field = "login" | "words" | "current" | "password" | "confirm";
/** An i18n key under `shell.onboarding.err` and the count it is told. */
export interface Problem {
  field: Field;
  key: "login" | "loginSpace" | "words" | "password" | "enterPassword" | "mismatch";
  count?: number;
}

export interface Values {
  login?: string;
  words?: string;
  /** The password being typed; `newPassword` says whether it is a new one (length and confirmation apply). */
  password: string;
  confirm?: string;
  newPassword: boolean;
  /** The current password of a password change, which has its own field. */
  current?: string;
}

/** The words of a pasted file: without its title line and its numbers ("QxChat", "1. harbor"), as the app writes them. */
export const plainWords = (text: string): string => text.replace(/^\s*qxchat\b/i, " ").replace(/[\d.,;:]+/g, " ").trim();
export const wordsIn = (words: string): number => words.trim().split(/\s+/).filter(Boolean).length;

export interface Check extends Problem {
  met: boolean;
}

/** Every rule of the form, in the order the form shows them, each with whether it holds now. */
export function checks(v: Values): Check[] {
  const out: Check[] = [];
  if (v.login !== undefined) out.push({ field: "login", key: "login", count: MIN_LOGIN, met: v.login.trim().length >= MIN_LOGIN });
  // The server refuses a login with a space in it (`valid_login`); only a broken rule adds its row.
  if (v.login !== undefined && /[\s\p{Cc}]/u.test(v.login.trim())) out.push({ field: "login", key: "loginSpace", met: false });
  if (v.words !== undefined) out.push({ field: "words", key: "words", count: WORD_COUNT, met: wordsIn(v.words) === WORD_COUNT });
  if (v.current !== undefined) out.push({ field: "current", key: "enterPassword", met: v.current !== "" });
  if (v.newPassword) {
    out.push({ field: "password", key: "password", count: MIN_PASSWORD, met: v.password.length >= MIN_PASSWORD });
    out.push({ field: "confirm", key: "mismatch", met: v.password !== "" && v.confirm === v.password });
  } else out.push({ field: "password", key: "enterPassword", met: v.password !== "" });
  return out;
}

/** The rules that do not hold: the fields to refuse. An empty confirmation of an empty password is no mismatch, the length rule says it. */
export function problems(v: Values): Problem[] {
  return checks(v).filter((c) => !c.met && !(c.key === "mismatch" && v.password === "" && !v.confirm));
}

/** The text of a refusal, for the field's error line. */
export function problemText(t: (key: string, params?: Record<string, string>) => string, p: Problem): string {
  if (p.key === "mismatch") return t("shell.onboarding.mismatch");
  return t(`shell.onboarding.err.${p.key}`, p.count === undefined ? {} : { count: String(p.count) });
}

/** The text of a checklist row. */
export function ruleText(t: (key: string, params?: Record<string, string>) => string, c: Check): string {
  const count = c.count === undefined ? {} : { count: String(c.count) };
  if (c.key === "mismatch") return t("shell.onboarding.rules.match");
  if (c.key === "password") return t("shell.onboarding.rules.length", count);
  if (c.key === "words") return t("shell.onboarding.rules.words", count);
  return t(`shell.onboarding.err.${c.key}`, count);
}
