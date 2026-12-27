// Every development screen (/screens/<name>, fixtures in screenFixtures.ts)
// in a real browser: axe finds no violation of any impact (contrast,
// names, roles, landmarks), in light and dark, at phone and desktop size;
// no request leaves the dev server. Text left on an inherited or hard-coded
// colour shows up here as unreadable in one of the two themes. No icon box
// grows past 48 px (an SVG without a size fills its container). No
// placeholder or label is wider than its box, and no text is clipped
// without an ellipsis (headers and subtitles included), at phone and desktop
// size. Every sign draws across at least half of its box (a
// one-bar glyph reads as a stray comma). No two call tiles overlap and no
// label covers an avatar, so the self view never hides someone else. The
// self tile shows your own initials, not those of "You". A poll is its
// bubble: one card on surface colours, as wide as its answers, with the time
// in its footer; each answer is a button with a mark, a full-width track
// filled to its share (0 % draws nothing) and its count in numbers and per
// cent, our answer stands out, voters show their faces. No modal is a
// centred dialog: each rests on the lower edge, with a drag handle,
// over the content pane, at most 640 px wide (full-screen views aside).
// A profile card opens in such a sheet, its banner as wide as the sheet with
// the avatar over its lower edge, its actions on one row, and a profile
// without a banner image gets a calm tone of its accent, not the accent.
// At 360, 390 and 412 px and on desktop, largest text included, in five
// languages: a long voice note stays in its bubble, no safety word breaks,
// and a banner picture keeps its own shape (2:1 at the tallest).
// Run: bun test src/ui/testing/screens.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";
import { auditScreen, BLOCKING, still, summarize, type A11yReport } from "../../../scripts/a11y.mjs";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");

let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let origin = "";

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the dev server reports no local URL");
  origin = new URL(url).origin;
  browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

/** Waits until the screen has done its own steps (ArrivalShots.vue) and, at most 10 s, until no new resource has loaded for 250 ms. */
async function settleRequests(page: Page): Promise<void> {
  await page.waitForFunction(() => document.documentElement.dataset["steps"] !== "running", undefined, { timeout: 30_000 });
  let seen = -1;
  for (let i = 0; i < 40; i++) {
    const now = await page.evaluate(() => performance.getEntriesByType("resource").length);
    if (now === seen) return;
    seen = now;
    await page.waitForTimeout(250);
  }
}

/** Placeholders wider than their field, and labels whose text overflows their box (runs in the page). */
function clippedText(): string[] {
  const out: string[] = [];
  const ctx = document.createElement("canvas").getContext("2d");
  for (const input of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[placeholder], textarea[placeholder]")) {
    if (!ctx || input.value || !input.getClientRects().length) continue;
    const style = getComputedStyle(input);
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const room = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (ctx.measureText(input.placeholder).width > room + 1) out.push(`placeholder "${input.placeholder}"`);
  }
  for (const el of document.querySelectorAll<HTMLElement>("label, legend, [class*='label'], [class*='__name'], [class*='__title']")) {
    if (!el.getClientRects().length || !el.textContent?.trim()) continue;
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(`"${el.textContent.trim().slice(0, 40)}" (${el.className})`);
  }
  // Any box that hides its overflow and holds text: the text must fit, or end
  // in an ellipsis. text-overflow only works on a box that lays out the text
  // itself, so a flex or grid row that clips its items cuts words mid-glyph.
  for (const el of document.querySelectorAll<HTMLElement>("[data-screen] *")) {
    if (!el.getClientRects().length || !el.textContent?.trim() || el.clientWidth <= 1 || el.closest(".m3-visually-hidden")) continue;
    const style = getComputedStyle(el);
    if (style.overflowX !== "hidden" && style.overflowX !== "clip") continue;
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    const ellipsis = style.textOverflow === "ellipsis" && !/flex|grid/.test(style.display);
    if (!ellipsis) out.push(`clipped without ellipsis: "${el.textContent.trim().slice(0, 40)}" (${el.tagName.toLowerCase()}.${el.className})`);
  }
  return out;
}

/** Signs whose ink covers less than half of their box, and call tiles or labels that overlap a face (runs in the page). */
function badGeometry(): string[] {
  const out: string[] = [];
  for (const path of document.querySelectorAll<SVGPathElement>('[data-screen] svg[data-symbol] > path')) {
    if (!path.getClientRects().length) continue;
    const box = path.getBBox();
    if (Math.max(box.width, box.height) < 12) out.push(`symbol draws ${Math.round(box.width)}x${Math.round(box.height)} of 24: ${path.getAttribute("d")?.slice(0, 24)}`);
  }
  const tiles = [...document.querySelectorAll<HTMLElement>("[data-screen] [data-call-tile]")].filter((t) => t.getClientRects().length);
  tiles.forEach((a, i) => {
    const r = a.getBoundingClientRect();
    for (const b of tiles.slice(i + 1)) {
      const q = b.getBoundingClientRect();
      if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) out.push(`call tile ${a.dataset.callTile} overlaps ${b.dataset.callTile}`);
    }
  });
  // Your own tile is labelled "You" but drawn with your picture or initials, never "YO".
  for (const self of document.querySelectorAll<HTMLElement>('[data-screen] [data-call-tile="self"]')) {
    const label = self.querySelector(".call-tile__name")?.textContent?.trim() ?? "";
    const drawn = self.querySelector(".call-tile__avatar")?.getAttribute("data-initials") ?? "";
    if (drawn && drawn === label.slice(0, 2).toUpperCase()) out.push(`the self tile draws the initials of "${label}"`);
  }
  for (const tile of tiles) {
    const face = tile.querySelector(".call-tile__avatar")?.getBoundingClientRect();
    if (!face) continue;
    for (const chip of tile.querySelectorAll(".call-tile__name, .call-tile__flag, .call-tile__marks > *")) {
      const c = chip.getBoundingClientRect();
      if (c.width && Math.min(face.right, c.right) - Math.max(face.left, c.left) > 1 && Math.min(face.bottom, c.bottom) - Math.max(face.top, c.top) > 1) out.push(`a label covers the avatar of ${tile.dataset.callTile}`);
    }
  }
  return out;
}

/** Polls drawn as anything but one card of answers that can be told apart and voted on (runs in the page). */
function pollProblems(): string[] {
  const out: string[] = [];
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1.5;
  for (const poll of document.querySelectorAll<HTMLElement>("[data-screen] [data-poll]")) {
    const name = poll.getAttribute("aria-label") ?? "?";
    const bubble = poll.closest<HTMLElement>(".bubble");
    if (!bubble) {
      out.push(`${name}: not in a bubble`);
      continue;
    }
    const style = getComputedStyle(bubble);
    const room = bubble.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (poll.getBoundingClientRect().width < room - 1) out.push(`${name}: the bubble is wider than the poll`);
    if (getComputedStyle(poll).backgroundColor !== "rgba(0, 0, 0, 0)" || poll.querySelector(".notice-card")) out.push(`${name}: a card inside the bubble`);
    const time = bubble.querySelector("time")?.getBoundingClientRect();
    const box = bubble.getBoundingClientRect();
    if (!time || time.bottom > box.bottom || time.top < poll.getBoundingClientRect().bottom - 1) out.push(`${name}: the time is not in the card's footer`);
    const closed = poll.dataset.pollClosed !== undefined;
    const options = [...poll.querySelectorAll<HTMLElement>("[data-poll-option]")];
    if (options.length < 2) out.push(`${name}: ${options.length} answers drawn`);
    // Results (fill, faces, per cent) show to a voter, the author and on a closed poll, or not at all.
    const results = options.filter((o) => o.dataset.share !== undefined).length;
    if (results !== 0 && results !== options.length) out.push(`${name}: results on some answers only`);
    const voted = options.some((o) => o.getAttribute("aria-pressed") === "true" || o.getAttribute("aria-checked") === "true");
    const author = poll.querySelector("[data-poll-close]") !== null;
    if ((voted || author || closed) !== (results > 0)) out.push(`${name}: results ${results ? "shown" : "hidden"} to ${voted ? "a voter" : author ? "the author" : closed ? "anyone, closed" : "someone who did not vote"}`);
    if (!results && !/\d/.test(poll.querySelector("[data-poll-voter-count]")?.textContent ?? "")) out.push(`${name}: no count of voters`);
    const fills = new Set<string>();
    const lost = new Set<string>();
    for (const option of options) {
      const label = option.querySelector(".poll__label")?.textContent?.trim() ?? "";
      const mine = option.getAttribute("aria-pressed") === "true" || option.getAttribute("aria-checked") === "true";
      if (!closed && (option.tagName !== "BUTTON" || (option as HTMLButtonElement).disabled)) out.push(`${label}: not a button`);
      const mark = option.querySelector("svg");
      if ((!closed || mine) && !mark) out.push(`${label}: no selection mark`);
      if (closed && !mine && mark) out.push(`${label}: a mark on a closed poll's other answer`);
      const fill = option.querySelector<HTMLElement>("[data-poll-fill]");
      const count = option.querySelector<HTMLElement>("[data-poll-count]");
      if (option.dataset.share === undefined) {
        if (fill || count || option.querySelector("[data-poll-voters]")) out.push(`${label}: results before a vote`);
        continue;
      }
      // The colour starts as a spine of 56 px at the edge and spans the answer's share of the rest.
      const o = option.getBoundingClientRect();
      if (!near(o.width, poll.getBoundingClientRect().width)) out.push(`${label}: the pill is ${Math.round(o.width)} of ${Math.round(poll.getBoundingClientRect().width)} px`);
      const share = Number(option.dataset.share);
      if (!fill || !near(fill.getBoundingClientRect().width, 56 + share * (o.width - 56))) out.push(`${label}: filled ${Math.round(fill?.getBoundingClientRect().width ?? -1)} px for ${Math.round(share * 100)} %`);
      if (fill) (option.dataset.lost === undefined ? fills : lost).add(getComputedStyle(fill).backgroundColor);
      // One row: the mark, the answer, its faces and its per cent at the pill's end.
      const c = count?.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(option).paddingRight);
      if (!c || !near(c.right, o.right - pad) || (mark && Math.abs(c.top + c.height / 2 - (mark.getBoundingClientRect().top + mark.getBoundingClientRect().height / 2)) > 2)) out.push(`${label}: mark, answer and per cent are not one row ending at the pill's end`);
      const text = count?.textContent ?? "";
      if (!text.includes(`${Math.round(share * 100)}`) || !text.includes("%")) out.push(`${label}: per cent "${text}"`);
      if (Number(option.dataset.votes) > 0 && option.querySelectorAll("[data-poll-voters] .avatar").length === 0) out.push(`${label}: no voter shown`);
    }
    // One colour for all, the chat's; ours is told by its mark. Once closed, what did not win is paler (S/message-menu, 30).
    if (fills.size > 1) out.push(`${name}: answers of ${fills.size} colours`);
    if (lost.size > (closed ? 1 : 0) || [...lost].some((c) => fills.has(c))) out.push(`${name}: ${lost.size} colours for what did not win`);
    if (!closed && results && new Set(options.map((o) => o.querySelector("svg path")?.getAttribute("d"))).size < 2 && voted) out.push(`${name}: our answer looks like the others`);
  }
  return out;
}

/** Profile cards outside a sheet, with a narrow banner, wrapped actions or a loud empty banner (runs in the page). */
function profileProblems(): string[] {
  const out: string[] = [];
  // rgb(…) in 0–255, or color(srgb …) in 0–1 (what a color-mix() computes to).
  const rgb = (css: string): number[] => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => Number(v) * (css.startsWith("color(") ? 255 : 1));
  const lum = (c: number[]): number => c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
  for (const card of document.querySelectorAll<HTMLElement>(".profile-card")) {
    const sheet = card.closest<HTMLElement>("[aria-modal=true]");
    if (!sheet?.querySelector(".m3-sheet__handle")) {
      out.push("the profile card is not in a sheet");
      continue;
    }
    const banner = card.querySelector<HTMLElement>(".profile-card__banner")?.getBoundingClientRect();
    const avatar = card.querySelector<HTMLElement>(".profile-card__avatar")?.getBoundingClientRect();
    // Edge to edge, but for a scroll bar.
    const room = sheet.querySelector<HTMLElement>(".m3-sheet__body")?.clientWidth ?? 0;
    if (!banner || Math.abs(banner.width - room) > 1 || Math.abs(banner.left - sheet.getBoundingClientRect().left) > 1) out.push(`the banner is ${Math.round(banner?.width ?? 0)} of ${room} px`);
    if (banner && avatar && !(avatar.top < banner.bottom && avatar.bottom > banner.bottom)) out.push("the avatar does not overlap the banner");
    const actions = [...card.querySelectorAll<HTMLElement>(".profile-card__actions > *")].map((el) => el.getBoundingClientRect().top);
    if (actions.length && Math.max(...actions) - Math.min(...actions) > 1) out.push("the actions wrap");
    const bannerEl = card.querySelector<HTMLElement>(".profile-card__banner");
    if (bannerEl && !bannerEl.querySelector("img")) {
      const tone = lum(rgb(getComputedStyle(bannerEl).backgroundColor));
      const ground = lum(rgb(getComputedStyle(sheet).backgroundColor));
      const accent = card.querySelector<HTMLElement>(".avatar");
      if (Math.abs(tone - ground) > 0.12 || (accent && getComputedStyle(bannerEl).backgroundColor === getComputedStyle(accent).backgroundColor)) out.push("the empty banner is a loud accent band");
      const [r, g, b] = rgb(getComputedStyle(bannerEl).backgroundColor);
      if (Math.max(r ?? 0, g ?? 0, b ?? 0) - Math.min(r ?? 0, g ?? 0, b ?? 0) < 20) out.push("the empty banner reads as grey, not as the accent");
    }
  }
  return out;
}

/** Text covered by the toolbar of the hovered bubble (runs in the page, the bubble hovered). */
function coveredByToolbar(): string[] {
  const out: string[] = [];
  const bar = [...document.querySelectorAll<HTMLElement>(".bubble-actions")].find((el) => getComputedStyle(el).display !== "none");
  if (!bar) return out;
  const box = bar.getBoundingClientRect();
  const walker = document.createTreeWalker(document.querySelector("[data-screen]") ?? document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim() || bar.contains(node) || node.parentElement?.closest(".m3-visually-hidden")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      const [x0, x1, y0, y1] = [Math.max(r.left, box.left), Math.min(r.right, box.right), Math.max(r.top, box.top), Math.min(r.bottom, box.bottom)];
      // Covered where the toolbar is drawn above the text (a popover above both covers neither).
      if (x1 - x0 > 1 && y1 - y0 > 1 && bar.contains(document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2))) {
        out.push(`"${node.textContent.trim().slice(0, 30)}"`);
        break;
      }
    }
  }
  return out;
}

/** Modals drawn as a centred dialog rather than a sheet on the lower edge (runs in the page). */
function centredModals(): string[] {
  const out: string[] = [];
  for (const modal of document.querySelectorAll<HTMLElement>("[aria-modal=true]")) {
    // A call lies over the whole window: its sheets are centred on it.
    const pane = (modal.closest(".call-room") ?? document.querySelector(".app-frame__detail"))?.getBoundingClientRect();
    const r = modal.getBoundingClientRect();
    if (!r.width || getComputedStyle(modal).visibility === "hidden") continue;
    const name = modal.getAttribute("aria-label") ?? modal.querySelector("h2")?.textContent ?? modal.className;
    if (r.width >= innerWidth - 1 && r.top <= 1 && r.bottom >= innerHeight - 1) continue;
    if (r.bottom < innerHeight - 1) out.push(`${name}: floats ${Math.round(innerHeight - r.bottom)} px above the lower edge`);
    // Off a phone no finger pulls a half-open sheet up: it opens whole.
    if (innerWidth >= 600 && r.bottom > innerHeight + 1) out.push(`${name}: ${Math.round(r.bottom - innerHeight)} px below the lower edge, out of reach`);
    if (!modal.querySelector(".m3-sheet__handle")) out.push(`${name}: no drag handle`);
    if (r.width > 641) out.push(`${name}: ${Math.round(r.width)} px wide`);
    if (pane?.width && Math.abs(r.left + r.width / 2 - (pane.left + pane.width / 2)) > 1) out.push(`${name}: not centred over the content pane`);
    // Off a phone a sheet is as tall as its content (up to its maximum): no empty band under it.
    const body = modal.querySelector<HTMLElement>(".m3-sheet__body");
    const last = body?.lastElementChild?.getBoundingClientRect();
    if (innerWidth >= 600 && body && last && body.scrollHeight <= body.clientHeight + 1 && body.getBoundingClientRect().bottom - last.bottom > 48) out.push(`${name}: ${Math.round(body.getBoundingClientRect().bottom - last.bottom)} px empty under its content`);
  }
  return out;
}

/** Parts of a voice note outside their bubble or over one another (runs in the page). */
function voiceProblems(): string[] {
  const out: string[] = [];
  const notes = [...document.querySelectorAll<HTMLElement>("[data-screen] .att-voice")];
  if (notes.length !== 2) out.push(`${notes.length} voice notes`);
  for (const note of notes) {
    const bubble = note.closest<HTMLElement>(".bubble");
    if (!bubble) return ["a voice note outside a bubble"];
    const style = getComputedStyle(bubble);
    const box = bubble.getBoundingClientRect();
    const [left, right] = [box.left + parseFloat(style.paddingLeft), box.right - parseFloat(style.paddingRight)];
    if (box.left < 0 || box.right > innerWidth + 0.5) out.push("the bubble leaves the window");
    for (const part of note.querySelectorAll<HTMLElement>(":scope > :not(audio)")) {
      const r = part.getBoundingClientRect();
      if (r.left < left - 0.5 || r.right > right + 0.5) out.push(`${part.className.split(" ")[0]} sticks out by ${Math.round(Math.max(left - r.left, r.right - right))} px`);
    }
    const wave = note.querySelector<HTMLElement>(".att-voice__wave");
    if (!wave) return ["no waveform"];
    const end = Math.max(...[...wave.children].map((bar) => bar.getBoundingClientRect().right));
    if (end > wave.getBoundingClientRect().right + 0.5) out.push(`the bars run ${Math.round(end - wave.getBoundingClientRect().right)} px past the waveform`);
    if ([...wave.children].some((bar) => bar.getBoundingClientRect().width < 0.5)) out.push("the bars are too thin to see");
    if (!note.querySelector("[data-voice-speed]")) out.push("no speed button");
  }
  return out;
}

/** Safety words broken over two lines or wider than their box (runs in the page, the widest words put in). */
function wordProblems(): string[] {
  const cells = [...document.querySelectorAll<HTMLElement>("[data-screen] .verify__words > li, [aria-modal] .verify__words > li")];
  if (!cells.length) return ["no words"];
  const widest = ["meadow", "mammogram", "womanhood", "wrongdoer"];
  return cells.flatMap((cell, i) => {
    const word = widest[i % widest.length] ?? "meadow";
    if (cell.firstChild) cell.firstChild.nodeValue = word;
    const range = document.createRange();
    range.selectNodeContents(cell);
    const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
    const box = cell.getBoundingClientRect();
    const text = range.getBoundingClientRect();
    return lines !== 1 || text.left < box.left - 0.5 || text.right > box.right + 0.5 ? [`"${word}" on ${lines} lines in ${Math.round(box.width)} px`] : [];
  });
}

/** A card picture not shown at its own shape (2:1 at the tallest), or an empty band that changed (runs in the page). */
function bannerProblems(): string[] {
  const banner = document.querySelector<HTMLElement>(".profile-card__banner");
  const avatar = document.querySelector<HTMLElement>(".profile-card__avatar")?.getBoundingClientRect();
  if (!banner || !avatar) return ["no profile card"];
  const box = banner.getBoundingClientRect();
  const img = banner.querySelector("img");
  const out: string[] = [];
  if (!(avatar.top < box.bottom && avatar.bottom > box.bottom)) out.push("the avatar does not overlap the banner");
  if (!img) return Math.abs(box.height - 128) > 0.5 ? [...out, `the empty banner is ${Math.round(box.height)} px tall`] : out;
  const shape = Math.max(img.naturalWidth / img.naturalHeight, 2);
  const r = img.getBoundingClientRect();
  if (Math.abs(box.height - box.width / shape) > 1 || Math.abs(r.height - box.height) > 1 || Math.abs(r.width - box.width) > 1) out.push(`a ${img.naturalWidth}x${img.naturalHeight} picture is drawn ${Math.round(r.width)}x${Math.round(r.height)} in ${Math.round(box.width)}x${Math.round(box.height)}`);
  return out;
}

/** The ringing call not along the top edge of a wide window with the page under it, not over the whole of a phone, or without the picture (runs in the page). */
function ringProblems(): string[] {
  const card = document.querySelector<HTMLElement>(".call-incoming");
  if (!card) return ["no ringing card"];
  const r = card.getBoundingClientRect();
  const wide = innerWidth >= 600;
  const off = [r.left, r.right - document.documentElement.clientWidth, r.top, ...(wide ? [] : [r.bottom - innerHeight])];
  const out = off.some((d) => Math.abs(d) > 1) ? [`the card is off by ${off.map(Math.round).join(", ")} px`] : [];
  const page = document.querySelector(".app-shell__content")?.getBoundingClientRect().top ?? 0;
  if (wide && Math.abs(page - r.bottom) > 1) out.push(`the page starts at ${Math.round(page)}, the card ends at ${Math.round(r.bottom)}`);
  if (!card.querySelector(".call-incoming__face .avatar img")) out.push("no picture of the caller");
  return out;
}

/** A time that widens its picture, file or voice bubble (runs in the page). */
function bubbleProblems(): string[] {
  const bubbles = [...document.querySelectorAll<HTMLElement>("[data-screen] .bubble:has(.att)")];
  if (bubbles.length !== 7) return [`${bubbles.length} bubbles with an attachment`];
  return bubbles.flatMap((bubble, i) => {
    const out: string[] = [];
    const meta = bubble.querySelector<HTMLElement>(".bubble__meta");
    const att = bubble.querySelector<HTMLElement>(".att");
    if (!meta || !att) return [`bubble ${i}: no meta line or attachment`];
    const style = getComputedStyle(bubble);
    const pads = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const width = bubble.getBoundingClientRect().width;
    const metaWidth = meta.getBoundingClientRect().width;
    meta.style.display = "none";
    const without = bubble.getBoundingClientRect().width;
    meta.style.display = "";
    if (width > Math.max(without, metaWidth + pads) + 1) out.push(`bubble ${i}: the time adds ${Math.round(width - without)} px`);
    const m = meta.getBoundingClientRect();
    const b = bubble.getBoundingClientRect();
    if (m.top < att.getBoundingClientRect().bottom - 0.5) out.push(`bubble ${i}: the time is beside the attachment`);
    if (m.left < b.left - 0.5 || m.right > b.right + 0.5) out.push(`bubble ${i}: the time leaves the bubble`);
    const link = att.querySelector<HTMLElement>(".att-image-link");
    const image = link?.querySelector("img")?.getBoundingClientRect();
    if (link && image && Math.abs(link.getBoundingClientRect().width - image.width) > 1) out.push(`bubble ${i}: the picture's button is ${Math.round(link.getBoundingClientRect().width)} px for a picture of ${Math.round(image.width)}`);
    // A bare picture, no quote: the bubble is the picture and its padding.
    if (image && !bubble.querySelector(".reply-card, .bubble__author") && metaWidth <= image.width && width > image.width + pads + 1) out.push(`bubble ${i}: ${Math.round(width - image.width - pads)} px beside the picture`);
    return out;
  });
}

/** Tiles whose picture, name and marks touch one another or leave the tile (runs in the page). */
function tileProblems(): string[] {
  const out: string[] = [];
  const tiles = [...document.querySelectorAll<HTMLElement>(".call-room [data-call-tile]")].filter((t) => t.getClientRects().length && t.querySelector(".call-tile__avatar"));
  if (!tiles.length) return ["no tile with a face"];
  for (const tile of tiles) {
    const t = tile.getBoundingClientRect();
    const parts = [...tile.querySelectorAll<HTMLElement>(".call-tile__avatar, .call-tile__name")]
      .map((el) => [el.classList[0] === "avatar" ? "picture" : (el.getAttribute("class") ?? "").split(" ").find((c) => c.startsWith("call-tile__")) ?? "mark", el.getBoundingClientRect()] as const)
      .filter(([, r]) => r.width > 0);
    const id = `${tile.dataset.callTile} (${Math.round(t.width)}x${Math.round(t.height)})`;
    const face = parts.find(([name]) => name === "picture")?.[1];
    if (!face || face.width < 24) out.push(`${id}: a picture of ${Math.round(face?.width ?? 0)} px`);
    parts.forEach(([a, r], i) => {
      if (r.left < t.left - 0.5 || r.right > t.right + 0.5 || r.top < t.top - 0.5 || r.bottom > t.bottom + 0.5) out.push(`${id}: ${a} leaves the tile`);
      for (const [b, q] of parts.slice(i + 1)) if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 0.5 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 0.5) out.push(`${id}: ${a} and ${b} overlap`);
    });
  }
  return out;
}

/** Pictures that move or change size when a mute mark comes or goes (runs in the page). */
function muteProblems(): string[] {
  const marked = [...document.querySelectorAll<HTMLElement>(".call-room [data-call-tile]")].filter((t) => t.getClientRects().length && t.querySelector(".call-tile__avatar") && t.querySelector(".call-tile__muted"));
  if (!marked.length) return ["no muted tile"];
  return marked.flatMap((tile) => {
    const box = (): number[] => {
      const r = tile.querySelector(".call-tile__avatar")?.getBoundingClientRect();
      return r ? [r.x, r.y, r.width, r.height] : [];
    };
    const top = tile.querySelector<HTMLElement>(".call-tile__muted");
    if (!top) return [];
    const muted = box();
    top.style.display = "none";
    const unmuted = box();
    top.style.display = "";
    return muted.some((v, i) => Math.abs(v - (unmuted[i] ?? 0)) > 0.5) ? [`${tile.dataset.callTile}: ${muted.map(Math.round).join(",")} muted, ${unmuted.map(Math.round).join(",")} unmuted`] : [];
  });
}

/** Words of a header, a button, a poll option or the composer broken onto a second line (runs in the page). */
function wrapProblems(): string[] {
  const out = new Set<string>();
  const areas = ".conversation-header__titles, .conversation-header__actions, .call-room__top, .call-room__bar, .call-incoming__actions, .m3-button, [data-poll-option], .composer";
  for (const area of document.querySelectorAll<HTMLElement>(areas)) {
    for (const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT); walker.nextNode(); ) {
      const node = walker.currentNode;
      const el = node.parentElement;
      // The name takes two lines on a phone, on purpose.
      if (!el || !node.textContent?.trim() || el.closest(".m3-visually-hidden, .conversation-header__name, [role=menu]") || !el.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const tops = new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 6)));
      if (tops.size > 1) out.add(`"${node.textContent.trim()}" on ${tops.size} lines`);
    }
  }
  for (const input of document.querySelectorAll<HTMLTextAreaElement>(".composer textarea")) {
    const style = getComputedStyle(input);
    if (input.clientHeight > 1.7 * parseFloat(style.lineHeight) + 2 * parseFloat(style.paddingTop)) out.add(`the composer with "${input.value || input.placeholder}" takes a second line`);
  }
  return [...out];
}

/** Names or the speaking ring lost on the colour of the call (runs in the page). */
function toneProblems(): string[] {
  const out: string[] = [];
  const rgb = (css: string): number[] => (css.match(/[\d.]+/g) ?? []).map((v, i) => Number(v) * (css.startsWith("color(") && i < 3 ? 255 : 1));
  const lum = (c: number[]): number => c.slice(0, 3).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
  const contrast = (a: number[], b: number[]): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const room = document.querySelector<HTMLElement>(".call-room");
  const tiles = [...document.querySelectorAll<HTMLElement>(".call-room [data-call-tile]")];
  if (!room || !tiles.length) return ["no tile"];
  const ground = rgb(getComputedStyle(room).backgroundColor);
  if ((ground[3] ?? 1) < 1) out.push("a see-through call");
  for (const tile of tiles) {
    const id = tile.dataset.callTile;
    const name = tile.querySelector(".call-tile__name");
    const face = tile.querySelector(".call-tile__face");
    if (!name || !face) out.push(`${id}: no name or face`);
    else {
      const ink = contrast(rgb(getComputedStyle(name).color), ground);
      if (ink < 4.5) out.push(`${id}: a name at ${ink.toFixed(1)}:1`);
      const ring = contrast(rgb(getComputedStyle(face).outlineColor), ground);
      if (tile.classList.contains("is-speaking") && ring < 3) out.push(`${id}: the speaking ring at ${ring.toFixed(1)}:1`);
    }
  }
  return out;
}

/** A short history not resting on the composer, or one that cannot be scrolled to its start (runs in the page). */
function restProblems(): string[] {
  const feed = document.querySelector<HTMLElement>("[data-screen] .feed");
  const first = feed?.firstElementChild;
  const last = feed?.lastElementChild;
  if (!feed || !first || !last) return ["no history"];
  const box = feed.getBoundingClientRect();
  if (feed.scrollHeight > feed.clientHeight + 1) {
    feed.scrollTop = 0;
    return first.getBoundingClientRect().top < box.top - 0.5 ? ["the first row is out of reach"] : [];
  }
  const gap = box.bottom - parseFloat(getComputedStyle(feed).paddingBottom) - last.getBoundingClientRect().bottom;
  return Math.abs(gap) > 1 ? [`the history ends ${Math.round(gap)} px above the composer`] : [];
}

/** A long name not on two lines on a phone, or a header that grows or overlaps for it (runs in the page). */
function headerProblems(): string[] {
  const header = document.querySelector<HTMLElement>("[data-screen] .conversation-header");
  const name = header?.querySelector<HTMLElement>(".conversation-header__name");
  const text = name?.firstChild;
  if (!header || !name || !text) return ["no header"];
  text.nodeValue = "Ana";
  const short = header.getBoundingClientRect().height;
  text.nodeValue = "Anastasia-Magdalena Wiśniewska-Kowalczyk de la Fontaine, Konstantynopolitańczykówna";
  const out: string[] = [];
  const tall = header.getBoundingClientRect().height;
  if (tall > short + 1) out.push(`the header grows from ${Math.round(short)} to ${Math.round(tall)} px`);
  const lines = Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight));
  const normal = parseFloat(getComputedStyle(document.documentElement).fontSize) <= 16;
  if (lines > 2 || (innerWidth >= 600 && lines !== 1) || (innerWidth < 600 && normal && lines !== 2)) out.push(`the name takes ${lines} lines`);
  const boxes = [".conversation-header__who", ".conversation-header__name", ".conversation-header__status", ".conversation-header__actions"].map((s) => [s, header.querySelector(s)?.getBoundingClientRect()] as const);
  const frame = header.getBoundingClientRect();
  boxes.forEach(([a, r], i) => {
    if (!r) return void out.push(`no ${a}`);
    if (r.top < frame.top - 0.5 || r.bottom > frame.bottom + 0.5) out.push(`${a} leaves the header`);
    for (const [b, q] of boxes.slice(i + 1)) if (q && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) out.push(`${a} overlaps ${b}`);
  });
  if (!header.querySelector(".conversation-header__tick") || header.querySelectorAll(".conversation-header__state").length < 2) out.push("no trust state and timer");
  return out;
}

describe("development screens", () => {
  test("axe: no contrast violation and nothing serious, light and dark, phone and desktop", async () => {
    if (!browser) throw new Error("no browser");
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const problems: string[] = [];
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.startsWith(origin.replace("http", "ws"))) return route.continue();
      problems.push(`foreign request: ${url}`);
      return route.abort();
    });
    await context.addInitScript(() => localStorage.setItem("qxchat2:locale", "en"));
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

    // An unknown name lists every screen: the test follows what the harness offers.
    await page.goto(`${origin}/#/screens/-`);
    const listed = await page.locator("[data-screen-missing]").innerText({ timeout: 60_000 });
    const names = (listed.split(": ")[1] ?? "").split(", ").filter(Boolean);
    expect(names).toContain("shell");
    expect(names).toContain("group-poll");

    const report: A11yReport = { violations: [], smallTargets: [], audits: 0, requests: [] };
    for (const name of names) {
      await page.goto(`${origin}/#/screens/${name}`);
      await page.waitForSelector("[data-screen] > *", { timeout: 60_000 });
      // A screen whose sheet holds async components loads their styles and
      // badge art after its first element (the route changes in the same
      // document, so there is no load event to wait for): wait until the
      // page stops fetching, so the request count only sees the audit's own.
      await settleRequests(page);
      await page.evaluate(() => document.fonts.ready);
      await auditScreen(page, name, report);
      const huge = await page.evaluate(() =>
        [...document.querySelectorAll("svg, img.badge-icon")]
          .filter((el) => !el.closest("[data-illustration]"))
          .map((el) => el.getBoundingClientRect())
          .filter((box) => box.width > 48 || box.height > 48)
          .map((box) => `${Math.round(box.width)}x${Math.round(box.height)}`)
      );
      if (huge.length) problems.push(`${name}: icons larger than 48 px: ${huge.join(", ")}`);
      for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await still(page);
        const clipped = await page.evaluate(clippedText);
        if (clipped.length) problems.push(`${name} at ${size.width} px: text cut off: ${clipped.join(" | ")}`);
        const geometry = await page.evaluate(badGeometry);
        if (geometry.length) problems.push(`${name} at ${size.width} px: ${geometry.join(" | ")}`);
        const polls = await page.evaluate(pollProblems);
        if (polls.length) problems.push(`${name} at ${size.width} px: ${polls.join(" | ")}`);
        // A sheet follows the resize on the next frames.
        await page.waitForFunction(`(${centredModals.toString()})().length === 0`, undefined, { timeout: 2_000 }).catch(() => undefined);
        const modals = await page.evaluate(centredModals);
        if (modals.length) problems.push(`${name} at ${size.width} px: ${modals.join(" | ")}`);
        const profiles = await page.evaluate(profileProblems);
        if (profiles.length) problems.push(`${name} at ${size.width} px: ${profiles.join(" | ")}`);
        // Each bubble hovered in turn: its toolbar covers no text, its own or a neighbour's.
        if (size.width > 600) {
          const bubbles = page.locator("[data-screen] .bubble:not(.bubble--deleted)");
          for (let i = 0; i < Math.min(await bubbles.count(), 12); i++) {
            const bubble = bubbles.nth(i);
            if (!(await bubble.isVisible())) continue;
            await bubble.hover({ timeout: 2_000 }).catch(() => undefined);
            const covered = await page.evaluate(coveredByToolbar);
            if (covered.length) problems.push(`${name}: the toolbar of bubble ${i} covers ${covered.join(", ")}`);
          }
          await page.mouse.move(0, 0);
        }
      }
    }
    const contrast = report.violations.filter((v) => v.id === "color-contrast" || v.id === "color-contrast-enhanced");
    const blocking = report.violations.filter((v) => BLOCKING.has(v.impact ?? ""));
    console.log(`axe: ${names.length} screens, ${report.audits} audits, ${report.violations.length} findings`);
    if (report.violations.length) console.log(summarize(report.violations).join("\n"));
    await context.close();
    expect(report.audits).toBe(names.length * 4);
    expect(summarize(contrast)).toEqual([]);
    expect(summarize(blocking)).toEqual([]);
    // accessibility pass: nothing of a lower impact either (moderate, minor).
    expect(summarize(report.violations)).toEqual([]);
    expect(report.requests).toEqual([]);
    expect(problems).toEqual([]);
  }, 1_800_000);

  // "Add someone", step "Show my code": the sheet is as tall as its link, not the window (phone and desktop).
  test("the Add someone sheet fits its content, phone and desktop", async () => {
    if (!browser) throw new Error("no browser");
    const problems: string[] = [];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ reducedMotion: "reduce", viewport });
      await context.addInitScript(() => localStorage.setItem("qxchat2:locale", "en"));
      const page = await context.newPage();
      await page.goto(`${origin}/#/screens/add-someone-show`);
      await page.waitForSelector("input[data-invite-link]", { timeout: 60_000 });
      await settleRequests(page);
      await page.evaluate(() => document.fonts.ready);
      // Empty band between the last thing in the sheet's body and the body's lower edge.
      const spare = await page.evaluate(() => {
        const body = document.querySelector<HTMLElement>(".m3-sheet__body");
        const last = body?.querySelector<HTMLElement>(".settings-pane__body")?.lastElementChild?.getBoundingClientRect();
        return body && last ? Math.round(body.getBoundingClientRect().bottom - last.bottom) : null;
      });
      if (spare === null || spare > 48) problems.push(`${viewport.width} px: ${spare === null ? "no sheet" : `${spare} px empty under the link`}`);
      await context.close();
    }
    expect(problems).toEqual([]);
  }, 120_000);

  // The run above keeps one document: styles a screen loaded stay for the
  // next. A poll opened first must not lean on styles another screen brought.
  test("the poll card on a fresh page, phone and desktop", async () => {
    if (!browser) throw new Error("no browser");
    const problems: string[] = [];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ reducedMotion: "reduce", viewport });
      await context.addInitScript(() => localStorage.setItem("qxchat2:locale", "en"));
      const page = await context.newPage();
      await page.goto(`${origin}/#/screens/group-poll`);
      await page.waitForSelector("[data-poll-option]", { timeout: 60_000 });
      await page.evaluate(() => document.fonts.ready);
      problems.push(...(await page.evaluate(pollProblems)).map((p) => `${viewport.width} px: ${p}`));
      // The four states are all on screen: no results yet, our vote, several answers, closed.
      const states = await page.evaluate(() => {
        const polls = [...document.querySelectorAll<HTMLElement>("[data-poll]")];
        return {
          hidden: polls.filter((p) => !p.querySelector("[data-share]")).length,
          several: polls.filter((p) => p.querySelector("[role=checkbox]")).length,
          closed: polls.filter((p) => p.dataset.pollClosed !== undefined).length,
        };
      });
      if (!states.hidden || !states.several || !states.closed) problems.push(`${viewport.width} px: missing states ${JSON.stringify(states)}`);
      await context.close();
    }
    expect(problems).toEqual([]);
  }, 120_000);

  // Tooltips: hovering each trigger shows the
  // one shared tooltip inside the window, and the page neither grows nor
  // scrolls (no overflow), at desktop and phone size.
  test("every tooltip stays inside the window and changes no layout", async () => {
    if (!browser) throw new Error("no browser");
    const problems: string[] = [];
    let hovered = 0;
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ reducedMotion: "reduce", viewport });
      await context.addInitScript(() => localStorage.setItem("qxchat2:locale", "en"));
      const page = await context.newPage();
      await page.goto(`${origin}/#/screens/-`);
      const screens = ((await page.locator("[data-screen-missing]").innerText({ timeout: 60_000 })).split(": ")[1] ?? "").split(", ").filter(Boolean);
      await page.close();
      for (const name of screens) {
        // A fresh document per screen: a sheet left open by the one before would cover this one.
        const page = await context.newPage();
        await page.goto(`${origin}/#/screens/${name}`);
        await page.waitForSelector("[data-screen] > *", { timeout: 60_000 });
        await settleRequests(page);
        await page.evaluate(() => document.fonts.ready);
        const triggers = await page.locator("[data-tooltip] > :first-child").all();
        for (const [i, trigger] of triggers.entries()) {
          // Only what the pointer can reach (a sheet's scrim covers the screen behind it).
          const reachable = await trigger.evaluate((el) => {
            el.scrollIntoView({ block: "nearest" });
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return r.width > 0 && !!hit && el.contains(hit);
          });
          if (!reachable) continue;
          await trigger.hover();
          const tip = page.locator("[role=tooltip]:visible");
          if (!(await tip.waitFor({ timeout: 3000 }).then(() => true, () => false))) {
            problems.push(`${name} ${viewport.width} px trigger ${i}: no tooltip`);
            continue;
          }
          hovered += 1;
          const found = await page.evaluate(() => {
            const r = [...document.querySelectorAll("[role=tooltip]")].find((el) => el.checkVisibility())?.getBoundingClientRect();
            const root = document.documentElement;
            // Drawn whole: the tooltip is what the pointer would hit at its centre and corners (not clipped or covered).
            const tip = [...document.querySelectorAll("[role=tooltip]")].find((el) => el.checkVisibility());
            const at = (fx: number, fy: number): [number, number] => (r ? [r.left + r.width * fx, r.top + r.height * fy] : [0, 0]);
            const seen = !!r && !!tip && [at(0.15, 0.25), at(0.85, 0.25), at(0.15, 0.75), at(0.85, 0.75), at(0.5, 0.5)].every(([x, y]) => {
              const hit = document.elementFromPoint(x, y);
              return !!hit && tip.contains(hit);
            });
            // Scroll sizes with the tooltip shown, compared below with the same hover once Escape hid it.
            for (const el of document.querySelectorAll<HTMLElement>("body *")) if (!tip?.contains(el)) el.dataset.scrollShown = `${el.scrollWidth}x${el.scrollHeight}`;
            return {
              inside: !!r && seen && r.left >= 0 && r.top >= 0 && r.right <= root.clientWidth && r.bottom <= root.clientHeight,
              overflow: root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight || window.scrollX !== 0 || window.scrollY !== 0,
              rect: r ? `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` : "",
            };
          });
          if (!found.inside) problems.push(`${name} ${viewport.width} px trigger ${i}: outside the window at ${found.rect}`);
          if (found.overflow) problems.push(`${name} ${viewport.width} px trigger ${i}: the page overflows`);
          // Escape hides it with the pointer still on the trigger: any box larger with the tooltip than without grew because of it.
          await page.keyboard.press("Escape");
          await tip.waitFor({ state: "hidden", timeout: 3000 }).catch(() => problems.push(`${name} ${viewport.width} px trigger ${i}: stays after Escape`));
          const grown = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>("[data-scroll-shown]")]
              .filter((el) => {
                const [w = 0, h = 0] = (el.dataset.scrollShown ?? "").split("x").map(Number);
                return w > el.scrollWidth || h > el.scrollHeight;
              })
              .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${el.dataset.scrollShown} vs ${el.scrollWidth}x${el.scrollHeight}`)
              .slice(0, 2)
              .join(", "),
          );
          if (grown) problems.push(`${name} ${viewport.width} px trigger ${i}: makes a box scroll further: ${grown}`);
          await page.mouse.move(0, 0);
        }
        await page.close();
      }
      await context.close();
    }
    console.log(`tooltips: ${hovered} hovered`);
    expect(hovered).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  }, 900_000);

  /**
   * Opens `screen` in each of the five languages and runs `check` at the three
   * phone widths and on desktop, at the normal and the largest text size.
   */
  async function everywhere(screen: string, ready: string, prepare: (page: Page) => Promise<void>, check: (page: Page) => Promise<string[]>, widths: readonly number[] = [360, 390, 412, 1440], sizes: readonly number[] = [100, 200]): Promise<string[]> {
    if (!browser) throw new Error("no browser");
    const problems: string[] = [];
    for (const locale of ["en", "fr", "es", "ru", "pl"]) {
      const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
      await context.addInitScript((lang) => localStorage.setItem("qxchat2:locale", lang), locale);
      const page = await context.newPage();
      await page.goto(`${origin}/#/screens/${screen}`);
      await page.waitForSelector(ready, { timeout: 60_000 });
      await settleRequests(page);
      await page.evaluate(() => document.fonts.ready);
      await prepare(page);
      for (const width of widths) {
        for (const textSize of sizes) {
          await page.setViewportSize({ width, height: width > 600 ? 900 : 844 });
          await page.evaluate(async (size) => {
            document.documentElement.style.fontSize = `${size}%`;
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          }, textSize);
          problems.push(...(await check(page)).map((p) => `${locale} ${width} px ${textSize} %: ${p}`));
        }
      }
      await context.close();
    }
    return problems;
  }

  test("a long voice note at 1.5x stays in its bubble", async () => {
    const speedUp = async (page: Page): Promise<void> => {
      // The speed is offered once a note has played (approved voice states). No real sound here: say it has.
      await page.evaluate(() => document.querySelectorAll(".att-voice audio").forEach((audio) => {
        Object.defineProperties(audio, { duration: { value: 3_723 }, currentTime: { value: 600, writable: true } });
        audio.dispatchEvent(new Event("timeupdate"));
      }));
      for (const button of await page.locator("[data-voice-speed]").all()) {
        for (let i = 0; i < 3 && !/^1[.,]5/.test(await button.innerText()); i++) await button.click({ timeout: 2_000 });
      }
      // The longest clock a note can read, with its hours.
      await page.evaluate(() => document.querySelectorAll(".att-voice__time").forEach((el) => el.firstChild && (el.firstChild.nodeValue = "1:02:03")));
    };
    expect(await everywhere("voice-note", ".att-voice__wave", speedUp, (page) => page.evaluate(voiceProblems))).toEqual([]);
  }, 300_000);

  test("no safety word breaks, on the safety sheet and the member-list check", async () => {
    const open = async (page: Page): Promise<void> => {
      await page.click("[data-member-list-check-open]", { timeout: 10_000 });
      await page.waitForSelector("[data-member-list-words] li", { timeout: 10_000 });
    };
    const verify = await everywhere("verify", "[data-safety-words] li", async () => undefined, (page) => page.evaluate(wordProblems));
    const members = await everywhere("member-list-check", "[data-member-list-check-open]", open, (page) => page.evaluate(wordProblems));
    expect([...verify, ...members.map((p) => `member list, ${p}`)]).toEqual([]);
  }, 300_000);

  test("a banner picture keeps its shape on the profile card; no picture, no change", async () => {
    const shapes = [[1280, 451], [1024, 512], [512, 512]] as const;
    const withPicture = await everywhere("profile-banner", ".profile-card__banner > img", async () => undefined, async (page) => {
      const found: string[] = [];
      for (const [w, h] of shapes) {
        await page.evaluate(async ([width, height]) => {
          const img = document.querySelector<HTMLImageElement>(".profile-card__banner > img");
          if (!img) return;
          img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>`)}`;
          await img.decode();
        }, [w, h]);
        found.push(...(await page.evaluate(bannerProblems)));
      }
      return found;
    });
    const without = await everywhere("profile", ".profile-card__banner", async () => undefined, (page) => page.evaluate(bannerProblems));
    expect([...withPicture, ...without]).toEqual([]);
  }, 300_000);

  test("an incoming call comes down over a wide window and pushes the page, takes the whole of a phone, with the caller's picture", async () => {
    expect(await everywhere("call-incoming", ".call-incoming", async () => undefined, (page) => page.evaluate(ringProblems))).toEqual([]);
  }, 300_000);

  test("the time adds no width to a picture, file or voice bubble", async () => {
    expect(await everywhere("bubble-media", "[data-screen] .bubble .att", async () => undefined, (page) => page.evaluate(bubbleProblems))).toEqual([]);
  }, 300_000);

  test("a mute mark never moves or shrinks the picture, at any tile size", async () => {
    const found: string[] = [];
    for (const screen of ["call-faces", "call-faces-strip", "call-one"]) found.push(...(await everywhere(screen, ".call-room [data-call-tile]", async () => undefined, (page) => page.evaluate(muteProblems))).map((p) => `${screen}: ${p}`));
    expect(found).toEqual([]);
  }, 600_000);

  test("picture, name and mute mark never touch, in any tile", async () => {
    const found: string[] = [];
    for (const screen of ["call-faces", "call-faces-strip", "call-one"]) found.push(...(await everywhere(screen, ".call-room [data-call-tile]", async () => undefined, (page) => page.evaluate(tileProblems))).map((p) => `${screen}: ${p}`));
    expect(found).toEqual([]);
  }, 600_000);

  test("names and the speaking ring stay readable on the colour of a call, light and dark", async () => {
    if (!browser) throw new Error("no browser");
    const problems: string[] = [];
    for (const colorScheme of ["light", "dark"] as const) {
      for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        const context = await browser.newContext({ reducedMotion: "reduce", viewport, colorScheme });
        await context.addInitScript((theme) => {
          localStorage.setItem("qxchat2:locale", "en");
          localStorage.setItem("qxchat2:appearance", JSON.stringify({ theme }));
        }, colorScheme);
        const page = await context.newPage();
        await page.goto(`${origin}/#/screens/call-faces`);
        await page.waitForSelector(".call-room [data-call-tile]", { timeout: 60_000 });
        await settleRequests(page);
        problems.push(...(await page.evaluate(toneProblems)).map((p) => `${colorScheme} ${viewport.width} px: ${p}`));
        await context.close();
      }
    }
    expect(problems).toEqual([]);
  }, 120_000);

  test("a short history rests on the composer, with and without the typing line", async () => {
    const found: string[] = [];
    for (const screen of ["chat-short", "chat-short-quiet"]) {
      found.push(...(await everywhere(screen, "[data-screen] .bubble", async () => undefined, (page) => page.evaluate(restProblems))).map((p) => `${screen}: ${p}`));
    }
    expect(found).toEqual([]);
  }, 600_000);

  /** A page at `screen`, phone or desktop, motion as given. */
  async function at(screen: string, viewport: { width: number; height: number }, reducedMotion: "reduce" | "no-preference" = "reduce"): Promise<Page> {
    if (!browser) throw new Error("no browser");
    const context = await browser.newContext({ reducedMotion, viewport });
    await context.addInitScript(() => localStorage.setItem("qxchat2:locale", "en"));
    const page = await context.newPage();
    await page.goto(`${origin}/#/screens/${screen}`);
    await page.waitForSelector("[data-screen] .feed", { timeout: 60_000 });
    return page;
  }

  test("older messages, the new-messages divider and a long history keep their places", async () => {
    const problems: string[] = [];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const note = (what: string): void => void problems.push(`${viewport.width} px: ${what}`);
      const fromBottom = (page: Page): Promise<number> => page.locator(".feed").evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);

      const empty = await at("chat-empty", viewport);
      // The approved empty page: the other's face, large, from the page's start and whole in it.
      const off = await empty.locator(".feed__first").evaluate((el) => {
        const [r, f] = [el.querySelector(".feed__face")?.getBoundingClientRect(), el.closest(".feed")?.getBoundingClientRect()];
        return r && f && r.top >= f.top - 1 && r.bottom <= f.bottom + 1 && r.right <= f.right + 1 ? r.left - f.left : 999;
      });
      if (off < 0 || off > 32) note(`the face of the empty page is ${Math.round(off)} px from the start, or cut`);
      await empty.context().close();

      // A short history: the older page arrives above, the message on screen stays put.
      const older = await at("chat-short-older", viewport);
      const row = older.locator('[data-message-id="m2"]');
      await older.evaluate(() => document.fonts.ready);
      const before = (await row.boundingBox())?.y ?? -1;
      await older.click("[data-older-messages]", { timeout: 5_000 });
      await older.locator('[data-message-id="l29"]').waitFor({ state: "attached", timeout: 5_000 });
      await older.waitForTimeout(300);
      const after = (await row.boundingBox())?.y ?? -999;
      // The button leaves with the last page.
      if (Math.abs(after - before) > 1) note(`loading older messages moves the view by ${Math.round(after - before)} px`);
      await older.context().close();

      // A long one opens at the latest message, scrolls, and keeps its place when the window moves up.
      const long = await at("conversation-long", viewport);
      await long.locator('[data-message-id="l999"]').waitFor({ timeout: 10_000 });
      await long.waitForTimeout(500);
      if ((await fromBottom(long)) > 1) note(`opens ${Math.round(await fromBottom(long))} px above the latest message`);
      const moved = await long.locator(".feed").evaluate(async (feed) => {
        const shownFrom = feed.getAttribute("data-above");
        feed.scrollTop = 200;
        const top = feed.getBoundingClientRect().top;
        const anchor = [...feed.querySelectorAll("[data-message-id]")].find((el) => el.getBoundingClientRect().bottom > top);
        const was = anchor?.getBoundingClientRect().top ?? 0;
        for (let i = 0; i < 100 && feed.getAttribute("data-above") === shownFrom; i++) await new Promise((done) => setTimeout(done, 20));
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return feed.getAttribute("data-above") === shownFrom ? null : (anchor?.getBoundingClientRect().top ?? 9999) - was;
      });
      if (moved === null || Math.abs(moved) > 1) note(`moving the window up moves the view by ${moved}`);
      await long.context().close();

      const unread = await at("chat-unread", viewport);
      await unread.locator("[data-new-divider]").waitFor({ timeout: 10_000 });
      await unread.waitForTimeout(500);
      const offset = await unread.evaluate(() => (document.querySelector("[data-new-divider]")?.getBoundingClientRect().top ?? 999) - (document.querySelector(".feed")?.getBoundingClientRect().top ?? 0));
      if (offset < -1 || offset > 60) note(`opens with the divider ${Math.round(offset)} px down`);
      await unread.context().close();
    }
    expect(problems).toEqual([]);
  }, 300_000);

  test("the typing dots move with motion allowed, for four waves, then rest", async () => {
    const problems: string[] = [];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const page = await at("chat-short", viewport, "no-preference");
      const lifts = await page.locator(".feed__dots").evaluate(async (dots) => {
        const highest = [...dots.children].map(() => 0);
        for (let i = 0; i < 40; i++) {
          [...dots.children].forEach((dot, at) => (highest[at] = Math.max(highest[at] ?? 0, dots.getBoundingClientRect().top - dot.getBoundingClientRect().top)));
          await new Promise((done) => setTimeout(done, 40));
        }
        return highest;
      });
      if (lifts.some((px) => px < 2)) problems.push(`${viewport.width} px: the dots rose ${lifts.map(Math.round).join(", ")} px`);
      // Four waves of 1 s, the last dot a third of a wave late.
      await page.waitForTimeout(4_500);
      const rest = await page.locator(".feed__dots").evaluate((dots) => [...dots.children].map((dot) => `${dot.getAnimations().length}/${getComputedStyle(dot).translate}/${getComputedStyle(dot).opacity}`));
      if (rest.some((r) => r !== "0/none/1")) problems.push(`${viewport.width} px: after four waves ${rest.join(" ")}`);
      await page.context().close();
    }
    expect(problems).toEqual([]);
  }, 120_000);

  test("a long name takes two lines on a phone, in a header no taller", async () => {
    expect(await everywhere("conversation", "[data-screen] .conversation-header__name", async () => undefined, (page) => page.evaluate(headerProblems))).toEqual([]);
  }, 300_000);

  test("no header, button, poll option or composer breaks a word onto a second line", async () => {
    const short = async (page: Page): Promise<void> => {
      await page.evaluate(() => document.querySelectorAll(".poll__label").forEach((el) => el.firstChild && (el.firstChild.nodeValue = "Oui")));
    };
    const found: string[] = [];
    for (const [screen, ready] of [["conversation", ".composer textarea"], ["group-poll", "[data-poll-option]"], ["call-one", ".call-room__bar"], ["call-group", ".call-room__bar"], ["call-speaker", ".call-room__bar"], ["call-incoming", ".call-incoming"], ["verify", "[data-safety-words]"]] as const) {
      const run = (prepare: (page: Page) => Promise<void>) => everywhere(screen, ready, prepare, (page) => page.evaluate(wrapProblems), [360, 412, 1200], [100]);
      found.push(...(await run(short)).map((p) => `${screen}: ${p}`));
      if (screen === "conversation") found.push(...(await run((page) => page.fill(".composer textarea", "Ok"))).map((p) => `${screen}, typing: ${p}`));
    }
    expect(found).toEqual([]);
  }, 900_000);

  test("a poll says that votes are public until one has voted, never that results are final, and its bar moves", async () => {
    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const page = await at("group-poll", { width: 390, height: 844 }, reducedMotion);
      await page.waitForSelector("[data-poll-fill]", { timeout: 10_000 });
      const feet = await page.locator("[data-poll]").evaluateAll((all) => all.map((el) => ({ open: el.querySelector("[data-share]") === null, text: (el as HTMLElement).innerText })));
      expect(feet.map((f) => f.text.includes("Votes are public"))).toEqual(feet.map((f) => f.open));
      expect(feet.some((f) => f.text.includes("Final results"))).toBe(false);
      const motion = await page.locator("[data-poll-fill]").first().evaluate((el) => {
        const style = getComputedStyle(el);
        return style.transitionDuration === "0s" || style.transitionProperty === "none" ? "none" : `${style.transitionProperty} ${style.transitionDuration} ${style.transitionTimingFunction}`;
      });
      expect(motion).toBe(reducedMotion === "reduce" ? "none" : "inline-size 0.32s cubic-bezier(0.2, 0, 0, 1)");
      await page.context().close();
    }
  }, 120_000);

  test("the profile card keeps its content while its sheet slides out", async () => {
    const page = await at("profile", { width: 390, height: 844 }, "no-preference");
    await page.waitForSelector(".profile-card__name", { timeout: 10_000 });
    await page.waitForTimeout(800);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);
    const leaving = await page.evaluate(() => document.querySelector(".profile-card__name-text")?.textContent ?? "");
    expect(leaving).toBe("Ana Morel");
    // And the sheet does leave.
    await page.locator(".profile-card").waitFor({ state: "hidden", timeout: 5_000 });
    await page.context().close();
  }, 120_000);

  test("the ringing card opens into the call, and tiles glide when someone joins or leaves", async () => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      for (const reducedMotion of ["no-preference", "reduce"] as const) {
        const moves = reducedMotion === "no-preference";
        const answer = await at("call-answer", viewport, reducedMotion);
        await answer.waitForSelector(".call-incoming", { timeout: 10_000 });
        await answer.waitForTimeout(800);
        const card = await answer.locator(".call-incoming").boundingBox();
        // The first clip of the call is the card's own rectangle.
        const from = await answer.evaluate(async () => {
          window.dispatchEvent(new Event("screens:answer"));
          for (let i = 0; i < 100 && !document.querySelector(".call-room"); i++) await new Promise((done) => setTimeout(done, 10));
          const room = document.querySelector(".call-room");
          const effect = room?.getAnimations().map((a) => a.effect).find((e): e is KeyframeEffect => e instanceof KeyframeEffect && e.getKeyframes().some((k) => "clipPath" in k));
          return effect ? String(effect.getKeyframes()[0]?.["clipPath"]) : "";
        });
        // The browser shortens "0 0 704px 0" to "0 0 704px".
        const [top, right = top, , left = right] = (from.split("round")[0]?.match(/[\d.]+/g) ?? []).map(Number);
        if (moves) {
          expect(Math.abs((top ?? -99) - (card?.y ?? 0))).toBeLessThan(2);
          expect(Math.abs((left ?? -99) - (card?.x ?? 0))).toBeLessThan(2);
        } else expect(from).toBe("");
        await answer.context().close();

        for (const change of ["screens:join", "screens:leave"]) {
          const page = await at("call-faces", viewport, reducedMotion);
          await page.waitForSelector(".call-room__grid [data-call-tile]", { timeout: 10_000 });
          await page.waitForTimeout(800);
          const glides = await page.evaluate(async (event) => {
            const tile = document.querySelector<HTMLElement>('.call-room__grid [data-call-tile="white"]');
            const size = tile?.querySelector(".call-tile__face")?.getBoundingClientRect().width ?? 0;
            window.dispatchEvent(new Event(event));
            await new Promise((done) => requestAnimationFrame(done));
            const frames = (tile?.getAnimations() ?? []).flatMap((a) => (a.effect instanceof KeyframeEffect ? a.effect.getKeyframes() : []));
            // Real sizes, never a stretched picture.
            const first = frames.find((k) => "--_d" in k);
            return { resized: !!first, from: first ? parseFloat(String(first["--_d"])) : 0, was: size, stretched: frames.some((k) => "scale" in k || String(k["transform"] ?? "").includes("scale")), moving: !!tile?.getAnimations().length };
          }, change);
          if (moves && glides.resized) expect(Math.abs(glides.from - glides.was)).toBeLessThan(1);
          if (moves) expect({ moving: glides.moving, stretched: glides.stretched }).toEqual({ moving: true, stretched: false });
          else expect(glides.resized).toBe(false);
          await page.context().close();
        }
      }
    }
  }, 180_000);

  test("a 1280x451 picture is stored as a banner without losing its edges", async () => {
    const page = await at("profile", { width: 390, height: 844 }, "reduce");
    await page.waitForSelector(".profile-card__name", { timeout: 10_000 });
    const stored = await page.evaluate(async () => {
      const source = new OffscreenCanvas(1280, 451);
      const draw = source.getContext("2d");
      if (!draw) return null;
      draw.fillStyle = "#808080";
      draw.fillRect(0, 0, 1280, 451);
      // One colour along each edge.
      for (const [colour, x, y, w, h] of [["#ff0000", 0, 0, 1280, 12], ["#00ff00", 0, 439, 1280, 12], ["#0000ff", 0, 12, 12, 427], ["#ffff00", 1268, 12, 12, 427]] as const) {
        draw.fillStyle = colour;
        draw.fillRect(x, y, w, h);
      }
      const module = "/src/features/profile/bannerImage.ts";
      const { encodeBanner } = (await import(/* @vite-ignore */ module)) as { encodeBanner: (picture: Blob) => Promise<Uint8Array> };
      const bytes = await encodeBanner(await source.convertToBlob({ type: "image/png" }));
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/webp" }));
      const out = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
      if (!out) return null;
      out.drawImage(bitmap, 0, 0);
      const at = (x: number, y: number): string => [...out.getImageData(x, y, 1, 1).data.slice(0, 3)].map((v) => (v > 180 ? "1" : "0")).join("");
      const { width: w, height: h } = bitmap;
      return { width: w, height: h, edges: [at(w >> 1, 2), at(w >> 1, h - 3), at(2, h >> 1), at(w - 3, h >> 1)] };
    });
    expect(stored).toEqual({ width: 1024, height: 361, edges: ["100", "010", "001", "110"] });
    await page.context().close();
  }, 120_000);

  test("the profile sheet writes the name once, keeps its accessible name and a readable close button on the banner", async () => {
    for (const screen of ["profile", "profile-banner"]) {
      for (const viewport of [{ width: 360, height: 800 }, { width: 1440, height: 900 }]) {
        const page = await at(screen, viewport, "reduce");
        await page.waitForSelector(".profile-card__name", { timeout: 10_000 });
        const dialog = page.getByRole("dialog", { name: "Ana Morel" });
        expect(await dialog.count()).toBe(1);
        const found = await page.evaluate(() => {
          const sheet = document.querySelector<HTMLElement>(".m3-sheet");
          const banner = document.querySelector(".profile-card__banner");
          const button = [...(sheet?.querySelectorAll("button") ?? [])].find((b) => !b.classList.contains("m3-sheet__handle") && b.closest(".m3-sheet__head"));
          if (!sheet || !banner || !button) return null;
          const names = [...sheet.querySelectorAll("h1, h2")].filter((h) => h.textContent?.includes("Ana Morel") && h.getBoundingClientRect().width > 2 && !h.classList.contains("m3-visually-hidden")).length;
          const r = button.getBoundingClientRect();
          const b = banner.getBoundingClientRect();
          const style = getComputedStyle(button);
          return {
            names,
            onBanner: r.top < b.bottom && r.bottom > b.top,
            onTop: button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
            target: Math.min(r.width, r.height) >= parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--target-min")),
            round: parseFloat(style.borderTopLeftRadius) >= r.width / 2 - 0.5,
            opaque: !/transparent|rgba\([^)]*, 0\)/.test(style.backgroundColor),
            flat: style.boxShadow === "none",
          };
        });
        expect(found).toEqual({ names: 1, onBanner: true, onTop: true, target: true, round: true, opaque: true, flat: true });
        await page.context().close();
      }
    }
  }, 180_000);
});
