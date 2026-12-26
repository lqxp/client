/**
 * Turns a picked picture into the avatar the core accepts: a centred
 * square, at most 512 px, encoded as WebP by the browser and small enough
 * for one object. The canvas re-encodes the pixels only, so no metadata of
 * the original (EXIF, GPS, XMP) survives; the core strips again anyway.
 */

/** The core's bounds (`AVATAR_MAX_PX`, one large object segment). */
export const AVATAR_MAX_PX = 512;
export const AVATAR_MAX_BYTES = 59_376;

/** Pictures larger than this are refused before decoding (a camera photo is far below). */
export const AVATAR_SOURCE_MAX_BYTES = 32 * 1024 * 1024;

export class AvatarImageError extends Error {
  constructor(readonly reason: "unreadable" | "unsupported" | "tooLarge") {
    super(reason);
    this.name = "AvatarImageError";
  }
}

export interface SquareCrop {
  sx: number;
  sy: number;
  side: number;
}

/** The largest centred square of a `width` × `height` picture. */
export function squareCrop(width: number, height: number): SquareCrop {
  const side = Math.min(width, height);
  return { sx: Math.floor((width - side) / 2), sy: Math.floor((height - side) / 2), side };
}

/**
 * Encodings to try, best first: full size at falling quality, then smaller
 * sides. Never upscales a small picture.
 */
export function encodingSteps(side: number): { px: number; quality: number }[] {
  const steps: { px: number; quality: number }[] = [];
  for (const px of [AVATAR_MAX_PX, 384, 256, 128]) {
    const scaled = Math.min(px, side);
    if (steps.some((s) => s.px === scaled)) continue;
    for (const quality of [0.86, 0.72, 0.58]) steps.push({ px: scaled, quality });
  }
  return steps;
}

/** RIFF....WEBP: what the browser produced is really WebP (some fall back to PNG silently). */
export function isWebp(bytes: Uint8Array): boolean {
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  return bytes.length >= 12 && tag(0) === "RIFF" && tag(8) === "WEBP";
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
}

/** Crops, scales and encodes `file`; throws `AvatarImageError`. */
export async function encodeAvatar(file: Blob): Promise<Uint8Array> {
  if (file.size > AVATAR_SOURCE_MAX_BYTES) throw new AvatarImageError("tooLarge");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new AvatarImageError("unreadable");
  }
  try {
    const crop = squareCrop(bitmap.width, bitmap.height);
    if (crop.side < 1) throw new AvatarImageError("unreadable");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new AvatarImageError("unsupported");
    for (const step of encodingSteps(crop.side)) {
      canvas.width = step.px;
      canvas.height = step.px;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, crop.sx, crop.sy, crop.side, crop.side, 0, 0, step.px, step.px);
      const blob = await canvasBlob(canvas, step.quality);
      if (!blob) throw new AvatarImageError("unsupported");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (!isWebp(bytes)) throw new AvatarImageError("unsupported");
      if (bytes.length <= AVATAR_MAX_BYTES) return bytes;
    }
    throw new AvatarImageError("tooLarge");
  } finally {
    bitmap.close();
  }
}
