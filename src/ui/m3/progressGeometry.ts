/**
 * SVG geometry of the progress indicators, from the progress tokens. Paths
 * are in px with the stroke centred on the line.
 */
import { tokenSource } from "@/design/tokens";

const t = tokenSource.components.progress;

/** Widest bar a wave is drawn for; a wider bar shows the last stretch flat. */
export const WAVE_SPAN = 2400;

/**
 * A sine-like wave along y = height / 2: quadratic arcs whose control point
 * sits at twice the amplitude, each `T` mirrors the previous arc.
 */
export function wavePath(wavelength: number, amplitude = t.amplitude, height = t["wave-height"], span = WAVE_SPAN + wavelength): string {
  const mid = height / 2;
  const half = wavelength / 2;
  const parts = [`M0 ${mid}Q${half / 2} ${mid - 2 * amplitude} ${half} ${mid}`];
  for (let x = wavelength; x <= span; x += half) parts.push(`T${x} ${mid}`);
  return parts.join("");
}

export interface Circle {
  /** Side of the square viewBox. */
  readonly size: number;
  readonly radius: number;
  readonly path: string;
  /** The track stays a plain circle under a wavy arc. */
  readonly track: string;
  /** Track gap on each side of the arc, in hundredths of the circumference (pathLength 100). */
  readonly gap: number;
}

/** The circular indicator: a circle, or a circle whose radius waves `amplitude` px in and out. */
export function circle(wavy: boolean): Circle {
  const size = wavy ? t["circular-wave"] : t.circular;
  const thickness = t.thickness;
  const amplitude = wavy ? t["circular-amplitude"] : 0;
  const radius = (size - thickness) / 2 - amplitude;
  const c = size / 2;
  const waves = Math.max(1, Math.round((2 * Math.PI * radius) / t["circular-wavelength"]));
  const steps = wavy ? waves * 12 : 4;
  const points: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (2 * Math.PI * i) / steps - Math.PI / 2;
    const r = radius + amplitude * Math.sin(waves * (a + Math.PI / 2));
    points.push(`${round(c + r * Math.cos(a))} ${round(c + r * Math.sin(a))}`);
  }
  const track = `M${c} ${c - radius}A${radius} ${radius} 0 1 1 ${c} ${c + radius}A${radius} ${radius} 0 1 1 ${c} ${c - radius}`;
  const path = wavy ? `M${points.join("L")}Z` : track;
  // The round caps reach half a thickness past each end of the arc.
  const gap = ((t.gap + thickness) / (2 * Math.PI * radius)) * 100;
  return { size, radius, path, track, gap: round(gap) };
}

const round = (v: number) => Math.round(v * 100) / 100;
