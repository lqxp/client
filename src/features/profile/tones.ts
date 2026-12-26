/**
 * The colours of a profile's sheets, from its owner's one colour: the first
 * sheet is that colour, moved away from the page until it shows (1.5:1), the
 * later ones fade to 26 % of it; text is black or white by contrast; a line
 * separates two neighbours less than 1.14:1 apart.
 */
export type Theme = "dark" | "light";

/** The page the sheets lie on. */
export const SURFACES: Record<Theme, string> = { dark: "#101418", light: "#f2f3fa" };

export interface Sheet {
  readonly fill: string;
  readonly ink: "#000000" | "#ffffff";
  readonly line: boolean;
}

const rgb = (c: string): number[] => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
const luminance = (c: string): number =>
  rgb(c).reduce((sum, value, i) => {
    const v = value / 255;
    return sum + (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * ([0.2126, 0.7152, 0.0722][i] ?? 0);
  }, 0);

export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `k` of `a`, the rest of `b`. */
const mix = (a: string, b: string, k: number): string => {
  const y = rgb(b);
  return "#" + rgb(a).map((v, i) => Math.round(v * k + (y[i] ?? 0) * (1 - k)).toString(16).padStart(2, "0")).join("");
};

export const inkOn = (c: string): Sheet["ink"] => (contrast(c, "#000000") >= contrast(c, "#ffffff") ? "#000000" : "#ffffff");

/** `colour`, lightened on a dark page or darkened on a light one until it shows. */
export function firstTone(colour: string, theme: Theme): string {
  const toward = theme === "dark" ? "#ffffff" : "#000000";
  let k = 1;
  while (k > 0 && contrast(mix(colour, toward, k), SURFACES[theme]) < 1.5) k -= 0.02;
  return mix(colour, toward, Math.max(0, k));
}

export function tones(colour: string, theme: Theme, count: number): Sheet[] {
  const first = firstTone(colour, theme);
  const out: Sheet[] = [];
  for (let i = 0; i < count; i++) {
    const fill = mix(first, SURFACES[theme], count < 2 ? 1 : 1 - 0.74 * (i / (count - 1)));
    const above = out[i - 1];
    out.push({ fill, ink: inkOn(fill), line: above !== undefined && contrast(fill, above.fill) < 1.14 });
  }
  return out;
}
