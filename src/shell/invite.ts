/** An invitation link opened before login is kept (memory only) until the user is in. */
import { ref } from "vue";

export const pendingInvite = ref<string>("");

/** The invitation fragment of a pasted link or of the current address, or "" when none. */
export function hasInviteSecret(link: string): boolean {
  try {
    return /^#\/join\?invite=[A-Za-z0-9_-]{16,128}$/.test(new URL(link).hash);
  } catch {
    return false;
  }
}
