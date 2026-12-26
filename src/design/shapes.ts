/**
 * Material shapes as CSS `polygon()` values, computed at build time so two
 * shapes interpolate in every engine: each outline is sampled into the same
 * number of points by arc length, starting straight above the centre and
 * going clockwise.
 *
 * The definitions are those of Compose's MaterialShapes.kt (androidx-main,
 * compose/material3/material3, read). Corners are rounded with
 * circular arcs; the `smoothing` part of Compose's CornerRounding is left out
 * (none of the shapes below sets it).
 */

export type MaterialShape = "circle" | "soft-burst" | "cookie-9" | "pentagon" | "pill" | "sunny" | "cookie-4" | "oval";

/** Points per outline: enough for the 20 spikes of the soft burst. */
export const SHAPE_POINTS = 32;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Vertex {
  readonly p: Point;
  /** Corner radius in the shape's own units; 0 keeps the corner sharp. */
  readonly r: number;
}

/** Arc length parametrised outline. */
interface Outline {
  readonly length: number;
  at(s: number): Point;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: Point) => Math.hypot(a.x, a.y);

function rotate(p: Point, deg: number, c: Point = { x: 0, y: 0 }): Point {
  const a = rad(deg);
  const o = sub(p, c);
  return { x: o.x * Math.cos(a) - o.y * Math.sin(a) + c.x, y: o.x * Math.sin(a) + o.y * Math.cos(a) + c.y };
}

/** Compose's customPolygon: `points` repeated `reps` times around `c`, mirrored in each section when asked. */
function repeated(points: readonly Vertex[], reps: number, mirroring = false, c: Point = { x: 0.5, y: 0.5 }): Vertex[] {
  if (!mirroring) {
    const out: Vertex[] = [];
    for (let i = 0; i < points.length * reps; i++) {
      const v = points[i % points.length] as Vertex;
      out.push({ p: rotate(v.p, (Math.floor(i / points.length) * 360) / reps, c), r: v.r });
    }
    return out;
  }
  const angles = points.map((v) => (Math.atan2(v.p.y - c.y, v.p.x - c.x) * 180) / Math.PI);
  const distances = points.map((v) => len(sub(v.p, c)));
  const sections = reps * 2;
  const section = 360 / sections;
  const out: Vertex[] = [];
  for (let it = 0; it < sections; it++) {
    for (let index = 0; index < points.length; index++) {
      const i = it % 2 === 0 ? index : points.length - 1 - index;
      if (i > 0 || it % 2 === 0) {
        const a0 = angles[0] ?? 0;
        const ai = angles[i] ?? 0;
        const a = rad(section * it + (it % 2 === 0 ? ai : section - ai + 2 * a0));
        const d = distances[i] ?? 0;
        out.push({ p: { x: Math.cos(a) * d + c.x, y: Math.sin(a) * d + c.y }, r: (points[i] as Vertex).r });
      }
    }
  }
  return out;
}

/** RoundedPolygon.star: outer and inner vertices alternate, the first outer one on the x axis. */
function star(perRadius: number, inner: number, r: number, turn = 0): Vertex[] {
  const out: Vertex[] = [];
  for (let i = 0; i < perRadius * 2; i++) {
    const radius = i % 2 === 0 ? 1 : inner;
    const a = (Math.PI * i) / perRadius;
    out.push({ p: rotate({ x: Math.cos(a) * radius, y: Math.sin(a) * radius }, turn), r });
  }
  return out;
}

/** Straight edges between `vertices`, each corner replaced by a circular arc of its radius. */
function roundedOutline(vertices: readonly Vertex[]): Outline {
  const n = vertices.length;
  const at = (i: number) => vertices[((i % n) + n) % n] as Vertex;
  // How far from each vertex the arc starts along both edges.
  const cuts = vertices.map((v, i) => {
    const toPrev = sub(at(i - 1).p, v.p);
    const toNext = sub(at(i + 1).p, v.p);
    const cos = (toPrev.x * toNext.x + toPrev.y * toNext.y) / (len(toPrev) * len(toNext));
    const half = Math.acos(Math.min(1, Math.max(-1, cos))) / 2;
    return v.r > 0 ? v.r / Math.tan(half) : 0;
  });
  // Two corners never claim more than the edge between them.
  const scale = vertices.map((v, i) => {
    const edge = len(sub(at(i + 1).p, v.p));
    const claim = (cuts[i] ?? 0) + (cuts[(i + 1) % n] ?? 0);
    return claim > edge ? edge / claim : 1;
  });
  type Segment = { kind: "line"; a: Point; b: Point; length: number } | { kind: "arc"; c: Point; r: number; from: number; sweep: number; length: number };
  const segments: Segment[] = [];
  const corners = vertices.map((v, i) => {
    const cut = (cuts[i] ?? 0) * Math.min(scale[i] ?? 1, scale[(i - 1 + n) % n] ?? 1);
    const toPrev = sub(at(i - 1).p, v.p);
    const toNext = sub(at(i + 1).p, v.p);
    const up = { x: toPrev.x / len(toPrev), y: toPrev.y / len(toPrev) };
    const un = { x: toNext.x / len(toNext), y: toNext.y / len(toNext) };
    const start = { x: v.p.x + up.x * cut, y: v.p.y + up.y * cut };
    const end = { x: v.p.x + un.x * cut, y: v.p.y + un.y * cut };
    return { start, end, v, cut, up, un };
  });
  for (let i = 0; i < n; i++) {
    const k = corners[i] as (typeof corners)[number];
    if (k.cut > 1e-9) {
      const half = Math.acos(Math.min(1, Math.max(-1, k.up.x * k.un.x + k.up.y * k.un.y))) / 2;
      const r = k.cut * Math.tan(half);
      const bis = { x: k.up.x + k.un.x, y: k.up.y + k.un.y };
      const bl = len(bis);
      const dist = r / Math.sin(half);
      const c = { x: k.v.p.x + (bis.x / bl) * dist, y: k.v.p.y + (bis.y / bl) * dist };
      const from = Math.atan2(k.start.y - c.y, k.start.x - c.x);
      let sweep = Math.atan2(k.end.y - c.y, k.end.x - c.x) - from;
      while (sweep > Math.PI) sweep -= 2 * Math.PI;
      while (sweep < -Math.PI) sweep += 2 * Math.PI;
      segments.push({ kind: "arc", c, r, from, sweep, length: Math.abs(sweep) * r });
    }
    const next = corners[(i + 1) % n] as (typeof corners)[number];
    segments.push({ kind: "line", a: k.end, b: next.start, length: len(sub(next.start, k.end)) });
  }
  const length = segments.reduce((sum, s) => sum + s.length, 0);
  return {
    length,
    at(s: number): Point {
      let left = ((s % length) + length) % length;
      for (const seg of segments) {
        if (left <= seg.length || seg === segments[segments.length - 1]) {
          const t = seg.length === 0 ? 0 : Math.min(1, left / seg.length);
          if (seg.kind === "line") return { x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t };
          const a = seg.from + seg.sweep * t;
          return { x: seg.c.x + Math.cos(a) * seg.r, y: seg.c.y + Math.sin(a) * seg.r };
        }
        left -= seg.length;
      }
      return { x: 0, y: 0 };
    },
  };
}

/** An ellipse with radii `rx`, `ry`, turned by `turn` degrees, sampled finely enough to be smooth. */
function ellipse(rx: number, ry: number, turn: number): Outline {
  const steps = 720;
  const vertices: Vertex[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    vertices.push({ p: rotate({ x: Math.cos(a) * rx, y: Math.sin(a) * ry }, turn), r: 0 });
  }
  return roundedOutline(vertices);
}

function outlineOf(name: MaterialShape): Outline {
  switch (name) {
    case "circle":
      return ellipse(1, 1, 0);
    case "oval":
      return ellipse(1, 0.64, -45);
    case "soft-burst":
      return roundedOutline(repeated([{ p: { x: 0.193, y: 0.277 }, r: 0.053 }, { p: { x: 0.176, y: 0.055 }, r: 0.053 }], 10));
    case "cookie-9":
      return roundedOutline(star(9, 0.8, 0.5, -90));
    case "cookie-4":
      return roundedOutline(repeated([{ p: { x: 1.237, y: 1.236 }, r: 0.258 }, { p: { x: 0.5, y: 0.918 }, r: 0.233 }], 4));
    case "sunny":
      return roundedOutline(star(8, 0.8, 0.15));
    case "pentagon":
      return roundedOutline(repeated([
        { p: { x: 0.5, y: -0.009 }, r: 0.172 },
        { p: { x: 1.03, y: 0.365 }, r: 0.164 },
        { p: { x: 0.828, y: 0.97 }, r: 0.169 },
      ], 1, true));
    case "pill":
      return roundedOutline(repeated([
        { p: { x: 0.961, y: 0.039 }, r: 0.426 },
        { p: { x: 1.001, y: 0.428 }, r: 0 },
        { p: { x: 1, y: 0.609 }, r: 1 },
      ], 2, true));
  }
}

/**
 * `SHAPE_POINTS` points of the outline in a unit box: the centre of the
 * points' bounds sits at (0.5, 0.5) and the farthest point at 0.5 from it,
 * so a shape turning inside its box is never cut off.
 */
export function shapePoints(name: MaterialShape): Point[] {
  const outline = outlineOf(name);
  const fine: Point[] = [];
  const steps = 4096;
  for (let i = 0; i < steps; i++) fine.push(outline.at((outline.length * i) / steps));
  const xs = fine.map((p) => p.x);
  const ys = fine.map((p) => p.y);
  const c = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  // Start where the outline crosses the upward ray from the centre.
  let start = 0;
  let best = Infinity;
  fine.forEach((p, i) => {
    const off = Math.abs(Math.atan2(p.x - c.x, -(p.y - c.y)));
    if (p.y < c.y && off < best) {
      best = off;
      start = i;
    }
  });
  // Clockwise on screen (y grows downwards) means the angle from the centre increases.
  const angle = (i: number) => {
    const p = fine[i % steps] as Point;
    return Math.atan2(p.y - c.y, p.x - c.x);
  };
  const a0 = angle(start);
  const a1 = angle(start + 8);
  const direction = Math.sin(a1 - a0) >= 0 ? 1 : -1;
  const s0 = (outline.length * start) / steps;
  const points: Point[] = [];
  for (let i = 0; i < SHAPE_POINTS; i++) points.push(outline.at(s0 + (direction * outline.length * i) / SHAPE_POINTS));
  const reach = Math.max(...fine.map((p) => len(sub(p, c))));
  return points.map((p) => ({ x: 0.5 + (p.x - c.x) / (2 * reach), y: 0.5 + (p.y - c.y) / (2 * reach) }));
}

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

export function shapePolygon(name: MaterialShape): string {
  return `polygon(${shapePoints(name).map((p) => `${pct(p.x)} ${pct(p.y)}`).join(",")})`;
}
