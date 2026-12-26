/**
 * Keyboard of a one-of-N group drawn without radio buttons (choice group,
 * selectable cards, swatches): one tab stop, the arrows move the focus and
 * select, Space and Enter select the focused option, as a native radio
 * group does.
 */

/** The option a key moves to among the enabled ones, wrapping; null for keys that do not move. */
export function nextRadioIndex(key: string, current: number, count: number, rtl = false): number | null {
  if (count === 0) return null;
  const forward = rtl ? "ArrowLeft" : "ArrowRight";
  const back = rtl ? "ArrowRight" : "ArrowLeft";
  switch (key) {
    case forward:
    case "ArrowDown":
      return (current + 1) % count;
    case back:
    case "ArrowUp":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/** The value that holds the group's tab stop: the selected one, else the first enabled one. */
export function tabStopValue<T>(options: readonly { value: T; disabled?: boolean | undefined }[], selected: T): T | undefined {
  return (options.find((o) => o.value === selected && !o.disabled) ?? options.find((o) => !o.disabled))?.value;
}

/** keydown handler for the element with role=radiogroup; selecting is the option's own click. */
export function onRadioGroupKey(event: KeyboardEvent): void {
  const group = event.currentTarget;
  if (!(group instanceof HTMLElement)) return;
  const radios = [...group.querySelectorAll<HTMLElement>("[role=radio]:not([aria-disabled=true])")];
  const current = radios.findIndex((el) => el === document.activeElement);
  if (current < 0) return;
  if (event.key === " " || event.key === "Enter") {
    event.preventDefault();
    radios[current]?.click();
    return;
  }
  const next = nextRadioIndex(event.key, current, radios.length, getComputedStyle(group).direction === "rtl");
  if (next === null) return;
  event.preventDefault();
  radios[next]?.focus();
  radios[next]?.click();
}
