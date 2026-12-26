/**
 * The one tooltip of the page: a manual popover in the top layer, so it
 * never takes part in layout (no scrollbar, no overflow, no clipping by a
 * scrolling ancestor). Placed above its trigger, flipped below when the top
 * has no room, shifted to stay inside the window. Hidden on scroll, on
 * Escape, when the trigger loses focus or the pointer, and when the window
 * loses focus; the pointer may move onto it (WCAG 1.4.13).
 */
import { shallowRef } from "vue";

/** Id of the shared element, the `aria-describedby` of the trigger that shows it. */
export const TOOLTIP_ID = "m3-tooltip";
const GAP = 4;
const MARGIN = 8;
/** Time to move the pointer from the trigger onto the tooltip. */
const LEAVE_MS = 100;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/** Top-left corner of a `tip` for a trigger at `anchor`, inside a `view`, in CSS pixels. */
export function placeTooltip(anchor: Box, tip: { width: number; height: number }, view: { width: number; height: number }): { x: number; y: number } {
  const above = anchor.top - GAP - tip.height;
  const y = above >= MARGIN ? above : anchor.bottom + GAP;
  const x = (anchor.left + anchor.right) / 2 - tip.width / 2;
  return { x: clamp(x, MARGIN, Math.max(MARGIN, view.width - MARGIN - tip.width)), y: clamp(y, MARGIN, Math.max(MARGIN, view.height - MARGIN - tip.height)) };
}

/** The trigger the tooltip shows for (Tooltip.vue sets aria-describedby from it). */
export const tooltipOwner = shallowRef<HTMLElement | null>(null);

let layer: HTMLElement | null = null;
let leaveTimer: ReturnType<typeof setTimeout> | undefined;

function element(): HTMLElement {
  if (layer?.isConnected) return layer;
  layer = document.createElement("div");
  layer.id = TOOLTIP_ID;
  layer.setAttribute("role", "tooltip");
  layer.setAttribute("popover", "manual");
  layer.className = "m3-tooltip motion-state";
  layer.addEventListener("pointerenter", () => clearTimeout(leaveTimer));
  layer.addEventListener("pointerleave", () => leaveTooltip());
  document.body.append(layer);
  return layer;
}

/** Escape closes the tooltip only, before a sheet or menu under it sees the key. */
const onKey = (event: KeyboardEvent): void => {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  event.preventDefault();
  hideTooltip();
};
const onAway = (): void => hideTooltip();

export function showTooltip(anchor: HTMLElement, text: string, subhead = ""): void {
  clearTimeout(leaveTimer);
  const el = element();
  el.replaceChildren();
  el.classList.toggle("m3-tooltip--rich", subhead !== "");
  if (subhead) {
    const head = document.createElement("span");
    head.className = "m3-tooltip__subhead";
    head.textContent = subhead;
    el.append(head);
  }
  const body = document.createElement("span");
  body.textContent = text;
  el.append(body);
  if (!el.matches(":popover-open")) el.showPopover();
  // The wrapper is an inline span: its trigger's box is the one to stay clear of.
  const { x, y } = placeTooltip((anchor.firstElementChild ?? anchor).getBoundingClientRect(), el.getBoundingClientRect(), { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight });
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  tooltipOwner.value = anchor;
  window.addEventListener("keydown", onKey, { capture: true });
  window.addEventListener("scroll", onAway, { capture: true, passive: true });
  window.addEventListener("blur", onAway);
}

/** Hides it, or only when it shows for `anchor`. */
export function hideTooltip(anchor?: HTMLElement): void {
  if (anchor && tooltipOwner.value !== anchor) return;
  clearTimeout(leaveTimer);
  if (layer?.matches(":popover-open")) layer.hidePopover();
  tooltipOwner.value = null;
  window.removeEventListener("keydown", onKey, { capture: true });
  window.removeEventListener("scroll", onAway, { capture: true });
  window.removeEventListener("blur", onAway);
}

/** The pointer left the trigger or the tooltip: hide unless it reaches the other one soon. */
export function leaveTooltip(anchor?: HTMLElement): void {
  if (anchor && tooltipOwner.value !== anchor) return;
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => hideTooltip(), LEAVE_MS);
}
