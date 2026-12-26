/** Pure pieces of the call screens: the timer, the speaking state, the missed mark, the grid, the self-view corner, the verification state and the large tile. */
import type { CallEnd } from "@/qxp2/protocol";
import type { CallPhase } from "./callStore";
import type { CallTrust } from "./types";

/** "0:07", "12:34", "1:02:03". */
export function formatCallDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** RMS level (0..1) above which a quiet member starts speaking, and below which a speaking one stops. */
export const SPEAKING_ON = 0.04;
export const SPEAKING_OFF = 0.02;

/** Two thresholds, so a level hovering near one does not make the ring flicker. */
export function nextSpeaking(speaking: boolean, level: number): boolean {
  return speaking ? level >= SPEAKING_OFF : level >= SPEAKING_ON;
}

/** RMS of time-domain samples in -1..1. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const v of samples) sum += v * v;
  return Math.sqrt(sum / samples.length);
}

/** Whether a call that ended in `phase` leaves a missed mark in its conversation. */
export function leavesMissedMark(phase: CallPhase, end: CallEnd): boolean {
  // The caller's ring timeout sends a cancel, which can end the ring here before our own timer.
  return end.reason === "missed" || (phase === "incoming" && end.reason === "cancelled");
}

/** Where one face goes: its middle, its diameter, and the width its name may take. */
export interface Seat {
  x: number;
  y: number;
  d: number;
  name: number;
}
const LYING = 420;

/** `count` places in rows, the shorter row first; fewer places when a face would fall under `least`. */
function rows(x0: number, y0: number, x1: number, y1: number, count: number, text: number, most: number, least: number): Seat[] {
  const [w, h] = [x1 - x0, y1 - y0];
  const label = 12 + 19.6 * text;
  const fit = (m: number): { d: number; r: number; cols: number } | null => {
    let best: { d: number; r: number; cols: number } | null = null;
    for (let r = 1; r <= m; r++) {
      const cols = Math.ceil(m / r);
      const d = Math.min(w / cols - 14, h / r - label - 6, most);
      if (w / cols >= 78 * Math.max(1, text * 0.8) && (!best || d > best.d + 1)) best = { d, r, cols };
    }
    return best;
  };
  let m = count;
  let best = fit(m);
  while (m > 1 && !(best && best.d >= least)) best = fit(--m);
  const { d, r, cols } = best ?? { d: Math.max(least, Math.min(most, h - label)), r: 1, cols: 1 };
  const high = Math.min(h / r, d + label + 34);
  const top = y0 + (h - high * r) / 2;
  return Array.from({ length: r }, (_, j) => Math.floor(m / r) + (j >= r - (m % r) ? 1 : 0)).flatMap((n, j) => {
    const cell = n >= cols - 1 ? w / n : w / cols;
    return Array.from({ length: n }, (_, i): Seat => ({ x: x0 + w / 2 + (i - (n - 1) / 2) * cell, y: top + high * j + (high - label) / 2, d, name: cell - 8 }));
  });
}

/**
 * The places of `count` people in a box, from its size, the count and the
 * text size only, so nobody moves when somebody speaks. The first is the
 * large one, for who speaks. Fewer places than people: the last one says
 * how many more there are.
 */
export function seats(w: number, h: number, count: number, text = 1): Seat[] {
  if (count < 1 || w <= 0 || h <= 0) return [];
  const label = 12 + 21.6 * text;
  if (count === 1) return [{ x: w / 2, y: (h - label) / 2, d: Math.max(64, Math.min(w * 0.62, h - label - 30, 340)), name: w - 20 }];
  const others = count - 1;
  if (w < h * 1.15) {
    const d = Math.min(w * 0.46, h * 0.31, 200);
    return [{ x: w / 2, y: d / 2 + 14, d, name: w - 20 }, ...rows(0, d + label + 24, w, h, others, text, 124, 64)];
  }
  if (h < LYING) {
    const d = Math.min(h - label - 24, w * 0.3);
    return [{ x: w * 0.21, y: (h - label) / 2, d, name: w * 0.42 }, ...rows(w * 0.44, 0, w, h, others, text, 124, 64)];
  }
  const d = Math.min(w * 0.28, h * 0.42, 350);
  const under = others < 3 ? 0 : Math.min(130, h * 0.27);
  const upper = h - (under && under + label + 18);
  const y = upper / 2 - label / 2 + 8;
  const side = Math.min(d * 0.72, w * 0.2);
  return [
    { x: w / 2, y, d, name: w * 0.34 },
    { x: w * 0.18, y, d: side, name: w * 0.3 },
    ...(others > 1 ? [{ x: w * 0.82, y, d: side, name: w * 0.3 }] : []),
    ...(under ? rows(20, h - under - label - 12, w - 20, h, others - 2, text, under, 56) : [])
  ];
}

/** Who sits where: those who left go, those who came sit last, and who takes the large place changes seats with whoever had it. */
export function seated(before: readonly string[], here: readonly string[], large: string | null): string[] {
  const order = [...before.filter((id) => here.includes(id)), ...here.filter((id) => !before.includes(id))];
  const at = large === null ? -1 : order.indexOf(large);
  const first = order[0];
  if (at > 0 && large !== null && first !== undefined) {
    order[0] = large;
    order[at] = first;
  }
  return order;
}

/** The small self view of a 1:1 call sits in one corner of the stage (the core's `SelfViewCorner`). */
export type Corner = "topStart" | "topEnd" | "bottomStart" | "bottomEnd";
export const CORNERS: readonly Corner[] = ["topStart", "topEnd", "bottomStart", "bottomEnd"];

const corner = (top: boolean, start: boolean): Corner => (top ? (start ? "topStart" : "topEnd") : start ? "bottomStart" : "bottomEnd");

/** The corner nearest to a point of the stage (x from the inline start). */
export function nearestCorner(x: number, y: number, width: number, height: number): Corner {
  return corner(y < height / 2, x < width / 2);
}

/** The corner an arrow key moves the self view to, or null when the key is not an arrow. */
export function cornerAfterKey(from: Corner, key: string, rtl: boolean): Corner | null {
  const top = from.startsWith("top");
  const start = from.endsWith("Start");
  switch (key) {
    case "ArrowUp":
      return corner(true, start);
    case "ArrowDown":
      return corner(false, start);
    case "ArrowLeft":
      return corner(top, !rtl);
    case "ArrowRight":
      return corner(top, rtl);
    default:
      return null;
  }
}

/**
 * The verification state of a call member (three states). `contact`
 * is what the user knows of this person (`null` for a group member, who is
 * no contact); `announced` says the call's media keys are bound to its MLS
 * leaf, `refused` that its announcement did not verify.
 */
export function callTrust(contact: { verified: boolean; keyChanged: boolean } | null, announced: boolean, refused: boolean): CallTrust {
  if (refused || contact?.keyChanged) return "changed";
  return contact?.verified && announced ? "verified" : "auto";
}

/** The state the call header shows: the weakest of the other members'. */
export function worstTrust(all: readonly CallTrust[]): CallTrust {
  if (all.includes("changed")) return "changed";
  return all.length > 0 && all.every((t) => t === "verified") ? "verified" : "auto";
}

export type CallLayout = "gallery" | "speaker";

/** Who should have the large place: the one kept there, else who speaks; null leaves whoever has it, so silence moves nobody. */
export function wantsLarge(people: readonly { id: string; speaking: boolean }[], kept: string | null): string | null {
  return (people.find((p) => p.id === kept) ?? people.find((p) => p.speaking))?.id ?? null;
}
