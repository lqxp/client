/**
 * Handlers of the controls `renderMarkdown` emits (code-block Copy button,
 * `||spoiler||`). The markup arrives through `v-safe-html`, so the element
 * holding it listens once and finds the control from the event target.
 */

export interface MarkdownActionLabels {
  copy: string;
  copyCode: string;
  copied: string;
  copyFailed: string;
}

/** How long the button says "Copied" (or that it failed). */
const CONFIRM_MS = 2000;
const resets = new WeakMap<HTMLButtonElement, ReturnType<typeof setTimeout>>();

function showCopyState(button: HTMLButtonElement, text: string, label: string, copied: boolean): void {
  const caption = button.querySelector("span");
  if (caption) caption.textContent = text;
  button.setAttribute("aria-label", label);
  button.classList.toggle("is-copied", copied);
}

async function copyCode(button: HTMLButtonElement, labels: MarkdownActionLabels): Promise<void> {
  const code = button.closest(".codeblock")?.querySelector("pre code")?.textContent ?? "";
  let copied = true;
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    // Refused permission or no focus: the button says so instead.
    copied = false;
  }
  const text = copied ? labels.copied : labels.copyFailed;
  showCopyState(button, text, text, copied);
  clearTimeout(resets.get(button));
  resets.set(button, setTimeout(() => showCopyState(button, labels.copy, labels.copyCode, false), CONFIRM_MS));
}

/**
 * Opened for good: the span drops its button role and label so a screen
 * reader reads the words, and stays focusable (out of the tab order) so the
 * focus does not fall back to the page.
 */
function reveal(spoiler: Element): void {
  spoiler.classList.add("is-revealed");
  spoiler.removeAttribute("role");
  spoiler.removeAttribute("aria-label");
  spoiler.setAttribute("tabindex", "-1");
}

export function markdownClick(event: MouseEvent, labels: MarkdownActionLabels): void {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-code-copy]");
  if (button instanceof HTMLButtonElement) {
    void copyCode(button, labels);
    return;
  }
  const spoiler = event.target.closest("[data-spoiler]:not(.is-revealed)");
  if (spoiler) reveal(spoiler);
}

export function markdownKeydown(event: KeyboardEvent): void {
  if ((event.key !== "Enter" && event.key !== " ") || !(event.target instanceof Element)) return;
  const spoiler = event.target.closest("[data-spoiler]:not(.is-revealed)");
  if (!spoiler) return;
  // Space would scroll the feed and Enter reach the bubble's own keys.
  event.preventDefault();
  event.stopPropagation();
  reveal(spoiler);
}
