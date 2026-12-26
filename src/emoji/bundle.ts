/** The animation bundle written by scripts/gen-emoji.ts (layout described there). */

export interface BundleHeader {
  /** Family index of each animated emoji. */
  readonly emoji: Readonly<Record<string, number>>;
  /** [offset, length] of each family's deflate stream in the body. */
  readonly families: readonly (readonly [number, number])[];
}

export function readBundle(bytes: Uint8Array): { header: BundleHeader; body: Uint8Array } {
  if (bytes.length < 8 || new TextDecoder().decode(bytes.subarray(0, 4)) !== "QXE1") throw new Error("not an emoji bundle");
  const length = new DataView(bytes.buffer, bytes.byteOffset, 8).getUint32(4, true);
  if (8 + length > bytes.length) throw new Error("emoji bundle header is truncated");
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + length)));
  if (parsed === null || typeof parsed !== "object") throw new Error("emoji bundle header is not an object");
  const emoji: unknown = Reflect.get(parsed, "emoji");
  const families: unknown = Reflect.get(parsed, "families");
  if (emoji === null || typeof emoji !== "object" || !Array.isArray(families)) throw new Error("emoji bundle header is malformed");
  const body = bytes.subarray(8 + length);
  const ranges = families.map((range: unknown): [number, number] => {
    if (!Array.isArray(range) || range.length !== 2) throw new Error("emoji bundle range is malformed");
    const offset: unknown = Reflect.get(range, 0);
    const size: unknown = Reflect.get(range, 1);
    if (typeof offset !== "number" || typeof size !== "number" || offset < 0 || size <= 0 || offset + size > body.length) throw new Error("emoji bundle range is out of bounds");
    return [offset, size];
  });
  const index: Record<string, number> = {};
  for (const [key, family] of Object.entries(emoji)) {
    if (typeof family !== "number" || !Number.isInteger(family) || family < 0 || family >= ranges.length) throw new Error("emoji bundle index is malformed");
    index[key] = family;
  }
  return { header: { emoji: index, families: ranges }, body };
}
