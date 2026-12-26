import { afterAll, beforeAll, expect, test } from "bun:test";
import { chromium, firefox, type Browser } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";
import type { startRecorder, decodeNote } from "./recorder";
import type { decodeRequest } from "@/qxp2/decode";
import type initWasm from "@/qxp2/wasm/qxp_core_wasm";
import type { packVoice } from "@/qxp2/wasm/qxp_core_wasm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let origin = "";

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  origin = new URL(server.resolvedUrls?.local[0] ?? "").origin;
  browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

test("the encoded microphone draft crosses the worker boundary", async () => {
  if (!browser) throw new Error("no browser");
  const context = await browser.newContext();
  await context.grantPermissions(["microphone"], { origin });
  const page = await context.newPage();
  await page.goto(`${origin}/#/`);
  const recorded = await page.evaluate(async () => {
    const recorderPath = "/src/features/voice/recorder.ts";
    const decodePath = "/src/qxp2/decode.ts";
    const wasmPath = "/src/qxp2/wasm/qxp_core_wasm.js";
    const recorderModule = (await import(/* @vite-ignore */ recorderPath)) as object;
    const decodeModule = (await import(/* @vite-ignore */ decodePath)) as object;
    const wasmModule = (await import(/* @vite-ignore */ wasmPath)) as object;
    const start = Reflect.get(recorderModule, "startRecorder") as typeof startRecorder;
    const decodeAudio = Reflect.get(recorderModule, "decodeNote") as typeof decodeNote;
    const decode = Reflect.get(decodeModule, "decodeRequest") as typeof decodeRequest;
    const init = Reflect.get(wasmModule, "default") as typeof initWasm;
    const pack = Reflect.get(wasmModule, "packVoice") as typeof packVoice;
    await init();
    const recorder = await start("kbps16", () => undefined);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const recording = await recorder.stop();
    const draft = { kind: "voice" as const, bitrate: "kbps16" as const, frames: recording.frames, lengths: recording.lengths, waveform: recording.waveform };
    const request = decode({ id: 1, op: "attachments.send", account: null, onScreen: null, contact: "c1", draft });
    let packed = 0;
    let packError = "";
    try {
      packed = pack(draft.bitrate, draft.frames, draft.lengths).length;
    } catch (error) {
      packError = error instanceof Error ? error.message : String(error);
    }
    const decoded = await decodeAudio({ bitrate: draft.bitrate, frames: draft.frames, lengths: draft.lengths, sampleRate: 48_000, frameUs: 20_000, durationMs: recording.durationMs });
    return { accepted: request !== null, lengths: [...recording.lengths], frames: recording.frames.length, durationMs: recording.durationMs, waveform: recording.waveform, packed, packError, samples: decoded.samples.length, rate: decoded.rate };
  });
  await context.close();
  expect(recorded.accepted).toBe(true);
  expect(recorded.packError).toBe("");
  expect(recorded.packed).toBeGreaterThan(0);
  expect(recorded.samples).toBeGreaterThan(0);
  expect(recorded.rate).toBe(48_000);
  expect(recorded.durationMs).toBeGreaterThanOrEqual(600);
  expect(recorded.frames).toBeGreaterThan(0);
  expect(recorded.waveform.length).toBeGreaterThan(0);
}, 120_000);

test("a received Opus frame decodes in Chromium and Firefox", async () => {
  for (const browserType of [chromium, firefox]) {
    const engine = await browserType.launch(process.env.CHROMIUM && browserType === chromium ? { executablePath: process.env.CHROMIUM } : {});
    try {
      const page = await engine.newPage();
      await page.goto(`${origin}/#/`);
      const decoded = await page.evaluate(async () => {
        const recorderPath = "/src/features/voice/recorder.ts";
        const recorderModule = (await import(/* @vite-ignore */ recorderPath)) as object;
        const decodeAudio = Reflect.get(recorderModule, "decodeNote") as typeof decodeNote;
        const frames = new Uint8Array([0xf8, 0xff, 0xfe]);
        const note = { bitrate: "kbps16" as const, frames, lengths: new Uint8Array([3]), sampleRate: 48_000, frameUs: 20_000, durationMs: 20 };
        const pcm = await decodeAudio(note);
        return { samples: pcm.samples.length, rate: pcm.rate };
      });
      expect(decoded).toEqual({ samples: 960, rate: 48_000 });
    } finally {
      await engine.close();
    }
  }
}, 120_000);
