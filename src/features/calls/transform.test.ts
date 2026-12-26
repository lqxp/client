import { describe, expect, test } from "bun:test";
import { frameTransformer, transformOptions, type FrameCipher, type SendMedia } from "./transform";

class Frame {
  constructor(public data: ArrayBuffer) {}
}

/**
 * Reversible stand-in for the core's cipher: a sender byte, xor, with the
 * slot and track recorded; like the core, it refuses a frame whose sender
 * is not the peer it is decrypted for.
 */
function fakeCipher(slots: number[], tracks: number[] = [], sender = 7): FrameCipher {
  return {
    encrypt(payload, slot, track) {
      slots.push(slot);
      tracks.push(track);
      return Uint8Array.from([sender, ...payload.map((b) => b ^ 0x55)]);
    },
    decryptFrom(frame, peer) {
      if (frame[0] !== peer) throw new Error("refused");
      return frame.slice(1).map((b) => b ^ 0x55);
    }
  };
}

/** Runs one frame through a real TransformStream; `null` when nothing came out. */
async function run(transformer: Transformer<Frame, Frame>, data: number[]): Promise<number[] | null> {
  const stream = new TransformStream(transformer);
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const first = reader.read();
  await writer.write(new Frame(Uint8Array.from(data).buffer));
  await writer.close();
  const out = await first;
  return out.done ? null : [...new Uint8Array(out.value.data)];
}

describe("encoded transform", () => {
  test("options are checked", () => {
    expect(transformOptions({ side: "recv", slot: 3 })).toEqual({ side: "recv", slot: 3 });
    expect(transformOptions({ side: "recv" })).toBeNull();
    expect(transformOptions({ side: "recv", slot: 64 })).toBeNull();
    expect(transformOptions({ side: "recv", slot: 1.5 })).toBeNull();
    expect(transformOptions({ side: "send", media: "video" })).toEqual({ side: "send", media: "video" });
    expect(transformOptions({ side: "send", media: "screen" })).toEqual({ side: "send", media: "screen" });
    expect(transformOptions({ side: "send", media: "data" })).toBeNull();
    expect(transformOptions({ side: "both" })).toBeNull();
    expect(transformOptions(null)).toBeNull();
  });

  test("frames go out encrypted with their slot and come back decrypted", async () => {
    const slots: number[] = [];
    const cipher = fakeCipher(slots);
    let dropped = 0;
    const slot = (media: SendMedia) => (media === "audio" ? 128 : 1667);
    const owners = new Map([[0, 7]]);
    const send = frameTransformer<Frame>({ side: "send", media: "video" }, () => cipher, slot, (s) => owners.get(s), () => dropped++);
    const recv = frameTransformer<Frame>({ side: "recv", slot: 0 }, () => cipher, slot, (s) => owners.get(s), () => dropped++);
    const sealed = await run(send, [1, 2, 3]);
    expect(sealed).toEqual([7, 1 ^ 0x55, 2 ^ 0x55, 3 ^ 0x55]);
    expect(slots).toEqual([1667]);
    expect(await run(recv, sealed ?? [])).toEqual([1, 2, 3]);
    // A frame that does not decrypt is not passed on, and counted by the core, not here.
    expect(await run(recv, [1, 2, 3])).toBeNull();
    expect(dropped).toBe(0);
  });

  test("a frame is decrypted for the member whose stream its slot carries, and refused on another's", async () => {
    const tracks: number[] = [];
    const owners = new Map<number, number>([[0, 7], [1, 9]]);
    const owner = (s: number) => owners.get(s);
    let dropped = 0;
    const slot = () => 128;
    const audio = frameTransformer<Frame>({ side: "send", media: "audio" }, () => fakeCipher([], tracks), slot, owner, () => dropped++);
    const ofSeven = (await run(audio, [4, 5])) ?? [];
    expect(tracks).toEqual([0]);
    const onSeven = frameTransformer<Frame>({ side: "recv", slot: 0 }, () => fakeCipher([]), slot, owner, () => dropped++);
    const onNine = frameTransformer<Frame>({ side: "recv", slot: 1 }, () => fakeCipher([]), slot, owner, () => dropped++);
    const unowned = frameTransformer<Frame>({ side: "recv", slot: 2 }, () => fakeCipher([]), slot, owner, () => dropped++);
    expect(await run(onSeven, ofSeven)).toEqual([4, 5]);
    // The relay moved member 7's frame onto member 9's stream: refused by the core.
    expect(await run(onNine, ofSeven)).toBeNull();
    expect(dropped).toBe(0);
    // No stream line names the slot's owner yet: nothing plays, counted here.
    expect(await run(unowned, ofSeven)).toBeNull();
    expect(dropped).toBe(1);
    // The slot now carries member 9: member 7's frames stop playing on it.
    owners.set(0, 9);
    expect(await run(onSeven, ofSeven)).toBeNull();
  });

  test("the microphone, the camera and the screen each have their own statement list", async () => {
    const tracks: number[] = [];
    const slots: number[] = [];
    const slot = (media: "audio" | "video" | "screen") => ({ audio: 128, video: 1667, screen: 4167 })[media];
    for (const media of ["audio", "video", "screen"] as const) {
      await run(frameTransformer<Frame>({ side: "send", media }, () => fakeCipher(slots, tracks), slot, () => undefined, () => undefined), [1]);
    }
    expect(tracks).toEqual([0, 1, 2]);
    expect(slots).toEqual([128, 1667, 4167]);
  });

  test("a frame the encoder left empty during silence is not sent, nor counted as dropped", async () => {
    const slots: number[] = [];
    let dropped = 0;
    const send = frameTransformer<Frame>({ side: "send", media: "audio" }, () => fakeCipher(slots), () => 128, () => undefined, () => dropped++);
    expect(await run(send, [])).toBeNull();
    expect(slots).toEqual([]);
    expect(dropped).toBe(0);
    // The one-byte frame that tells the decoder silence begins still goes out.
    expect(await run(send, [8])).toEqual([7, 8 ^ 0x55]);
  });

  test("without keys nothing passes, in either direction", async () => {
    let dropped = 0;
    const slot = () => 128;
    const send = frameTransformer<Frame>({ side: "send", media: "audio" }, () => null, slot, () => 7, () => dropped++);
    const recv = frameTransformer<Frame>({ side: "recv", slot: 0 }, () => null, slot, () => 7, () => dropped++);
    expect(await run(send, [9, 9])).toBeNull();
    expect(await run(recv, [9, 9])).toBeNull();
    expect(dropped).toBe(2);
  });
});
