/**
 * What a viewer does with someone's shared screen: fit or fill, zoom and
 * pan (buttons, ctrl+wheel and trackpad pinch, two fingers, drag),
 * fullscreen and pop-out. All local: nothing of it reaches the sharer.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, type Ref } from "vue";
import { clampPan, clampZoom, zoomAt, zoomStep, type View } from "./screenZoom";

export function useScreenView(tile: Ref<HTMLElement | null>, video: Ref<HTMLVideoElement | null>, start: { fill?: boolean; zoom?: number } = {}) {
  const view = reactive<View>({ zoom: clampZoom(start.zoom ?? 1), x: 0, y: 0 });
  const fill = ref(start.fill === true);
  const fullscreen = ref(false);
  const popped = ref(false);
  const popOutSupported = typeof document !== "undefined" && document.pictureInPictureEnabled === true && typeof HTMLVideoElement.prototype.requestPictureInPicture === "function";

  const size = () => ({ width: tile.value?.clientWidth ?? 0, height: tile.value?.clientHeight ?? 0 });
  const set = (next: View): void => {
    view.zoom = next.zoom;
    view.x = next.x;
    view.y = next.y;
  };
  const zoomTo = (zoom: number, at = { x: 0, y: 0 }): void => set(zoomAt(view, zoom, at, size()));
  /** Pointer position from the tile's centre. */
  const fromCentre = (event: { clientX: number; clientY: number }) => {
    const box = tile.value?.getBoundingClientRect();
    return box ? { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 } : { x: 0, y: 0 };
  };

  const zoomIn = (): void => zoomTo(zoomStep(view.zoom, 1));
  const zoomOut = (): void => zoomTo(zoomStep(view.zoom, -1));
  const reset = (): void => set({ zoom: 1, x: 0, y: 0 });
  const toggleFit = (): void => {
    fill.value = !fill.value;
  };

  function onWheel(event: WheelEvent): void {
    // A trackpad pinch arrives as a wheel with ctrl held; a plain wheel scrolls the page as usual.
    if (!event.ctrlKey) return;
    event.preventDefault();
    zoomTo(view.zoom * Math.exp(-event.deltaY * 0.01), fromCentre(event));
  }

  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  function onPointerDown(event: PointerEvent): void {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!(event.currentTarget instanceof HTMLElement)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }
  }
  function onPointerMove(event: PointerEvent): void {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, now);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      if (!a || !b || pinch === 0) return;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo(view.zoom * (distance / pinch), fromCentre({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
      pinch = distance;
    } else if (view.zoom > 1) {
      const pan = clampPan({ x: view.x + now.x - last.x, y: view.y + now.y - last.y }, view.zoom, size());
      view.x = pan.x;
      view.y = pan.y;
    }
  }
  function onPointerEnd(event: PointerEvent): void {
    pointers.delete(event.pointerId);
    pinch = 0;
  }

  async function toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await tile.value?.requestFullscreen();
    } catch {
      // The browser refused (no user gesture, policy): the tile stays as it is.
    }
  }
  async function popOut(): Promise<void> {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.value?.requestPictureInPicture();
    } catch {
      // The video has no frame yet, or the browser refused.
    }
  }

  const sync = (): void => {
    fullscreen.value = document.fullscreenElement === tile.value && tile.value !== null;
    popped.value = document.pictureInPictureElement === video.value && video.value !== null;
  };
  onMounted(() => {
    document.addEventListener("fullscreenchange", sync);
    video.value?.addEventListener("enterpictureinpicture", sync);
    video.value?.addEventListener("leavepictureinpicture", sync);
  });
  onBeforeUnmount(() => {
    document.removeEventListener("fullscreenchange", sync);
    if (document.fullscreenElement === tile.value) void document.exitFullscreen().catch(() => undefined);
  });

  const style = computed(() => (view.zoom === 1 ? undefined : { transform: `translate(${view.x}px, ${view.y}px) scale(${clampZoom(view.zoom)})` }));
  return { view, fill, fullscreen, popped, popOutSupported, style, zoomIn, zoomOut, reset, toggleFit, toggleFullscreen, popOut, onWheel, onPointerDown, onPointerMove, onPointerEnd };
}
