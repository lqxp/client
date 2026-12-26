/**
 * Minimum strength of a vault passphrase. Separate from
 * `keyslot.ts` so the page can check it without loading Argon2id.
 */

export const MIN_PASSPHRASE_LENGTH = 12;
/** Rough lower bound of the passphrase's guessing entropy in bits. */
export const MIN_PASSPHRASE_BITS = 60;

/**
 * A conservative estimate: the alphabet size from the character classes in
 * use, raised to the length, with repeated characters counted once per run.
 * Not a promise of strength, only a floor that rejects short or uniform
 * passphrases: a short PIN only resists casual access.
 */
export function passphraseBits(passphrase: string): number {
  const chars = Array.from(passphrase.normalize("NFKC"));
  let alphabet = 0;
  if (chars.some((c) => /[a-z]/.test(c))) alphabet += 26;
  if (chars.some((c) => /[A-Z]/.test(c))) alphabet += 26;
  if (chars.some((c) => /[0-9]/.test(c))) alphabet += 10;
  if (chars.some((c) => /[ -/:-@[-`{-~]/.test(c))) alphabet += 33;
  if (chars.some((c) => (c.codePointAt(0) ?? 0) > 0x7f)) alphabet += 100;
  let effective = 0;
  for (let i = 0; i < chars.length; i++) if (i === 0 || chars[i] !== chars[i - 1]) effective += 1;
  return alphabet === 0 ? 0 : Math.floor(effective * Math.log2(alphabet));
}

export function acceptablePassphrase(passphrase: string): boolean {
  return Array.from(passphrase.normalize("NFKC")).length >= MIN_PASSPHRASE_LENGTH && passphraseBits(passphrase) >= MIN_PASSPHRASE_BITS;
}
