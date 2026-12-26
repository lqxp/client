/** The profile's colour as the browser paints it, and the theme: what its sheets and tab are toned from. */
import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from "vue";
import type { Theme } from "./tones";

/** `element` holds the colour as its `color`. */
export function useHue(element: Readonly<Ref<HTMLElement | null>>, colour: () => string): { hue: Ref<string>; theme: Ref<Theme> } {
  const theme = ref<Theme>("dark");
  const hue = ref("#808080");
  function read(): void {
    theme.value = document.documentElement.dataset["theme"] === "light" ? "light" : "dark";
    const el = element.value;
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!el || !context) return;
    // Any CSS colour, turned into channels by painting it.
    context.fillStyle = getComputedStyle(el).color;
    context.fillRect(0, 0, 1, 1);
    hue.value = "#" + [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  let watched: MutationObserver | undefined;
  onMounted(() => {
    read();
    watched = new MutationObserver(read);
    watched.observe(document.documentElement, { attributes: true });
  });
  onBeforeUnmount(() => watched?.disconnect());
  watch([element, colour], () => void nextTick(read));
  return { hue, theme };
}
