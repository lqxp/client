/**
 * Zoom and pan of a shared screen on the viewer's side. The picture is
 * scaled from the centre of its tile; the pan is the offset of that centre,
 * bounded so the picture always covers the tile. Pure: the tile applies it.
 */
export const MAX_ZOOM = 4;
const STEP = 0.5;

export interface Size {
  width: number;
  height: number;
}
export interface Offset {
  x: number;
  y: number;
}
export interface View extends Offset {
  zoom: number;
}

export const clampZoom = (zoom: number): number => (Number.isFinite(zoom) ? Math.min(MAX_ZOOM, Math.max(1, zoom)) : 1);

/** One button step up (+1) or down (-1). */
export const zoomStep = (zoom: number, direction: 1 | -1): number => clampZoom(zoom + direction * STEP);

export function clampPan(pan: Offset, zoom: number, tile: Size): Offset {
  const x = (tile.width * (zoom - 1)) / 2;
  const y = (tile.height * (zoom - 1)) / 2;
  return { x: Math.min(x, Math.max(-x, pan.x)) + 0, y: Math.min(y, Math.max(-y, pan.y)) + 0 };
}

/** Zooms to `zoom` keeping the picture point under `at` (tile coordinates from the tile's centre) where it is. */
export function zoomAt(view: View, zoom: number, at: Offset, tile: Size): View {
  const next = clampZoom(zoom);
  const ratio = next / view.zoom;
  const pan = clampPan({ x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio }, next, tile);
  return { zoom: next, ...pan };
}
