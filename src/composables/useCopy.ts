import { ref } from "vue";

/**
 * Copy to the clipboard and remember which item went last, so a button can
 * show a check and a live region can say "Copied" (or that it failed).
 */
export function useCopy() {
  const copied = ref<string | null>(null);
  const failed = ref(false);
  async function copy(text: string, key = "default"): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      copied.value = key;
      failed.value = false;
    } catch {
      copied.value = null;
      failed.value = true;
    }
  }
  return { copied, failed, copy };
}
