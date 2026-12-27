/** What the pages of arrival hand to each other. Memory only: nothing here is written, logged or sent. */
import { onScopeDispose, ref, watch, type Ref } from "vue";
import type { AccountId } from "@/qxp2/protocol";

/** "Use my 24 words" of the lock: the new entry's arrival opens on them, once. */
export const startAtWords = ref(false);

const held = ref("");
/**
 * The password just chosen, from the creation of the account until its 24
 * words are registered: that logs in again. Dropped as soon as they are,
 * and when the page is left or the account closed.
 */
export const heldPassword = {
  keep: (password: string): void => {
    held.value = password;
  },
  get: (): string => held.value,
  drop: (): void => {
    held.value = "";
  },
};
if (typeof window !== "undefined") window.addEventListener("pagehide", heldPassword.drop);

/** The account whose 24 words are on the page: it stays there although the server already has them. */
export const wordsShownFor = ref<AccountId | null>();

/** The words on the page are to replace the account's present ones: asked for in Settings, and can be left. */
export const replacingWords = ref(false);

/** The picture chosen at sign-up could not be saved: said over the chats. */
export const photoFailed = ref(false);

/** True once `busy` has lasted 0.3 s: shorter work shows no cube. */
export function useSlow(busy: Ref<boolean>): Ref<boolean> {
  const slow = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(busy, (on) => {
    clearTimeout(timer);
    slow.value = false;
    if (on) timer = setTimeout(() => (slow.value = true), 300);
  });
  onScopeDispose(() => clearTimeout(timer));
  return slow;
}

declare global {
  interface Window {
    /** Chromium only: resolves when the person has chosen where the file goes. */
    showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;
  }
}

/** Hands a text file to the browser's downloads. */
export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Saves a text file. False when the person closed the file window; throws
 * when it could not be written.
 * without that window (Firefox, Safari) a download that the person
 * then cancels cannot be seen; the page can say no more than "handed over".
 */
export async function saveText(name: string, text: string): Promise<boolean> {
  if (!window.showSaveFilePicker) {
    downloadText(name, text);
    return true;
  }
  let file: FileSystemFileHandle;
  try {
    file = await window.showSaveFilePicker({ suggestedName: name });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return false;
    // The press is too old for a file window (a slow network came between): the plain download needs none.
    if (error instanceof DOMException && error.name === "SecurityError") {
      downloadText(name, text);
      return true;
    }
    throw error;
  }
  const out = await file.createWritable();
  await out.write(text);
  await out.close();
  return true;
}
