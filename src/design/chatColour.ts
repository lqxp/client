/**
 * The colour of a chat, from its picture (32 x 32 pixels) or its initials'
 * accent: the hue that holds the most colour, brought to a lightness where
 * white (dark theme) or black (light theme) text reads. Never violet. The app
 * computes the same; chatColour.json is the table both are tested against.
 */
import { contrast } from "@/features/profile/tones";

type Lab = readonly [number, number, number];
export interface ChatColour {
  readonly dark: string;
  readonly light: string;
}

const HUES = 24;
/** Below this chroma a pixel counts as grey. */
const GREY = 0.02;
/** The winning hue holds at least this part of the picture; else its mean colour is taken. */
const ENOUGH = 0.06;

export const channels = (hex: string): number[] => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const hexOf = (rgb: readonly number[]): string => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

function lab(rgb: readonly number[]): Lab {
  const [r = 0, g = 0, b = 0] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function unlab([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = (v: number): number => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  return hexOf([
    channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]);
}

/** RGBA bytes of a small picture to its colour; `null` when nothing in it is opaque. */
export function pickColour(rgba: ArrayLike<number>): string | null {
  const bins = Array.from({ length: HUES }, () => ({ chroma: 0, L: 0, a: 0, b: 0, n: 0 }));
  const all = { L: 0, a: 0, b: 0, n: 0 };
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) < 128) continue;
    const [L, a, b] = lab([rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0]);
    all.L += L;
    all.a += a;
    all.b += b;
    all.n++;
    const chroma = Math.hypot(a, b);
    if (chroma < GREY || L <= 0.12 || L >= 0.97) continue;
    const turn = (Math.atan2(b, a) / (2 * Math.PI) + 1) % 1;
    const bin = bins[Math.min(HUES - 1, Math.floor(turn * HUES))];
    if (!bin) continue;
    bin.chroma += chroma;
    bin.L += L;
    bin.a += a;
    bin.b += b;
    bin.n++;
  }
  if (!all.n) return null;
  const best = bins.reduce((x, y) => (y.chroma > x.chroma ? y : x));
  const mean = best.n >= ENOUGH * all.n && best.n > 0 ? best : all;
  return unlab([mean.L / mean.n, mean.a / mean.n, mean.b / mean.n]);
}

/** Violet: blue with more red than green. A step of rounding, or a grey, is none. */
function violet(hex: string): boolean {
  const [r = 0, g = 0, b = 0] = channels(hex);
  return b > r && r > g + 8;
}

/** A violet turned to its nearer neighbour (blue or red), as light and as strong as the screen allows; anything else as it is. */
export function noViolet(hex: string): string {
  if (!violet(hex)) return hex;
  const [L, a, b] = lab(channels(hex));
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const to = ((hue < 312 ? 255 : 15) * Math.PI) / 180;
  // Out of the screen's range, the clipping gives a violet again: then less strong.
  let out = hex;
  for (let chroma = Math.hypot(a, b); violet(out); chroma *= 0.9) out = unlab([L, chroma * Math.cos(to), chroma * Math.sin(to)]);
  return out;
}

/** The violet hues of a surface go to blue or red. */
function turned(a: number, b: number): [number, number] {
  const chroma = Math.hypot(a, b);
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (hue <= 275 || hue >= 350) return [a, b];
  const to = ((hue < 312 ? 255 : 15) * Math.PI) / 180;
  return [chroma * Math.cos(to), chroma * Math.sin(to)];
}

/**
 * The two colours of a QR code from a page's or a friend's: a light tint and a
 * near black of the same hue, the same in both themes. Under 7:1 (no
 * hue does it, a guard for the numbers here), black on white.
 */
export function codeColours(hex: string): { ground: string; ink: string } {
  const [, a0, b0] = lab(channels(noViolet(hex)));
  const [a, b] = turned(a0, b0);
  const chroma = Math.hypot(a, b);
  const at = (lightness: number, most: number): string => {
    const k = chroma ? Math.min(most, 2 * chroma) / chroma : 0;
    return unlab([lightness, a * k, b * k]);
  };
  const ground = at(0.87, 0.085);
  const ink = at(0.215, 0.038);
  return contrast(ground, ink) >= 7 ? { ground, ink } : { ground: "#ffffff", ink: "#000000" };
}

/** The surface a colour gives in each theme. */
export function sheetOf(hex: string): ChatColour {
  const [L, a0, b0] = lab(channels(hex));
  const [a, b] = turned(a0, b0);
  const chroma = Math.hypot(a, b);
  const at = (lightness: number, most: number): string => {
    const k = chroma ? Math.min(1, most / chroma) : 0;
    return unlab([lightness, a * k, b * k]);
  };
  return { dark: at(Math.min(0.43, Math.max(0.34, L)), 0.12), light: at(0.87, 0.07) };
}

/** `part` of `a` over `b`. */
export const mix = (a: string, b: string, part: number): string => {
  const under = channels(b);
  return hexOf(channels(a).map((v, i) => v * part + (under[i] ?? 0) * (1 - part)));
};

/** The colours of the initials, before the steps of `sheetOf`. */
export const ACCENT_COLOURS: Readonly<Record<string, string>> = {
  amber: "#653e00", blue: "#0b497c", green: "#255023", olive: "#4e4807", rose: "#763037", slate: "#3b4950", teal: "#00504b", copper: "#733510",
};

/** The quiet surface of the lock's panel, from the colour of its picture: half of it, hardly any lightness. */
export function panelOf(hex: string): ChatColour {
  const [L, a, b] = lab(channels(hex));
  const chroma = Math.hypot(a, b);
  let hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (hue > 275 && hue < 350) hue = hue < 312 ? 255 : 15;
  const at = (lightness: number, part: number): string => unlab([lightness, part * Math.cos((hue * Math.PI) / 180), part * Math.sin((hue * Math.PI) / 180)]);
  return { dark: at(Math.min(0.33, Math.max(0.28, 0.3 + (L - 0.5) * 0.1)), Math.min(0.062, 0.55 * chroma)), light: at(0.925, Math.min(0.032, 0.25 * chroma)) };
}
