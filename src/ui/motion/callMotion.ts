/**
 * The two moves of a call that no CSS transition can make: the ringing card
 * opens into the call, and faces go to their new size and place when someone
 * joins, leaves or takes the large place (really resized, so no picture is ever stretched). Timing
 * is the motion tokens'; nothing moves under reduced motion or motion "Off".
 */
import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from "vue";
import { reducedMotion } from "@/ui/motion/spring";

/** The options of an animation on the default spatial spring, or null when nothing may move. */
function spatial(el: HTMLElement): KeyframeAnimationOptions | null {
  if (reducedMotion() || document.documentElement.dataset["motion"] === "off") return null;
  const style = getComputedStyle(el);
  const duration = parseFloat(style.getPropertyValue("--m-expressive-default-spatial-duration"));
  return { duration, easing: style.getPropertyValue("--m-expressive-default-spatial") || "ease" };
}

/**
 * While `on`, the app makes room at its top edge for `el`, a layer of its own
 * height there (a docked call, a ringing one on a computer).
 */
export function usePush(el: Ref<HTMLElement | null>, on: () => boolean): void {
  let height = 0;
  const push = (to: number): void => {
    if (to === height) return;
    const app = document.querySelector<HTMLElement>(".app-shell");
    const options = app && spatial(app);
    if (app && options) app.animate([{ paddingBlockStart: `${height}px` }, { paddingBlockStart: `${to}px` }], options);
    height = to;
    if (to) document.documentElement.style.setProperty("--call-top", `${to}px`);
    else document.documentElement.style.removeProperty("--call-top");
  };
  const read = (): void => push(on() && el.value ? Math.round(el.value.getBoundingClientRect().height) : 0);
  const watched = typeof ResizeObserver === "function" ? new ResizeObserver(read) : null;
  onMounted(() => {
    if (el.value) watched?.observe(el.value);
    read();
  });
  watch(on, read, { flush: "post" });
  onBeforeUnmount(() => {
    watched?.disconnect();
    push(0);
  });
}
/** A layer that comes down from the top edge. */
export function comeDown(el: HTMLElement): void {
  const options = spatial(el);
  if (options) el.animate([{ translate: "0 -100%" }, { translate: "0 0" }], options);
}

/** Where the card rang; read once, and only by the call that replaces it at once. */
let rang: { box: DOMRect; radius: string; at: number } | null = null;

export function leaveRing(card: HTMLElement): void {
  rang = { box: card.getBoundingClientRect(), radius: getComputedStyle(card).borderTopLeftRadius, at: performance.now() };
}

export function openFromRing(room: HTMLElement): void {
  const from = rang;
  rang = null;
  const options = spatial(room);
  if (!from || !options || performance.now() - from.at > 500) return;
  const { top, left, right, bottom } = from.box;
  room.animate([{ clipPath: `inset(${top}px ${innerWidth - right}px ${innerHeight - bottom}px ${left}px round ${from.radius})` }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], options);
}

// A length, so that a face grows and shrinks by it.
try {
  if (typeof CSS !== "undefined") CSS.registerProperty?.({ name: "--_d", syntax: "<length>", inherits: true, initialValue: "0px" });
} catch {
  // Registered already.
}

const GLIDE = "call-glide";

/** Moves the faces from where they were to their new places whenever `who` changes; they are placed by their middle. */
export function useGlide(root: Ref<HTMLElement | null>, who: () => string): void {
  const tiles = (): HTMLElement[] => [...(root.value?.querySelectorAll<HTMLElement>(".call-room__grid > [data-call-tile]") ?? [])];
  // Runs before the page is patched: the boxes read here are the old ones.
  watch(who, async () => {
    const before = new Map(tiles().map((tile) => [tile.dataset["callTile"], { box: tile.getBoundingClientRect(), d: tile.style.getPropertyValue("--_d") }]));
    await nextTick();
    for (const tile of tiles()) {
      const options = spatial(tile);
      if (!options) return;
      for (const running of tile.getAnimations()) if (running.id === GLIDE) running.cancel();
      const was = before.get(tile.dataset["callTile"]);
      const now = tile.getBoundingClientRect();
      const frames: Keyframe[] = was
        ? [{ "--_d": was.d, translate: `${was.box.left + was.box.width / 2 - now.left - now.width / 2}px ${was.box.top - now.top}px` }, { "--_d": tile.style.getPropertyValue("--_d"), translate: "0px 0px" }]
        : [{ opacity: 0 }, { opacity: 1 }];
      tile.animate(frames, { ...options, id: GLIDE });
    }
  });
}
