import type { InjectionKey, Ref } from "vue";

/**
 * Where sheets open: the body by default. A screen in the browser's top layer
 * (the call, a popover) provides itself, since nothing outside it can show above it.
 */
export const sheetHost: InjectionKey<Ref<HTMLElement | null>> = Symbol("sheetHost");
