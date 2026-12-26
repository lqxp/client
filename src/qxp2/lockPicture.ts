/**
 * The picture behind the lock, chosen by the person: kept on this device,
 * outside the encrypted data (it is drawn before anything opens), never sent.
 * Stored in the vault's IndexedDB, store `meta`: the picture encoded again
 * without its details, and its main colour. What is read back is untrusted:
 * anything unexpected is deleted and the lock takes its plain colour. Every
 * erasure of an account deletes it (`VaultStore.removeAccount`).
 */
import { ref } from "vue";
import { pickColour } from "@/design/chatColour";
import { LOCK_PICTURE_KEY, VAULT_DB } from "./lockPictureKey";

const MAX_BYTES = 1024 * 1024;
const MAX_SOURCE = 32 * 1024 * 1024;
/** Longest side and quality tried in turn until one fits. */
const STEPS = [[2048, 0.85], [2048, 0.7], [2048, 0.55], [1600, 0.85], [1600, 0.7], [1600, 0.55]] as const;

export interface LockPicture {
  v: 1;
  jpeg: Uint8Array;
  tone: string;
}

export class LockPictureError extends Error {
  constructor(readonly reason: "unreadable" | "tooLarge") {
    super(`lock picture: ${reason}`);
  }
}

export function decodeLockPicture(value: unknown): LockPicture | null {
  if (typeof value !== "object" || value === null) return null;
  const { v, jpeg, tone } = value as Record<string, unknown>;
  if (v !== 1 || !(jpeg instanceof Uint8Array) || jpeg.length > MAX_BYTES || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) return null;
  return typeof tone === "string" && /^#[0-9a-f]{6}$/.test(tone) ? { v, jpeg, tone } : null;
}

/** The JPEG without its application segments (Exif, XMP, ICC, IPTC) and comments, whatever the encoder wrote; JFIF stays. */
export function bareJpeg(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xda) {
    const kind = bytes[at + 1] ?? 0;
    const next = at + 2 + (((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0));
    if (!(kind > 0xe0 && kind <= 0xef) && kind !== 0xfe) kept.push(bytes.subarray(at, next));
    at = next;
  }
  if (bytes[at] !== 0xff || bytes[at + 1] !== 0xda) throw new LockPictureError("unreadable");
  kept.push(bytes.subarray(at));
  const out = new Uint8Array(kept.reduce((n, part) => n + part.length, 0));
  let to = 0;
  for (const part of kept) {
    out.set(part, to);
    to += part.length;
  }
  return out;
}

function draw(bitmap: ImageBitmap, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d", { willReadFrequently: width === 32 });
  if (!context) throw new LockPictureError("unreadable");
  // A see-through picture lies on black: JPEG has no transparency.
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function readLockPicture(file: Blob): Promise<LockPicture> {
  if (file.size > MAX_SOURCE) throw new LockPictureError("tooLarge");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new LockPictureError("unreadable");
  }
  try {
    const small = draw(bitmap, 32, 32).getContext("2d")?.getImageData(0, 0, 32, 32).data;
    const tone = (small && pickColour(small)) ?? "#808080";
    for (const [side, quality] of STEPS) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = draw(bitmap, bitmap.width * scale, bitmap.height * scale);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob?.type !== "image/jpeg") throw new LockPictureError("unreadable");
      const jpeg = bareJpeg(new Uint8Array(await blob.arrayBuffer()));
      if (jpeg.length <= MAX_BYTES) return { v: 1, jpeg, tone };
    }
    throw new LockPictureError("tooLarge");
  } finally {
    bitmap.close();
  }
}

/** One look at `meta`; with no store yet, none is made here (the worker makes it) and there is no picture. */
async function meta<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await new Promise<IDBDatabase | null>((resolve, reject) => {
    const open = indexedDB.open(VAULT_DB);
    let fresh = false;
    open.onupgradeneeded = () => {
      fresh = true;
      open.transaction?.abort();
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => (fresh ? resolve(null) : reject(open.error ?? new Error("indexeddb open failed")));
  });
  if (!db) return undefined;
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("meta", mode);
      const asked = act(tx.objectStore("meta"));
      tx.oncomplete = () => resolve(asked.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error("indexeddb transaction failed"));
    });
  } finally {
    db.close();
  }
}

/** What the lock and its settings draw; `null`: the plain colour. The URL is of this page only. */
export const lockPicture = ref<{ url: string; tone: string } | null>(null);

function show(picture: LockPicture | null): void {
  if (lockPicture.value) URL.revokeObjectURL(lockPicture.value.url);
  lockPicture.value = picture && { url: URL.createObjectURL(new Blob([new Uint8Array(picture.jpeg)], { type: "image/jpeg" })), tone: picture.tone };
}

/** Never an error: the lock opens without its picture. */
export async function loadLockPicture(): Promise<void> {
  try {
    const stored: unknown = await meta("readonly", (store) => store.get(LOCK_PICTURE_KEY) as IDBRequest<unknown>);
    const picture = decodeLockPicture(stored);
    show(picture);
    if (stored !== undefined && !picture) await removeLockPicture();
  } catch {
    show(null);
  }
}

export async function saveLockPicture(file: Blob): Promise<void> {
  const picture = await readLockPicture(file);
  await meta("readwrite", (store) => store.put(picture, LOCK_PICTURE_KEY));
  show(picture);
}

export async function removeLockPicture(): Promise<void> {
  await meta("readwrite", (store) => store.delete(LOCK_PICTURE_KEY));
  show(null);
}
