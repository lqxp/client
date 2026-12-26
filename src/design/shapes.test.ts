// The loading indicator's polygons: same point count, same start, inside the box, the right number of lobes.
// Run: bun test src/design/shapes.test.ts
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { LOADING_SHAPES, generateShapesCss } from "./generate";
import { SHAPE_POINTS, shapePoints, shapePolygon } from "./shapes";
import type { MaterialShape } from "./shapes";
import { tokenSource } from "./tokens";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ALL: MaterialShape[] = ["circle", ...LOADING_SHAPES];

const radius = (p: { x: number; y: number }) => Math.hypot(p.x - 0.5, p.y - 0.5);

/** Local maxima of the distance to the centre around the closed outline. */
function lobes(name: MaterialShape): number {
  const r = shapePoints(name).map(radius);
  const n = r.length;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const here = r[i] ?? 0;
    if (here > (r[(i - 1 + n) % n] ?? 0) + 1e-4 && here >= (r[(i + 1) % n] ?? 0)) count++;
  }
  return count;
}

describe("material shapes", () => {
  for (const name of ALL) test(`${name}: 64 points inside the unit box, starting straight above the centre and going clockwise`, () => {
    const points = shapePoints(name);
    expect(points.length).toBe(SHAPE_POINTS);
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(-1e-9);
      expect(p.x).toBeLessThanOrEqual(1 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(-1e-9);
      expect(p.y).toBeLessThanOrEqual(1 + 1e-9);
    }
    const first = points[0] ?? { x: 0, y: 0 };
    expect(first.y).toBeLessThan(0.5);
    expect(Math.abs(first.x - 0.5)).toBeLessThan(0.03);
    // Clockwise on screen: the second point lies to the right of the first.
    expect((points[1] ?? first).x).toBeGreaterThan(first.x);
    expect(Math.max(...points.map(radius))).toBeLessThanOrEqual(0.5 + 1e-9);
    expect(shapePolygon(name).match(/%/g)?.length).toBe(SHAPE_POINTS * 2);
  });

  test("the circle is round: every point at 0.5 from the centre", () => {
    for (const p of shapePoints("circle")) expect(Math.abs(radius(p) - 0.5)).toBeLessThan(1e-3);
  });

  test("lobes: 10 for the soft burst, 9 for the 9-sided cookie, 8 for sunny, 4 for the 4-sided cookie, 5 for the pentagon, 2 for the pill and the oval", () => {
    expect(lobes("soft-burst")).toBe(10);
    expect(lobes("cookie-9")).toBe(9);
    expect(lobes("sunny")).toBe(8);
    expect(lobes("cookie-4")).toBe(4);
    expect(lobes("pentagon")).toBe(5);
    expect(lobes("pill")).toBe(2);
    expect(lobes("oval")).toBe(2);
  });

  test("the oval is 0.64 as wide as it is long, along the diagonal", () => {
    const r = shapePoints("oval").map(radius);
    expect(Math.min(...r) / Math.max(...r)).toBeCloseTo(0.64, 2);
  });

  test("the committed shapes.css is generated from the source", () => {
    expect(fs.readFileSync(path.join(ROOT, "src", "styles", "shapes.css"), "utf8")).toBe(generateShapesCss(tokenSource));
  });
});
