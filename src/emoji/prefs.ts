/**
 * Emoji picker preferences (recently used, skin tone), shared by the picker
 * and the `:shortcode:` suggestions. The core keeps them in its state,
 * sealed in the vault with it, never in Web Storage: what a person
 * reacts with is not for the page's storage. Loaded once per account shown.
 */
import { ref } from "vue";
import type { AccountId, Emoji, EmojiPrefs } from "@/qxp2/protocol";
import { shownAccount } from "@/qxp2/store/shown";
import { SKIN_TONES } from "./names";

export const MAX_RECENT = 24;

/** The modifier of tone `n` (1 to 5), "" for the default. */
export function toneChar(n: number): string {
  return SKIN_TONES[n - 1] ?? "";
}

/** The core's number of a tone modifier, 0 for anything else. */
export function toneIndex(tone: string): number {
  return tone ? SKIN_TONES.findIndex((t) => t === tone) + 1 : 0;
}

const recent = ref<Emoji[]>([]);
const tone = ref("");
/** The account they were read from; `undefined` before the first read. */
let loadedFor: AccountId | null | undefined;

async function apply(args: { use: Emoji | null; tone: number | null; clear: boolean }): Promise<void> {
  const account = shownAccount();
  try {
    // Loaded on use: the worker module needs the bundler (not the unit tests).
    const prefs: EmojiPrefs = await (await import("@/qxp2/client")).call("emoji.prefs", { account, ...args });
    if (account !== shownAccount()) return;
    recent.value = prefs.recent;
    tone.value = toneChar(prefs.tone);
  } catch {
    // No account open (locked or not started): the choice lasts until the page closes.
  }
}

/** The shared preferences, read from the core the first time. */
export function useEmojiPrefs(): { recent: typeof recent; tone: typeof tone; use: (emoji: Emoji) => void; setTone: (tone: string) => void } {
  if (loadedFor !== shownAccount()) {
    loadedFor = shownAccount();
    recent.value = [];
    tone.value = "";
    void apply({ use: null, tone: null, clear: false });
  }
  return {
    recent,
    tone,
    use: (emoji) => {
      recent.value = [emoji, ...recent.value.filter((e) => e !== emoji)].slice(0, MAX_RECENT);
      void apply({ use: emoji, tone: null, clear: false });
    },
    setTone: (next) => {
      tone.value = next;
      void apply({ use: null, tone: toneIndex(next), clear: false });
    }
  };
}
