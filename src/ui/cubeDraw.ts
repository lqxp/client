/**
 * The QxChat cube: 7 layers of 7 x 7 cells whose front carries the bubble of
 * the logo. Pure drawing on a 2D context, driven by CubePose; what moves and
 * when is in cubeStage.ts.
 */
import { springState } from "@/design/spring";
import { tokenSource } from "@/design/tokens";

type Vec = [number, number, number];
type Rgb = readonly [number, number, number];
type Inks = Readonly<Record<"front" | "top" | "side" | "paper" | "ground", Rgb>>;

/** The bubble of the logo on a face of 7 x 7 cells. */
const BUBBLE = [".......", ".#####.", ".#####.", ".#####.", ".#####.", "..#....", "......."];
/** The order in which the layers turn, one per character typed. */
export const ORDER = [3, 0, 5, 1, 6, 2, 4] as const;
/** The three moves that scramble the cube: the axis of each, and which way each layer goes. */
const AXIS = [1, 0, 2] as const;
const WAY = [[1, -1, 1, 0, -1, 1, -1], [-1, 1, 1, -1, 0, 1, -1], [1, -1, 0, 1, 1, -1, 1]] as const;

const BLUE: Inks = { front: [32, 144, 234], top: [124, 188, 255], side: [13, 90, 153], paper: [247, 249, 255], ground: [10, 42, 71] };
const RED: Inks = { front: [217, 82, 77], top: [250, 138, 133], side: [135, 31, 33], paper: [255, 241, 240], ground: [61, 13, 14] };
const GREY: Inks = { front: [74, 86, 101], top: [109, 122, 138], side: [47, 56, 66], paper: [174, 184, 196], ground: [25, 30, 37] };
const LOGO: Rgb = [28, 113, 216];

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const swing = (x: number): number => ((x = clamp(x)) < 0.5 ? 4 * x ** 3 : 1 - 4 * (1 - x) ** 3);
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const css = (c: Rgb): string => `rgb(${c.map(Math.round).join()})`;

const springs = tokenSource.motion.springs.expressive;
const curve = (name: "fast-spatial" | "default-spatial" | "slow-spatial") => (t: number): number => (t <= 0 ? 0 : springState(springs[name], t).x);
export const FAST = curve("fast-spatial");
export const SPRING = curve("default-spatial");
export const SLOW = curve("slow-spatial");

export interface CubePose {
  x: number;
  y: number;
  /** One cell, in CSS px. */
  unit: number;
  /** 0 solved, 3 scrambled. */
  mix: number;
  /** 1: facing us, without depth. */
  flat: number;
  /** 0 the cube, 1 the real logo (only while flat). */
  logo: number;
  red: number;
  dim: number;
  /** Quarter turns of each layer. */
  turns: readonly number[];
}

/** The ink of one part. Blue turns to red by way of grey: never violet. */
export function ink(part: keyof Inks, red: number, dim: number): Rgb {
  const base = red < 0.5 ? mix(BLUE[part], GREY[part], red * 2) : mix(GREY[part], RED[part], red * 2 - 1);
  return mix(base, GREY[part], dim);
}

function spin(v: Vec, axis: number, quarter: number): void {
  const [s, c] = [Math.sin((quarter * Math.PI) / 2), Math.cos((quarter * Math.PI) / 2)];
  const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
  const [x, y] = [v[a] ?? 0, v[b] ?? 0];
  v[a] = x * c - y * s;
  v[b] = x * s + y * c;
}

const CELLS: Vec[] = [];
for (let x = -3; x < 4; x++) for (let y = -3; y < 4; y++) for (let z = -3; z < 4; z++) if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === 3) CELLS.push([x, y, z]);

type Point = readonly [number, number];
const near = (from: Point, to: Point): Point => [lerp(from[0], to[0], 0.2), lerp(from[1], to[1], 0.2)];

/** What the cube needs of a canvas (scripts/gen-cube.ts records it as an SVG). */
export type Pen = Pick<CanvasRenderingContext2D, "fillStyle" | "beginPath" | "moveTo" | "lineTo" | "quadraticCurveTo" | "closePath"> & { fill: () => void };

/** A four-sided cell with rounded corners. */
function rounded(g: Pen, p: readonly Point[]): void {
  g.beginPath();
  p.forEach((corner, i) => {
    const start = near(corner, p[(i + 3) % 4] ?? corner);
    const end = near(corner, p[(i + 1) % 4] ?? corner);
    if (i) g.lineTo(...start);
    else g.moveTo(...start);
    g.quadraticCurveTo(...corner, ...end);
  });
  g.closePath();
  g.fill();
}

export function drawCube(g: Pen, m: CubePose): void {
  const up = 1 - m.flat;
  const [yaw, pitch, roll, far] = [0.45 * up, 0.5 * up, 0.08 * up, lerp(26, 200, m.flat)];
  const unit = m.unit * lerp(1, 0.86, m.flat);
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)];
  const look = (v: Vec): Vec => {
    const [x, y0] = [v[0] * cr - v[1] * sr, v[0] * sr + v[1] * cr];
    const [y, z] = [y0 * cp - v[2] * sp, y0 * sp + v[2] * cp];
    return [x * cy + z * sy, y, z * cy - x * sy];
  };
  const see = (v: Vec): Point => {
    const q = look(v);
    const k = (unit * far) / (far + q[2]);
    return [m.x + q[0] * k, m.y + q[1] * k];
  };
  const [front, top, side, paper, ground] = (["front", "top", "side", "paper", "ground"] as const).map((part) => css(ink(part, m.red, m.dim)));
  const moves = AXIS.map((_, n) => swing(m.mix - n));
  // The inside shows only while a layer is between two quarter turns.
  const open = [...moves, ...m.turns].some((x) => x % 1);
  const cells = CELLS.map((cell) => {
    const centre: Vec = [...cell];
    const axes: [Vec, Vec, Vec] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const turn = (axis: number, quarter: number): void => {
      if (quarter) for (const v of [centre, ...axes]) spin(v, axis, quarter);
    };
    AXIS.forEach((axis, n) => turn(axis, (WAY[n]?.[Math.round(centre[axis]) + 3] ?? 0) * (moves[n] ?? 0)));
    turn(1, m.turns[Math.round(centre[1]) + 3] ?? 0);
    return { cell, centre, axes, depth: look(centre)[2] };
  }).sort((a, b) => b.depth - a.depth);
  for (const { cell, centre, axes } of cells) {
    for (const axis of [0, 1, 2] as const) {
      for (const way of [-1, 1]) {
        const outer = cell[axis] === 3 * way;
        if (!outer && !open) continue;
        const [n, a, b] = [axes[axis], axes[((axis + 1) % 3) as 0 | 1 | 2], axes[((axis + 2) % 3) as 0 | 1 | 2]];
        const at = (i: number, j: number, r: number, o: number, d: 0 | 1 | 2): number => centre[d] + n[d] * way * o + a[d] * i * r + b[d] * j * r;
        const quad = (r: number, o: number): Point[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i = 0, j = 0]) => see([at(i, j, r, o, 0), at(i, j, r, o, 1), at(i, j, r, o, 2)]));
        const [p, q, r, s] = quad(0.505, 0.5);
        if (!p || !q || !r || !s) continue;
        if (((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) * way >= 0) continue;
        g.fillStyle = ground ?? "";
        g.beginPath();
        for (const corner of [p, q, r, s]) g.lineTo(...corner);
        g.fill();
        if (!outer) continue;
        g.fillStyle = (axis === 0 ? side : axis === 1 ? top : way < 0 && isPaper(cell[1] + 3, cell[0] + 3) ? paper : front) ?? "";
        rounded(g, quad(0.45, 0.52));
      }
    }
  }
}

export const isPaper = (row: number, column: number): boolean => BUBBLE[row]?.[column] === "#";

function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.max(0, r));
  g.fill();
}

/** The solved face on its way to the logo: the cells close up, the corners round off, the drawn bubble gives way to the real one. */
export function drawLogo(g: CanvasRenderingContext2D, m: CubePose, logo: CanvasImageSource): void {
  const u = m.unit * 0.86;
  const [size, k] = [7 * u, swing(m.logo)];
  const [x, y] = [m.x - size / 2, m.y - size / 2];
  if (m.logo < 1) {
    g.save();
    g.beginPath();
    g.roundRect(x, y, size, size, lerp(u * 0.16, size / 2, k));
    g.clip();
    const gap = u * 0.05 * (1 - clamp(k * 2)) - (k > 0.5 ? 0.3 : 0);
    for (let j = 0; j < 7; j++) {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = css(isPaper(j, i) ? BLUE.paper : mix(BLUE.front, LOGO, k));
        box(g, x + i * u + gap, y + j * u + gap, u - 2 * gap, u - 2 * gap, gap * 3);
      }
    }
    g.restore();
  }
  g.globalAlpha *= clamp((m.logo - 0.55) / 0.35);
  g.drawImage(logo, x, y, size, size);
}

/** Where a layer lands: the picture and the text of a chat, in CSS px. */
export interface Row {
  x: number;
  y: number;
  size: number;
  width: number;
  color: string;
}

/** The seven rows of the solved face on their way to the first chats; `at` gives how far each one is. A row without a chat fades where it is. */
export function drawRows(g: CanvasRenderingContext2D, m: CubePose, rows: readonly Row[], bar: string, at: (row: number) => number): void {
  const u = m.unit * 0.86;
  const seen = g.globalAlpha;
  for (let j = 0; j < 7; j++) {
    const [x, y] = [m.x - 3.5 * u, m.y + (j - 3.5) * u];
    const row = rows[j];
    const k = clamp(at(j), 0, 1.03);
    const to = row ?? { x, y, size: u * 0.92, width: 7 * u, color: "" };
    const text = to.x + to.size + 14;
    for (let i = 0; i < 7; i++) {
      const cell = lerp(u, (to.width - to.size - 14) / 6, k);
      const [w, h] = i ? [cell - lerp(u * 0.08, -0.5, k), lerp(u * 0.92, to.size * 0.77, k)] : [lerp(u * 0.92, to.size, k), lerp(u * 0.92, to.size, k)];
      const left = !row ? x + i * u : i ? lerp(x + i * u, text + (i - 1) * cell, k) : lerp(x, to.x, k);
      const down = lerp(y, to.y + (i && row ? to.size * 0.115 : 0), k);
      const round = i ? lerp(u * 0.16, 0, clamp(k * 1.5)) : lerp(u * 0.16, to.size / 2, clamp(k));
      // Two colours crossing: the cell gives way to the picture or the text.
      g.globalAlpha = seen * (row ? 1 : 1 - clamp(k));
      g.fillStyle = css(isPaper(j, i) ? BLUE.paper : BLUE.front);
      box(g, left, down, row ? w : u * 0.92, row ? h : u * 0.92, round);
      if (!row) continue;
      g.globalAlpha = seen * clamp(k * 1.1);
      g.fillStyle = i ? bar : to.color;
      box(g, left, down, w, h, round);
    }
  }
  g.globalAlpha = seen;
}
