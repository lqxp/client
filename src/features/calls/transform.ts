/**
 * The encoded-transform side of a call (WebRTC Encoded Transform,
 * `RTCRtpScriptTransform`), run in the qxp.2 worker next to the call's
 * keys: every frame the browser encodes is padded and SFrame-encrypted
 * before it is packetised, and every received frame is decrypted before
 * the decoder sees it. Without keys a frame is dropped: nothing leaves or
 * plays in clear.
 */

/**
 * What the page passes to `new RTCRtpScriptTransform(worker, options)`. A
 * receive slot is named by its index in the offer: the relay's stream
 * lines say whose stream it carries.
 */
export type TransformOptions = { side: "send"; media: SendMedia } | { side: "recv"; slot: number };

/** What one of our sending lines carries. Each has its own statement list: the microphone 0, the camera 1, the shared screen 2. */
export type SendMedia = "audio" | "video" | "screen";
const TRACKS: Readonly<Record<SendMedia, number>> = { audio: 0, video: 1, screen: 2 };

/** Receive slots of one offer (the relay's limit on m-lines). */
export const MAX_SLOTS = 64;

/** The core's `CallFrames`, as the transform uses it. */
export interface FrameCipher {
  encrypt(payload: Uint8Array, slot: number, track: number): Uint8Array;
  decryptFrom(frame: Uint8Array, peer: number): Uint8Array;
}

export function transformOptions(value: unknown): TransformOptions | null {
  if (value === null || typeof value !== "object") return null;
  const side: unknown = Reflect.get(value, "side");
  if (side === "recv") {
    const slot: unknown = Reflect.get(value, "slot");
    return typeof slot === "number" && Number.isInteger(slot) && slot >= 0 && slot < MAX_SLOTS ? { side, slot } : null;
  }
  const media: unknown = Reflect.get(value, "media");
  if (side !== "send" || (media !== "audio" && media !== "video" && media !== "screen")) return null;
  return { side, media };
}

type EncodedFrame = RTCEncodedAudioFrame | RTCEncodedVideoFrame;

/** The streams of an `RTCRtpScriptTransformer`, typed. */
export interface FramePipe {
  readonly readable: ReadableStream<EncodedFrame>;
  readonly writable: WritableStream<EncodedFrame>;
}

/** Runs the frames of `pipe` through `transformer` until the sender or receiver stops. */
export function pipeFrames(pipe: FramePipe, transformer: Transformer<EncodedFrame, EncodedFrame>): void {
  pipe.readable
    .pipeThrough(new TransformStream(transformer))
    .pipeTo(pipe.writable)
    // The pipe ends when the page stops the sender or receiver (call over).
    .catch(() => undefined);
}

/**
 * The transformer of one sender or receiver. `cipher()` is read per frame
 * (the keys change when the call ends or another one starts), and so are
 * `slot()` for our video (the tier follows the bandwidth estimate; the
 * screen's follows the quality the user chose) and
 * `owner()`, the member whose stream a receive slot carries now: a frame
 * of anyone else is refused by the core, and a slot without an owner
 * plays nothing. `dropped` is told about frames dropped here; refused
 * incoming frames are counted by the core.
 */
export function frameTransformer<F extends { data: ArrayBuffer }>(
  options: TransformOptions,
  cipher: () => FrameCipher | null,
  slot: (media: SendMedia) => number,
  owner: (slot: number) => number | undefined,
  dropped: () => void
): Transformer<F, F> {
  const run = (keys: FrameCipher, data: Uint8Array): Uint8Array | null => {
    if (options.side === "send") return keys.encrypt(data, slot(options.media), TRACKS[options.media]);
    const peer = owner(options.slot);
    return peer === undefined ? null : keys.decryptFrom(data, peer);
  };
  return {
    transform(frame, controller) {
      // During silence the Opus encoder hands over empty frames, which the browser
      // never sends. Encrypted, they would leave as packets of the usual size.
      if (options.side === "send" && frame.data.byteLength === 0) return;
      const keys = cipher();
      if (!keys) {
        dropped();
        return;
      }
      let out: Uint8Array | null;
      try {
        out = run(keys, new Uint8Array(frame.data));
      } catch {
        // Send: the core refused (counter exhausted, keys gone). Receive:
        // a frame that did not verify, already counted by the core.
        if (options.side === "send") dropped();
        return;
      }
      if (!out) {
        dropped();
        return;
      }
      frame.data = new Uint8Array(out).buffer;
      controller.enqueue(frame);
    }
  };
}
