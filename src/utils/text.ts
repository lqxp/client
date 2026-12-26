/**
 * Text of an untrusted value: strings as they are, numbers and booleans
 * written out, anything else (objects, arrays, null) the fallback. Never
 * the `[object Object]` of a blind `String(value)`.
 */
export function asText(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value === "" ? fallback : value;
  if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean") return String(value);
  return fallback;
}
