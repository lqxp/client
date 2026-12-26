/**
 * Where a bottom sheet comes to rest, as translateY offsets from fully open
 * (0) to hidden (the panel's height). Pure, so the gesture rules are tested
 * without a DOM.
 */
import { tokenSource } from "@/design/tokens";

/** A compact window, where modals are bottom sheets. */
export const COMPACT_WINDOW = `(width < ${tokenSource.window.medium}px)`;

export type SheetStop = "full" | "half" | "hidden";

export interface SheetStops {
  readonly full: number;
  /** Absent for a sheet sized to its content. */
  readonly half: number | null;
  readonly hidden: number;
}

/**
 * Offsets of a sheet `height` px tall in a viewport `viewport` px tall. The
 * half stop shows half the viewport, and only exists when the sheet is
 * taller than that.
 */
export function sheetStops(height: number, viewport: number, withHalf: boolean): SheetStops {
  const halfOffset = height - viewport / 2;
  return { full: 0, half: withHalf && halfOffset > 0 ? halfOffset : null, hidden: height };
}

function ordered(stops: SheetStops): [SheetStop, number][] {
  const list: [SheetStop, number][] = [["full", stops.full]];
  if (stops.half !== null) list.push(["half", stops.half]);
  list.push(["hidden", stops.hidden]);
  return list;
}

export function offsetOf(stops: SheetStops, stop: SheetStop): number {
  return stop === "half" ? (stops.half ?? stops.full) : stops[stop];
}

/**
 * The stop a released sheet settles on. A fling at `fling` px/s or more
 * (positive is down) goes to the next stop that way; otherwise the nearest
 * stop wins, except that moving `threshold` px away from where the drag
 * started is enough to reach the neighbouring stop.
 */
export function settleStop(stops: SheetStops, from: SheetStop, position: number, velocity: number, threshold: number, fling: number): SheetStop {
  const list = ordered(stops);
  if (Math.abs(velocity) >= fling) {
    const ahead = velocity > 0 ? list.find(([, at]) => at > position) : [...list].reverse().find(([, at]) => at < position);
    return (ahead ?? (velocity > 0 ? list[list.length - 1] : list[0]))?.[0] ?? from;
  }
  let nearest = list[0];
  for (const entry of list) if (nearest && Math.abs(entry[1] - position) < Math.abs(nearest[1] - position)) nearest = entry;
  const origin = offsetOf(stops, from);
  if (nearest?.[0] === from && Math.abs(position - origin) > threshold) {
    const index = list.findIndex(([name]) => name === from);
    const neighbour = list[index + (position > origin ? 1 : -1)];
    if (neighbour) return neighbour[0];
  }
  return nearest?.[0] ?? from;
}
