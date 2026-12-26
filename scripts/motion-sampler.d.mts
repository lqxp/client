/** Types for the animation-conflict sampler (plain ESM shared with the E2E scripts). */

export type MotionViolationKind = "two" | "style" | "jump" | "reduced";

export interface MotionViolation {
  kind: MotionViolationKind;
  step: string;
  detail: string;
}

export interface TraceColumn {
  selector: string;
  prop: string;
}

/** One frame: its time (ms), then the numbers of each column (null: no element). */
export type TraceRow = [number, ...(number[] | null)[]];

export interface MotionSampler {
  frames: number;
  animationsSeen: number;
  violations: MotionViolation[];
  setStep(step: string): void;
  startTrace(name: string, columns: TraceColumn[]): void;
  stopTrace(name: string): TraceRow[];
}

export function installMotionSampler(options: { reducedLimitMs: number }): void;
export function maxSpeeds(rows: TraceRow[]): number[];
