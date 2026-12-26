/** Up to 5 distinct colours of our own pictures, most present first. Read from pixels on this device. */
import { noViolet } from "@/design/chatColour";

export async function pictureColours(urls: readonly string[]): Promise<string[]> {
  const bins = emptyBins();
  for (const url of urls) {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      continue;
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    context.drawImage(image, 0, 0, 48, 48);
    addPixels(bins, context.getImageData(0, 0, 48, 48).data);
  }
  return topColours(bins);
}

export interface HueBin { weight: number; r: number; g: number; b: number }

/** One bin per 20 degrees of hue. */
export const emptyBins = (): HueBin[] => Array.from({ length: 18 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));

/** Greys, near-blacks and near-whites carry no hue: they are left out. */
export function addPixels(bins: HueBin[], data: ArrayLike<number>): void {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0, g = data[i + 1] ?? 0, b = data[i + 2] ?? 0;
    const max = Math.max(r, g, b), spread = max - Math.min(r, g, b);
    if (max < 70 || spread < 50 || (data[i + 3] ?? 0) < 200) continue;
    const hue = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
    const bin = bins[Math.floor(hue * 3) % 18] as HueBin;
    const weight = spread / 255;
    bin.weight += weight;
    bin.r += r * weight;
    bin.g += g * weight;
    bin.b += b * weight;
  }
}

export function topColours(bins: readonly HueBin[]): string[] {
  return bins
    .filter((bin) => bin.weight > 4)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5)
    .map(({ weight, r, g, b }) => noViolet(`#${[r, g, b].map((v) => Math.round(v / weight).toString(16).padStart(2, "0")).join("")}`));
}

/** A colour in OKLab, where equal distances look equally different. */
function oklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}

/** Without those a person cannot tell from an earlier one of the list. */
export function distinctColours(colours: readonly string[]): string[] {
  const kept: { hex: string; at: [number, number, number] }[] = [];
  for (const hex of colours) {
    const at = oklab(hex);
    if (kept.every((other) => Math.hypot(at[0] - other.at[0], at[1] - other.at[1], at[2] - other.at[2]) >= 0.09)) kept.push({ hex, at });
  }
  return kept.map((colour) => colour.hex);
}
