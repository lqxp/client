import { ref, shallowRef } from "vue";

/** What the "Your @" page asks of the server. */
export interface AtNames {
  /** An indication while typing; `claim` decides. */
  check: (name: string) => Promise<"free" | "taken" | "reserved">;
  claim: (name: string) => Promise<void>;
}

/** Set once the server offers names; null: sign-up ends with the 24 words. */
export const atNames = shallowRef<AtNames | null>(null);
/** The sign-up has reached the page. */
export const atDue = ref(false);

/** 3 characters at least, letters, digits, `_` and `.`; begins and ends with a letter or a digit; never two signs in a row. */
export const isAtName = (name: string): boolean => name.length >= 3 && /^[a-z0-9]+(?:[_.][a-z0-9]+)*$/i.test(name);
