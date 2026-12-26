import { onBeforeUnmount, ref, watch, type Ref } from "vue";

/** Whether the page is shown, for every timer that only updates what is seen. */
export const pageVisible = ref(typeof document === "undefined" || document.visibilityState === "visible");
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => (pageVisible.value = document.visibilityState === "visible"));

/**
 * Date.now(), refreshed every second while `active` holds and the page is
 * shown. A hidden tab wakes nothing; it catches up when shown again.
 */
export function useNow(active: () => boolean): Ref<number> {
  const now = ref(Date.now());
  let tick: ReturnType<typeof setInterval> | null = null;
  const stop = (): void => {
    if (tick !== null) clearInterval(tick);
    tick = null;
  };
  watch(
    () => active() && pageVisible.value,
    (on) => {
      stop();
      now.value = Date.now();
      if (on) tick = setInterval(() => (now.value = Date.now()), 1000);
    },
    { immediate: true }
  );
  onBeforeUnmount(stop);
  return now;
}
