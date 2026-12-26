/**
 * The colour of a chat as the two custom properties `[data-sheet="chat"]`
 * reads (src/styles/sheets.css). It comes from the picture; until that is
 * read, and without one, from the initials' accent. Each picture is read
 * once, when the first surface that needs its colour is drawn.
 */
import { reactive } from "vue";
import { ACCENT_COLOURS, pickColour, sheetOf } from "@/design/chatColour";

const SIDE = 32;
/** By picture URL; "" while it is read, or when nothing can be read from it. */
// revoked blob URLs stay as keys (a few bytes per picture changed); empty it at logout if that ever counts.
const read = reactive(new Map<string, string>());
const sheets = new Map<string, { "--chat-dark": string; "--chat-light": string }>();

async function readPicture(src: string): Promise<void> {
  read.set(src, "");
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, SIDE, SIDE);
    read.set(src, pickColour(context.getImageData(0, 0, SIDE, SIDE).data) ?? "");
  } catch {
    // Not a picture, or gone: the accent stays.
  }
}

export function chatTint(src: string, accent: string): { "--chat-dark": string; "--chat-light": string } {
  if (src && !read.has(src)) void readPicture(src);
  const colour = (src && read.get(src)) || ACCENT_COLOURS[accent] || "#3b4950";
  let sheet = sheets.get(colour);
  if (!sheet) {
    const { dark, light } = sheetOf(colour);
    sheets.set(colour, (sheet = { "--chat-dark": dark, "--chat-light": light }));
  }
  return sheet;
}
