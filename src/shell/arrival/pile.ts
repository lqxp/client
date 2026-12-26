/** What the sheets of the pile measure in the page: sizes that depend on the words, and where a sheet comes from. */

/** The waiting sheet just pressed: the next page grows out of it. */
let pressed: { left: number; top: number; ground: string } | null = null;

export function pressWay(way: HTMLElement): void {
  const { left, top } = way.getBoundingClientRect();
  pressed = { left, top, ground: getComputedStyle(way).backgroundColor };
}

/** The page that opens starts from that sheet, with its colour. Offsets, not the box: the page is already moving. */
export function comeFrom(page: HTMLElement): void {
  const sheet = page.querySelector<HTMLElement>(".pile__sheet");
  if (pressed && sheet) {
    const at = page.getBoundingClientRect();
    page.style.setProperty("--from-x", `${pressed.left - at.left - sheet.offsetLeft}px`);
    page.style.setProperty("--from-y", `${pressed.top - at.top - sheet.offsetTop}px`);
    page.style.setProperty("--from-ground", pressed.ground);
  }
  pressed = null;
}

const FIT = "--fit";
const over = (el: HTMLElement): number => (el.scrollWidth > el.clientWidth + 1 ? el.clientWidth / el.scrollWidth : 1);

/** A title keeps one line down to --fit-min, then wraps there (smaller again for four lines); its longest word always fits. */
function fitTitle(title: HTMLElement): void {
  const style = getComputedStyle(title);
  const least = Number(style.getPropertyValue("--fit-min")) || 1;
  title.style.setProperty(FIT, "1");
  title.style.whiteSpace = "nowrap";
  const line = over(title);
  title.style.setProperty(FIT, String(Math.max(line * 0.985, least)));
  if (line >= least) return;
  title.style.whiteSpace = "";
  if (title.offsetHeight > Number.parseFloat(style.lineHeight) * 3.5) title.style.setProperty(FIT, String(least * 0.89));
  const word = over(title);
  if (word < 1) title.style.setProperty(FIT, String(Number(title.style.getPropertyValue(FIT)) * word * 0.99));
}

/** Typed text and the words of a waiting sheet shrink until they fit. */
function fitWidth(el: HTMLElement): void {
  let fit = 1;
  el.style.setProperty(FIT, "1");
  // The bullets of a password do not shrink in exact proportion: measured again, three times at most.
  for (let i = 0; i < 3 && fit > 0.3 && over(el) < 1; i += 1) {
    fit = Math.max(0.3, fit * over(el) * 0.98);
    el.style.setProperty(FIT, String(fit));
  }
}

export function fitPage(page: HTMLElement): void {
  const title = page.querySelector<HTMLElement>(".pile__title-text");
  if (title) fitTitle(title);
  for (const el of page.querySelectorAll<HTMLElement>("input.big-field__input, .pile__way-text")) fitWidth(el);
}
