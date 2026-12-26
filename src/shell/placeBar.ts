/** The shape of the phone bar's tab (measures: chat-design "bar 4"). px, in the bar's own box. */

const ROUND = 20;
const HOLLOW = 12;
/** Between a tab and its neighbours. */
const SIDE = 2;

/** Where the open tab starts and ends. The first and the last run out of the window. */
export function tabEdges(index: number, places: number, width: number): [number, number] {
  const place = width / places;
  return [index === 0 ? -ROUND : place * index + SIDE, index === places - 1 ? width + ROUND : place * (index + 1) - SIDE];
}

/** The start half of a tab: hollow corner above, round corner below, open at its far side. */
export function halfPath(width: number, end: number): string {
  return `M${-HOLLOW} 0Q0 0 0 ${HOLLOW}V${end - ROUND}Q0 ${end} ${ROUND} ${end}H${width}`;
}
