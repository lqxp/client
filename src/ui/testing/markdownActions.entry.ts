/** Browser entry of the markdown action tests (bundled by `markdownActions.browser.test.ts`). */
import { renderMarkdown } from "@/utils/markdown";
import { markdownClick, markdownKeydown, type MarkdownActionLabels } from "../markdownActions";

declare global {
  interface Window {
    __outerKeys?: number;
  }
}

const LABELS: MarkdownActionLabels = { copy: "Copy", copyCode: "Copy code", copied: "Copied", copyFailed: "Copy failed" };

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
const html = renderMarkdown("```js\nlet a = 1 < 2;\nreturn a;\n```\none ||first|| two ||second|| three ||third||", {
  isKnownMention: () => false,
  labels: { copyCode: LABELS.copyCode, copy: LABELS.copy, spoilerHidden: "Hidden text" }
});
root.innerHTML = html;
root.querySelectorAll("[data-spoiler]").forEach((el, i) => el.setAttribute("data-test-id", `s${i}`));
// Tall enough that an unhandled Space would scroll the page.
root.insertAdjacentHTML("beforeend", '<div style="height: 300vh"></div>');
root.addEventListener("click", (event) => markdownClick(event, LABELS));
root.addEventListener("keydown", markdownKeydown);
window.__outerKeys = 0;
document.addEventListener("keydown", () => (window.__outerKeys = (window.__outerKeys ?? 0) + 1));
