/**
 * Turns a picked picture into the banner the core accepts: a centred crop to
 * the card's shape, at most 1 024 px wide (the core allows 1 024 × 512), encoded as WebP by the browser and small
 * enough for one object. The canvas re-encodes the pixels only, so no
 * metadata of the original survives; the core checks size, type and
 * metadata again and refuses what does not fit (`invalid`, `tooLarge`).
 */
import { AVATAR_MAX_BYTES, AVATAR_SOURCE_MAX_BYTES, AvatarImageError, isWebp } from "./avatarImage";

export const BANNER_MAX_WIDTH_PX = 1_024;
export const BANNER_MAX_HEIGHT_PX = 512;
/** The banner's shape on the profile card: the stored crop and the editor's preview. */
export const BANNER_ASPECT = 1_280 / 451;

export interface BannerCrop {
  sx: number;
  sy: number;
  width: number;
  height: number;
}

/** The largest centred BANNER_ASPECT rectangle of a `width` × `height` picture. */
export function bannerCrop(width: number, height: number): BannerCrop {
  const w = Math.min(width, Math.floor(height * BANNER_ASPECT));
  const h = Math.round(w / BANNER_ASPECT);
  return { sx: Math.floor((width - w) / 2), sy: Math.floor((height - h) / 2), width: w, height: h };
}

/** Widths to try, best first: full size at falling quality, then smaller. Never upscales. */
export function bannerSteps(width: number): { w: number; quality: number }[] {
  const steps: { w: number; quality: number }[] = [];
  for (const px of [BANNER_MAX_WIDTH_PX, 768, 512, 256]) {
    const w = Math.min(px, width);
    if (steps.some((s) => s.w === w)) continue;
    for (const quality of [0.8, 0.65, 0.5]) steps.push({ w, quality });
  }
  return steps;
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
}

/** Crops, scales and encodes `file`; throws `AvatarImageError`. */
export async function encodeBanner(file: Blob): Promise<Uint8Array> {
  if (file.size > AVATAR_SOURCE_MAX_BYTES) throw new AvatarImageError("tooLarge");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new AvatarImageError("unreadable");
  }
  try {
    const crop = bannerCrop(bitmap.width, bitmap.height);
    if (crop.width < 2 || crop.height < 1) throw new AvatarImageError("unreadable");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new AvatarImageError("unsupported");
    for (const step of bannerSteps(crop.width)) {
      canvas.width = step.w;
      canvas.height = Math.max(1, Math.round(step.w / BANNER_ASPECT));
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, crop.sx, crop.sy, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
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
