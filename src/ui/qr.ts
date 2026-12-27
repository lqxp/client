/**
 * QR codes: encoding (qrcode-generator) to a module matrix rendered as SVG
 * by `QrCode.vue`, and decoding (jsQR) from camera frames or pictures.
 * Pure functions on pixels: no HTML strings, nothing for Trusted Types.
 */
import qrcode from "qrcode-generator";
import jsQR from "jsqr";

/** Square matrix, `true` = dark module. */
export type QrMatrix = readonly (readonly boolean[])[];

export function qrMatrix(text: string): QrMatrix {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => qr.isDark(row, col)));
}

const ROUND = 0.5;
/** The disc of our two bubbles: its radius is this part of the number of modules. */
const DISC = 0.119;
/** Our two bubbles, in a box whose disc is centred on 8, 8 with radius 11.68. */
export const BUBBLES = [
  "M5.939 0C2.666 0 0.009 1.987 0.009 4.438c0 2.236 2.215 4.082 5.092 4.387L3.88 11.26l4.249-2.7C10.318 7.906 12 6.309 12 4.438 12 1.988 9.213 0 5.939 0Z",
  "M15.947 8.89c0-1.124-1.062-2.288-2.289-2.868-.344 1.95-1.924 3.745-4.417 4.447l-1.187.642c.454.34 1.01.611 1.634.788l3.638 1.971-1.303-1.776c2.217-.225 3.924-1.571 3.924-3.204Z",
] as const;

export interface QrDrawing {
  /** Side of the view box: the modules and the quiet zone around them. */
  size: number;
  /** The quiet zone, in modules: at least 4. */
  margin: number;
  /** The joined data modules, one path. */
  d: string;
  /** Top left corners of the three 7 x 7 finders. */
  eyes: readonly (readonly [number, number])[];
  /** Centre of the view box and radius of the disc. */
  disc: { c: number; r: number };
}

/** The one drawing of a code: joined modules, round finders, a disc in the middle. */
export function qrDraw(matrix: QrMatrix): QrDrawing {
  const n = matrix.length;
  const margin = Math.max(4, +(n * 0.11).toFixed(3));
  const radius = DISC * n;
  const eye = (x: number, y: number): boolean => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const hole = (x: number, y: number): boolean => Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < radius + 0.75;
  const free = (x: number, y: number): boolean => !eye(x, y) && !hole(x, y);
  const on = (x: number, y: number): boolean => Boolean(matrix[y]?.[x]) && free(x, y);
  const f = (v: number): number => +v.toFixed(3);
  let d = "";
  /** A round corner ending at (x, y), in modules. */
  const arc = (x: number, y: number, sweep = 1): string => `A${ROUND} ${ROUND} 0 0 ${sweep} ${f(x + margin)} ${f(y + margin)}`;
  const at = (x: number, y: number): string => `${f(x + margin)} ${f(y + margin)}`;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const [north, south, west, east] = [on(x, y - 1), on(x, y + 1), on(x - 1, y), on(x + 1, y)];
      if (on(x, y)) {
        // A corner with no neighbour on its two sides is round.
        const [nw, ne, se, sw] = [!north && !west, !north && !east, !south && !east, !south && !west].map((round) => (round ? ROUND : 0)) as [number, number, number, number];
        d += `M${at(x + nw, y)}L${at(x + 1 - ne, y)}${ne ? arc(x + 1, y + ne) : ""}L${at(x + 1, y + 1 - se)}${se ? arc(x + 1 - se, y + 1) : ""}`;
        d += `L${at(x + sw, y + 1)}${sw ? arc(x, y + 1 - sw) : ""}L${at(x, y + nw)}${nw ? arc(x + nw, y) : ""}Z`;
      } else if (free(x, y)) {
        // An empty module between two dark sides and their diagonal: the inner corner is filled, hollow.
        const fill = (cx: number, cy: number, dx: number, dy: number, sweep: number): void => {
          d += `M${at(cx, cy)}L${at(cx, cy + dy * ROUND)}${arc(cx + dx * ROUND, cy, sweep)}Z`;
        };
        if (north && west && on(x - 1, y - 1)) fill(x, y, 1, 1, 1);
        if (north && east && on(x + 1, y - 1)) fill(x + 1, y, -1, 1, 0);
        if (south && west && on(x - 1, y + 1)) fill(x, y + 1, 1, -1, 0);
        if (south && east && on(x + 1, y + 1)) fill(x + 1, y + 1, -1, -1, 1);
      }
    }
  }
  const far = f(margin + n - 7);
  return { size: f(n + 2 * margin), margin, d, eyes: [[margin, margin], [far, margin], [margin, far]], disc: { c: f(margin + n / 2), r: f(radius) } };
}

/** RGBA pixels of a matrix (tests, and pictures built in the page). */
export function qrPixels(matrix: QrMatrix, scale = 4, margin = 4): { data: Uint8ClampedArray; width: number; height: number } {
  const size = (matrix.length + 2 * margin) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const offset = (((y + margin) * scale + dy) * size + (x + margin) * scale + dx) * 4;
          data[offset] = 0;
          data[offset + 1] = 0;
          data[offset + 2] = 0;
        }
      }
    })
  );
  return { data, width: size, height: size };
}

/** The text of the first QR code found in RGBA pixels, or `null`. */
export function decodeQr(data: Uint8ClampedArray, width: number, height: number): string | null {
  const found = jsQR(data, width, height, { inversionAttempts: "attemptBoth" });
  return found ? found.data : null;
}

/**
 * Whether this device reads words 1 to 4 aloud: of the two keys in the code of the comparison (the core's hashes of
 * the keys the words are of, ours first), ours is the smaller, byte by byte. Both devices find it without a message.
 * `null` for a code that is not one: nothing is split then. The app has the same rule and test values.
 */
export function readsFirstHalf(code: string): boolean | null {
  const body = /^QXSN:([A-Za-z0-9_-]{87})$/.exec(code)?.[1];
  if (!body) return null;
  const bytes = Uint8Array.from(atob(body.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  if (bytes[0] !== 1) return null;
  for (let i = 1; i <= 32; i++) {
    const d = bytes[i]! - bytes[i + 32]!;
    if (d !== 0) return d < 0;
  }
  return null;
}

/** Groups of five digits, as both people read them aloud. */
export function safetyGroups(digits: string): string[] {
  return digits.match(/.{1,5}/g) ?? [];
}
