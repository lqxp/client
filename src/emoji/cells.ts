/** Where a key goes in a grid of `count` cells, `columns` in a row; null for a key that does not move. The rows end where they end: no wrapping. */
export function nextCell(key: string, from: number, count: number, columns: number): number | null {
  const to = { ArrowRight: from + 1, ArrowLeft: from - 1, ArrowDown: from + columns, ArrowUp: from - columns, Home: 0, End: count - 1 }[key];
  if (to === undefined) return null;
  return to < 0 || to >= count ? from : to;
}
