import { found } from "./snippet";

/** Puts the message back as it was. */
let undo: (() => void) | null = null;

/**
 * Marks the words found inside a message of the open chat; null: no more marks.
 * The same `.find-mark` as in the results (a CSS highlight can have no corners).
 * The page's own text nodes stay, emptied, so that what draws them finds them.
 */
export function markWords(message: string | null, words = ""): void {
  undo?.();
  undo = null;
  const box = message && words ? document.querySelector(`[data-message-id="${CSS.escape(message)}"]`) : null;
  const text = box?.querySelector(".bubble__text");
  if (!text) return;
  const nodes: Text[] = [];
  const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) if (node instanceof Text) nodes.push(node);
  const changed: { node: Text; data: string; pieces: ChildNode[] }[] = [];
  for (const node of nodes) {
    const data = node.data;
    const marks = found(data, words);
    if (!marks.includes(true)) continue;
    const pieces: ChildNode[] = [];
    for (let from = 0, to = 0; from < data.length; from = to) {
      while (to < data.length && marks[to] === marks[from]) to += 1;
      const piece = document.createTextNode(data.slice(from, to));
      if (!marks[from]) pieces.push(piece);
      else {
        const mark = document.createElement("mark");
        mark.className = "find-mark";
        mark.append(piece);
        pieces.push(mark);
      }
    }
    node.after(...pieces);
    node.data = "";
    changed.push({ node, data, pieces });
  }
  if (!changed.length) return;
  // The message drawn again (an edit): the marks go, the new text stays.
  const redrawn = new MutationObserver(() => markWords(null));
  redrawn.observe(text, { subtree: true, childList: true, characterData: true });
  undo = () => {
    redrawn.disconnect();
    for (const { node, data, pieces } of changed) {
      for (const piece of pieces) piece.remove();
      if (node.data === "") node.data = data;
    }
  };
}
