/**
 * Auto-lock: closes the vault after the chosen minutes without any
 * input on this page, or after the end of a voice recording. Only for accounts protected by a passphrase or a
 * security key (a device key cannot be "locked": it opens by itself).
 */
import { onBeforeUnmount, watch } from "vue";
import { session } from "@/qxp2/store/session";
import { beingRecorded } from "@/qxp2/store/unfinished";
import { shouldLock } from "./autoLockRule";

const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
const CHECK_MS = 5000;

export function useAutoLock(): void {
  let last = Date.now();
  let timer: ReturnType<typeof setInterval> | null = null;
  let locking = false;
  /** The time was up and the vault did not close: due until it does, whoever touches the page meanwhile. */
  let due = false;
  const touch = () => {
    last = Date.now();
  };
  const stop = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
    for (const name of ACTIVITY) window.removeEventListener(name, touch, true);
  };
  const minutes = () => {
    const vault = session.state.snapshot.vault;
    const lockable = session.state.snapshot.loggedIn && !vault.locked && (vault.passphrase || vault.webauthn !== null);
    return lockable ? vault.autoLockMinutes : null;
  };
  watch(
    minutes,
    (value) => {
      stop();
      due = false;
      if (value === null) return;
      touch();
      for (const name of ACTIVITY) window.addEventListener(name, touch, { capture: true, passive: true });
      timer = setInterval(() => {
        // The time counts again from the end of the recording.
        if (beingRecorded()) return touch();
        if (locking || !(due || shouldLock(minutes(), last, Date.now()))) return;
        locking = due = true;
        session.vault
          .lock()
          .catch((err: unknown) => console.error("Auto-lock failed:", err))
          .finally(() => (locking = false));
      }, CHECK_MS);
    },
    { immediate: true }
  );
  onBeforeUnmount(stop);
}
