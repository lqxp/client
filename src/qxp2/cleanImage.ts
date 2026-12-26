/**
 * Images leave without hidden details: decoded by the browser (which
 * applies the EXIF orientation), drawn on a canvas and encoded again, so
 * location, camera and editing data are not carried over; the core's
 * `stripMetadata` then removes whatever an encoder might still write, and
 * the core refuses to send an image that is not exactly that output.
 * Worker only (OffscreenCanvas).
 */

import { MAX_THUMBNAIL_BYTES } from "./protocol";

/** Longest side of the image sent; a 12 MP photo keeps its size. */
const MAX_SIDE = 4096;
const QUALITY = 0.85;
/** Preview sizes and qualities tried in turn until one fits `MAX_THUMBNAIL_BYTES`. */
const PREVIEW_STEPS: readonly (readonly [side: number, quality: number])[] = [
  [320, 0.7],
  [320, 0.5],
  [240, 0.5],
  [160, 0.4]
];

export const IMAGE_MIME = "image/webp";

/** The browser could not decode the file as an image. */
export class NotAnImage extends Error {}

export interface CleanImage {
  bytes: Uint8Array;
  preview: Uint8Array;
}

async function encode(bitmap: ImageBitmap, side: number, quality: number): Promise<Uint8Array> {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new NotAnImage();
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await canvas.convertToBlob({ type: IMAGE_MIME, quality });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * The image re-encoded as WebP with its 320 px preview, both passed through
 * `strip` (the core's `stripMetadata`). An animated GIF keeps its first
 * frame.
 */
export async function cleanImage(source: Uint8Array, strip: (bytes: Uint8Array) => Uint8Array): Promise<CleanImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([new Uint8Array(source)]), { imageOrientation: "from-image" });
  } catch {
    throw new NotAnImage();
  }
  try {
    const bytes = strip(await encode(bitmap, MAX_SIDE, QUALITY));
    for (const [side, quality] of PREVIEW_STEPS) {
      const preview = strip(await encode(bitmap, side, quality));
      if (preview.length <= MAX_THUMBNAIL_BYTES) return { bytes, preview };
    }
    throw new NotAnImage();
  } finally {
    bitmap.close();
  }
}
