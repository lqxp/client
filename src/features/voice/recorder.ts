/**
 * Microphone to Opus frames with WebCodecs, and Opus frames back to PCM.
 * The core only packs and checks the frames; it never sees raw audio.
 */
import type { VoiceBitrate, VoiceFrames } from "@/qxp2/protocol";
import { FRAME_MS, MAX_FRAMES, MicError, rms, waveformOf } from "./voice";

export interface Recording {
  frames: Uint8Array;
  lengths: Uint8Array;
  waveform: number[];
  durationMs: number;
}

export interface ActiveRecorder {
  stop(): Promise<Recording>;
  cancel(): void;
}

const RATE = 48_000;
const BITS: Readonly<Record<VoiceBitrate, number>> = { kbps16: 16_000, kbps24: 24_000 };

function encoderConfig(bitrate: VoiceBitrate): AudioEncoderConfig {
  return { codec: "opus", sampleRate: RATE, numberOfChannels: 1, bitrate: BITS[bitrate], bitrateMode: "constant", opus: { frameDuration: FRAME_MS * 1000, usedtx: false } };
}

/**
 * Linear resampling of a stream cut in chunks, keeping the phase across
 * chunks (Firefox will not open a 48 kHz context on a 44.1 kHz microphone).
 */
export function resampler(from: number, to = RATE): (chunk: Float32Array) => Float32Array<ArrayBuffer> {
  const step = from / to;
  let pos = 0;
  let last = 0;
  return (chunk) => {
    const out: number[] = [];
    // `pos` runs from -1 (the previous chunk's last sample) to chunk.length - 1.
    for (; pos <= chunk.length - 1; pos += step) {
      const i = Math.floor(pos);
      const a = i < 0 ? last : (chunk[i] ?? 0);
      const b = chunk[i + 1] ?? a;
      out.push(a + (b - a) * (pos - i));
    }
    pos -= chunk.length;
    last = chunk[chunk.length - 1] ?? last;
    return Float32Array.from(out);
  };
}

/** Whether this browser can record a note at all. */
export async function canRecord(bitrate: VoiceBitrate): Promise<boolean> {
  if (typeof AudioEncoder === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
  return (await AudioEncoder.isConfigSupported(encoderConfig(bitrate))).supported === true;
}

/**
 * Starts recording; `tick` gets the loudness (0-1) and the length so far.
 * Stops by itself at the 15-minute limit, keeping what it has.
 */
export async function startRecorder(bitrate: VoiceBitrate, tick: (level: number, ms: number) => void): Promise<ActiveRecorder> {
  if (!(await canRecord(bitrate))) throw new MicError("unsupported");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch (error) {
    throw new MicError(error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError") ? "denied" : "busy");
  }
  const chunks: Uint8Array[] = [];
  const failed: { error: DOMException | null } = { error: null };
  const encoder = new AudioEncoder({
    output: (chunk) => {
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      if (chunks.length < MAX_FRAMES) chunks.push(bytes);
    },
    error: (error) => (failed.error = error)
  });
  encoder.configure(encoderConfig(bitrate));
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  // ScriptProcessorNode is deprecated but runs in every engine without a worklet module; move to AudioWorklet if it is ever removed.
  const node = context.createScriptProcessor(4096, 1, 1);
  const resample = resampler(context.sampleRate);
  const levels: number[] = [];
  let samples = 0;
  let open = true;
  node.onaudioprocess = (event) => {
    if (!open) return;
    const input = resample(event.inputBuffer.getChannelData(0));
    if (input.length === 0) return;
    const room = MAX_FRAMES * (RATE / 1000) * FRAME_MS - samples;
    const take = input.length > room ? input.slice(0, room) : input;
    encoder.encode(new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: take.length, numberOfChannels: 1, timestamp: Math.round((samples / RATE) * 1e6), data: take }));
    samples += take.length;
    const level = Math.min(1, rms(take) * 4);
    levels.push(level);
    tick(level, Math.round((samples / RATE) * 1000));
    if (take.length < input.length) release();
  };
  source.connect(node);
  node.connect(context.destination);

  function release(): void {
    if (!open) return;
    open = false;
    node.onaudioprocess = null;
    source.disconnect();
    node.disconnect();
    for (const track of stream.getTracks()) track.stop();
    void context.close();
  }

  return {
    async stop() {
      release();
      if (encoder.state === "configured") await encoder.flush();
      encoder.close();
      if (failed.error) throw failed.error;
      const lengths = Uint8Array.from(chunks, (c) => c.length);
      const frames = new Uint8Array(lengths.reduce((a, b) => a + b, 0));
      let at = 0;
      for (const c of chunks) {
        frames.set(c, at);
        at += c.length;
      }
      return { frames, lengths, waveform: waveformOf(levels).slice(0, Math.max(1, chunks.length)), durationMs: chunks.length * FRAME_MS };
    },
    cancel() {
      release();
      if (encoder.state !== "closed") encoder.close();
    }
  };
}

/** A received note's frames decoded to mono PCM, with its rate. */
export async function decodeNote(note: VoiceFrames): Promise<{ samples: Float32Array; rate: number }> {
  const pieces: Float32Array[] = [];
  let rate = note.sampleRate;
  const failed: { error: DOMException | null } = { error: null };
  const decoder = new AudioDecoder({
    output: (data) => {
      const plane = new Float32Array(data.numberOfFrames);
      data.copyTo(plane, { planeIndex: 0, format: "f32-planar" });
      rate = data.sampleRate;
      pieces.push(plane);
      data.close();
    },
    error: (error) => (failed.error = error)
  });
  decoder.configure({ codec: "opus", sampleRate: note.sampleRate, numberOfChannels: 1 });
  let at = 0;
  note.lengths.forEach((n, i) => {
    decoder.decode(new EncodedAudioChunk({ type: "key", timestamp: i * note.frameUs, data: note.frames.subarray(at, at + n) }));
    at += n;
  });
  await decoder.flush();
  decoder.close();
  if (failed.error) throw failed.error;
  const samples = new Float32Array(pieces.reduce((a, p) => a + p.length, 0));
  let to = 0;
  for (const p of pieces) {
    samples.set(p, to);
    to += p.length;
  }
  return { samples, rate };
}
