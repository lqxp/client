import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";

const shown = new WeakMap<Element, Ref<boolean>>();
const observer =
  typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const on = shown.get(entry.target);
          if (on) on.value = entry.isIntersecting;
        }
      });

/** False while `el` is off screen: a looping indicator pauses there (one observer for all). */
export function useOnScreen(el: Ref<Element | null>): Ref<boolean> {
  const on = ref(true);
  onMounted(() => {
    if (!el.value || !observer) return;
    shown.set(el.value, on);
    observer.observe(el.value);
  });
  onBeforeUnmount(() => {
    if (el.value) observer?.unobserve(el.value);
  });
  return on;
}
