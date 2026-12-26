/**
 * Damped spring with unit mass, as Compose's SpringSimulation models it:
 * natural frequency sqrt(stiffness), damping ratio `damping`. Positions are
 * normalised: 0 at the start, 1 at the target; velocity in units per second.
 */

export interface SpringParams {
  readonly damping: number;
  readonly stiffness: number;
}

/** Position and velocity at `t` seconds, from position `x0` and velocity `v0`. */
export function springState(spring: SpringParams, t: number, x0 = 0, v0 = 0): { x: number; v: number } {
  const w0 = Math.sqrt(spring.stiffness);
  const z = spring.damping;
  const d0 = x0 - 1;
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z);
    const b = (v0 + z * w0 * d0) / wd;
    const decay = Math.exp(-z * w0 * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    const d = decay * (d0 * cos + b * sin);
    const v = decay * ((b * wd - z * w0 * d0) * cos - (d0 * wd + z * w0 * b) * sin);
    return { x: 1 + d, v };
  }
  // Critically damped (the effects springs).
  const b = v0 + w0 * d0;
  const decay = Math.exp(-w0 * t);
  return { x: 1 + decay * (d0 + b * t), v: decay * (b - w0 * (d0 + b * t)) };
}

/** Time in seconds after which the spring stays within `tolerance` of the target. */
export function settleTime(spring: SpringParams, tolerance = 0.001, x0 = 0, v0 = 0): number {
  const dt = 0.0005;
  let last = 0;
  for (let t = 0; t <= 10; t += dt) {
    if (Math.abs(springState(spring, t, x0, v0).x - 1) > tolerance) last = t + dt;
  }
  return last;
}

export interface Stop {
  readonly progress: number;
  readonly value: number;
}

/**
 * Samples the spring over `durationMs` into the fewest `linear()` stops whose
 * interpolation stays within `maxError` of the analytic curve. The last stop
 * is exactly 1 so the animation ends on its target.
 */
export function springStops(spring: SpringParams, durationMs: number, maxError = 0.0025, x0 = 0, v0 = 0): Stop[] {
  const n = 2000;
  const seconds = durationMs / 1000;
  const samples: Stop[] = [];
  for (let i = 0; i <= n; i++) {
    const progress = i / n;
    samples.push({ progress, value: i === n ? 1 : springState(spring, progress * seconds, x0, v0).x });
  }
  const keep = new Set<number>([0, n]);
  const split = (a: number, b: number): void => {
    const sa = samples[a];
    const sb = samples[b];
    if (!sa || !sb || b - a < 2) return;
    let worst = -1;
    let worstError = 0;
    for (let i = a + 1; i < b; i++) {
      const s = samples[i];
      if (!s) continue;
      const line = sa.value + ((sb.value - sa.value) * (s.progress - sa.progress)) / (sb.progress - sa.progress);
      const error = Math.abs(s.value - line);
      if (error > worstError) {
        worstError = error;
        worst = i;
      }
    }
    if (worst < 0 || worstError <= maxError) return;
    keep.add(worst);
    split(a, worst);
    split(worst, b);
  };
  split(0, n);
  return [...keep].sort((a, b) => a - b).flatMap((i) => samples[i] ?? []);
}

/** Largest gap between the analytic curve and the stops' interpolation. */
export function stopsError(spring: SpringParams, durationMs: number, stops: readonly Stop[], x0 = 0, v0 = 0): number {
  const seconds = durationMs / 1000;
  let worst = 0;
  for (let i = 0; i <= 10000; i++) {
    const p = i / 10000;
    const k = stops.findIndex((s) => s.progress >= p);
    const hi = stops[Math.max(k, 1)];
    const lo = stops[Math.max(k, 1) - 1];
    if (!hi || !lo) continue;
    const line = lo.value + ((hi.value - lo.value) * (p - lo.progress)) / (hi.progress - lo.progress || 1);
    worst = Math.max(worst, Math.abs(springState(spring, p * seconds, x0, v0).x - line));
  }
  return worst;
}

const trim = (n: number, digits: number): string => {
  const s = n.toFixed(digits).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
};

/** CSS `linear()` easing for the stops. */
export function linearEasing(stops: readonly Stop[]): string {
  const parts = stops.map((s, i) =>
    i === 0 || i === stops.length - 1 ? trim(s.value, 4) : `${trim(s.value, 4)} ${trim(s.progress * 100, 2)}%`,
  );
  return `linear(${parts.join(", ")})`;
}
