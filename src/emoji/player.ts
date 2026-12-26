/**
 * Loaded on demand by animate.ts: reads the animation bundle (layout in
 * scripts/gen-emoji.ts) and plays animations on canvas with the Lottie light
 * player, which has no expression engine and so needs no `eval`.
 */
import lottie from "lottie-web/build/player/lottie_light_canvas";
import type { AnimationItem } from "lottie-web";
import { inflateSync } from "fflate";
import bundleUrl from "@emoji-assets/noto-animated.bin?url";
import { readBundle } from "./bundle";

export interface Animator {
  attach(host: HTMLElement): void;
  release(host: HTMLElement): void;
  releaseAll(): void;
}

/**
 * Times an emoji repeats after its first play, then it rests on its last
 * frame: an open chat list would otherwise redraw forever and keep the
 * page busy while nothing happens. It plays again when it scrolls back in.
 */
const REPEATS = 2;
/** Players alive at once (emoji on screen); beyond that an emoji keeps its glyph. */
const MAX_PLAYERS = 64;
/** Characters of inflated animation text kept for reuse (the largest family is 2.1 M). */
const MAX_CACHED_CHARS = 4_000_000;

export async function createAnimator(): Promise<Animator> {
  const response = await fetch(bundleUrl, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`emoji bundle: HTTP ${response.status}`);
  const { header, body } = readBundle(new Uint8Array(await response.arrayBuffer()));
  const familyText = new Map<number, Record<string, string>>();
  let cachedChars = 0;
  const charsOf = (texts: Record<string, string>) => Object.values(texts).reduce((sum, text) => sum + text.length, 0);
  const players = new Map<HTMLElement, AnimationItem>();

  // Animations stored per family; each player gets its own parsed copy,
  // since the player writes into the data it is given.
  function animationText(emoji: string): string | null {
    const family = header.emoji[emoji];
    if (family === undefined) return null;
    let texts = familyText.get(family);
    if (texts) {
      familyText.delete(family);
    } else {
      const [offset, size] = header.families[family] ?? [0, 0];
      const parsed: unknown = JSON.parse(new TextDecoder().decode(inflateSync(body.subarray(offset, offset + size))));
      texts = {};
      if (parsed !== null && typeof parsed === "object") {
        for (const key of Object.keys(parsed)) texts[key] = JSON.stringify(Reflect.get(parsed, key));
      }
      cachedChars += charsOf(texts);
      for (const [old, oldTexts] of familyText) {
        if (cachedChars <= MAX_CACHED_CHARS) break;
        familyText.delete(old);
        cachedChars -= charsOf(oldTexts);
      }
    }
    familyText.set(family, texts);
    return texts[emoji] ?? null;
  }

  // A player exists only while its emoji is on screen (or about to be):
  // scrolling a long conversation never piles up canvases.
  function start(host: HTMLElement): void {
    if (players.has(host) || players.size >= MAX_PLAYERS || !host.isConnected) return;
    const text = animationText(host.textContent ?? "");
    if (!text) return;
    const frame = document.createElement("span");
    frame.className = "emoji__frame";
    frame.setAttribute("aria-hidden", "true");
    host.append(frame);
    const animationData: unknown = JSON.parse(text);
    const player = lottie.loadAnimation({
      container: frame,
      renderer: "canvas",
      loop: REPEATS,
      autoplay: false,
      animationData,
      rendererSettings: { clearCanvas: true, preserveAspectRatio: "xMidYMid meet" },
    });
    players.set(host, player);
    player.addEventListener("DOMLoaded", () => {
      host.classList.add("is-animated");
      player.play();
    });
  }

  function stop(host: HTMLElement): void {
    const player = players.get(host);
    if (!player) return;
    players.delete(host);
    player.destroy();
    host.classList.remove("is-animated");
    host.querySelector(":scope > .emoji__frame")?.remove();
  }

  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!(entry.target instanceof HTMLElement)) continue;
      if (entry.isIntersecting) start(entry.target);
      else stop(entry.target);
    }
  }, { rootMargin: "128px 0px" });

  const observed = new Set<HTMLElement>();

  function attach(host: HTMLElement): void {
    observed.add(host);
    seen.observe(host);
  }

  function release(host: HTMLElement): void {
    observed.delete(host);
    seen.unobserve(host);
    stop(host);
  }

  return {
    attach,
    release,
    releaseAll() {
      for (const host of [...observed]) release(host);
    },
  };
}
