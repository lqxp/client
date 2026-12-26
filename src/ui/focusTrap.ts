/**
 * Keyboard focus of a modal (WCAG 2.1.2, 2.4.3): Tab and Shift+Tab cycle
 * through its own controls, and focus goes back to what opened it when it
 * closes. ModalShell uses `tabWithin`; a full-screen layer that is not in a
 * ModalShell (the call prejoin popover, the image viewer) uses `useModalFocus`.
 * A non-modal popover opened from the keyboard (the emoji picker, the attach
 * tray) uses `usePopoverFocus`.
 */
import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from "vue";

export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Handles a Tab `event` for `container`: wraps at its first and last control,
 * and brings back a focus that is outside it. `entry` counts as before the
 * first control (the panel focused to be announced).
 */
export function tabWithin(container: HTMLElement, event: KeyboardEvent, entry: Element | null = null): void {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const stops = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
  const first = stops[0];
  const last = stops[stops.length - 1];
  const at = document.activeElement;
  if (!first || !last) event.preventDefault();
  else if (!at || !container.contains(at)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && (at === first || at === container || at === entry)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && at === last) {
    event.preventDefault();
    first.focus();
  }
}

/** While mounted, `root` holds the keyboard; on unmount focus returns to what had it before. */
export function useModalFocus(root: Ref<HTMLElement | null>, initial?: () => HTMLElement | null | undefined): void {
  let returnTo: HTMLElement | null = null;
  const onKey = (event: KeyboardEvent): void => {
    if (root.value) tabWithin(root.value, event);
  };
  onMounted(() => {
    returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => {
      const el = root.value;
      if (el && !el.contains(document.activeElement)) (initial?.() ?? el.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true });
    });
  });
  onBeforeUnmount(() => {
    document.removeEventListener("keydown", onKey);
    if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    returnTo = null;
  });
}

/**
 * A popover opened from the keyboard (its opener showed :focus-visible) gets
 * the focus on its first control; when it closes and the focus was lost with
 * it, the focus goes back to the opener. A pointer opening moves nothing, so
 * no on-screen keyboard pops up on a phone. `restore()` gives the focus back
 * to the opener now and says whether there was one.
 */
export function usePopoverFocus(open: Ref<boolean>, root: () => HTMLElement | null | undefined): { restore: () => boolean } {
  let opener: HTMLElement | null = null;
  const restore = (): boolean => {
    const back = opener?.isConnected ? opener : null;
    opener = null;
    back?.focus({ preventScroll: true });
    return back !== null;
  };
  watch(open, (now) => {
    if (now) {
      const at = document.activeElement;
      opener = at instanceof HTMLElement && at.matches(":focus-visible") ? at : null;
      if (!opener) return;
      // The popover's content may load late (a lazy picker): look for it a few frames.
      let frames = 0;
      const look = (): void => {
        const first = root()?.querySelector<HTMLElement>(FOCUSABLE);
        if (first) first.focus({ preventScroll: true });
        else if (open.value && frames++ < 60) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    } else {
      void nextTick(() => {
        if (document.activeElement === document.body || document.activeElement === null) restore();
        else opener = null;
      });
    }
  });
  return { restore };
}
