/**
 * Animated emoji (Noto Emoji Animation, drawn by the Lottie light canvas
 * player). The whole animation set is one file of the signed release
 * (9.7 MB), fetched whole once a conversation has been opened and the page is idle
 * (never in the first load, never for who does not get that far), whether or not an emoji
 * is on screen, so the server learns neither which emoji are displayed nor when one first was. An emoji shown
 * earlier waits for that same fetch (showing one starts nothing). Until it is there, and whenever motion is reduced or data
 * saving is on, the emoji stays the static glyph.
 */
import type { Animator } from "./player";

/** After start-up, before the 9.7 MB set is fetched. */
const START_DELAY_MS = 4000;
const REDUCE = "(prefers-reduced-motion: reduce)";
const hosts = new Set<HTMLElement>();
let animator: Animator | null = null;
let loading: Promise<void> | null = null;
/** Set after a failed fetch: every new emoji would otherwise fetch 9.7 MB again. */
let failed = false;
/** The start-up fetch is due: an emoji shown before then just waits for it. */
let due = false;
/** A conversation was opened: before that nothing on screen can move. */
let wanted = false;

function allowed(): boolean {
  const connection: unknown = Reflect.get(navigator, "connection");
  const saveData = connection !== null && typeof connection === "object" && Reflect.get(connection, "saveData") === true;
  return !matchMedia(REDUCE).matches && !saveData;
}

/** Fetches the animation set if it is not there yet. Only the start-up timer and a motion preference calls it; showing an emoji never does. */
function loadEmojiAnimations(): void {
  if (!due || !wanted || animator || loading || failed || !allowed()) return;
  loading = import("./player")
    .then(async (module) => {
      const loaded = await module.createAnimator();
      animator = loaded;
      if (allowed()) for (const host of hosts) loaded.attach(host);
    })
    .catch((error: unknown) => {
      // The glyphs stay; allowing motion again retries.
      failed = true;
      console.warn("animated emoji unavailable:", error);
    })
    .finally(() => {
      loading = null;
    });
}

const whenIdle = (): void => {
  if ("requestIdleCallback" in window) requestIdleCallback(loadEmojiAnimations, { timeout: 5000 });
  else loadEmojiAnimations();
};

/** A conversation opened, whatever it holds. */
export function wantEmojiAnimations(): void {
  if (wanted) return;
  wanted = true;
  if (due) whenIdle();
}

/** Follows the reduced-motion preference and fetches the set once the page is idle, whatever is on screen. Called once at boot. */
export function startEmojiAnimations(): void {
  const media = matchMedia(REDUCE);
  media.addEventListener("change", () => {
    if (media.matches) animator?.releaseAll();
    else if (animator) for (const host of hosts) animator.attach(host);
    else if (due) {
      failed = false;
      loadEmojiAnimations();
    }
  });
  // Always, so the server learns nothing from when the first emoji is shown (activity timing);
  // a few seconds after start, so it never competes with the first load. A hidden page runs no timer:
  // it waits until the page is shown.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = (): void => {
    clearTimeout(timer);
    if (document.hidden || due) return;
    timer = setTimeout(() => {
      due = true;
      // The emoji font too (one file for every emoji), even with reduced motion: fetched when
      // the first emoji is drawn, it would tell the server that a message held one.
      void document.fonts.load('1em "Noto Color Emoji"', "\u{1F600}").catch(() => undefined);
      whenIdle();
    }, START_DELAY_MS);
  };
  document.addEventListener("visibilitychange", arm);
  arm();
}

const MAX_HOSTS = 2000;

export function attachEmoji(host: HTMLElement): void {
  if (hosts.size >= MAX_HOSTS) for (const old of hosts) if (!old.isConnected) releaseEmoji(old);
  hosts.add(host);
  if (animator && allowed()) animator.attach(host);
}

export function releaseEmoji(host: HTMLElement): void {
  hosts.delete(host);
  animator?.release(host);
}

export function attachEmojiIn(root: Element): void {
  for (const host of root.querySelectorAll<HTMLElement>("span.emoji")) attachEmoji(host);
}

export function releaseEmojiIn(root: Element): void {
  for (const host of root.querySelectorAll<HTMLElement>("span.emoji")) releaseEmoji(host);
}
