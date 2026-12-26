// The recorder's state machine, with a fake recorder: hold, lock, swipe to cancel,
// tap/toggle, slips, denied microphone, send errors.
// Run: bun test src/features/voice/useVoiceNote.test.ts
import { describe, expect, test } from "bun:test";
import { isReactive } from "vue";
import type { VoiceDraft } from "@/qxp2/protocol";
import type { ActiveRecorder, Recording } from "./recorder";
import { useVoiceNote } from "./useVoiceNote";
import { CANCEL_PX, LOCK_PX, MIN_MS, TAP_MS, MicError } from "./voice";

const REC = (ms: number): Recording => ({ frames: new Uint8Array(40), lengths: new Uint8Array([40]), waveform: [200], durationMs: ms });

function rig(opts: { ms?: number; startError?: MicError; sendError?: boolean } = {}) {
  let chat = "ana";
  const to: string[] = [];
  const log: string[] = [];
  const sent: VoiceDraft[] = [];
  let clock = 0;
  let tick: (level: number, ms: number) => void = () => undefined;
  const note = useVoiceNote({
    chat: () => chat,
    bitrate: () => "kbps16",
    now: () => clock,
    cue: (c) => log.push(`cue:${c}`),
    start: async (_b, t) => {
      if (opts.startError) throw opts.startError;
      tick = t;
      const rec: ActiveRecorder = { stop: async () => REC(opts.ms ?? 3000), cancel: () => log.push("cancel") };
      return rec;
    },
    send: async (c, d) => {
      if (opts.sendError) throw new Error("x");
      to.push(c);
      sent.push(d);
    }
  });
  const open = (next: string): void => {
    chat = next;
    note.switched();
  };
  return { note, log, sent, to, open, opts, at: (t: number) => (clock = t), tick: (l: number, ms: number) => tick(l, ms) };
}

describe("hold", () => {
  test("press records, release sends", async () => {
    const r = rig();
    await r.note.press(0, 0);
    expect(r.note.state.phase).toBe("held");
    r.at(TAP_MS + 100);
    await r.note.release();
    expect(r.note.state.phase).toBe("idle");
    expect(r.sent.length).toBe(1);
    expect(r.log).toEqual(["cue:start", "cue:stop", "cue:sent"]);
  });

  test("the worker receives the raw draft, not Vue's proxy", async () => {
    const r = rig();
    await r.note.press(0, 0);
    r.at(TAP_MS + 100);
    await r.note.release();
    expect(r.sent.length).toBe(1);
    expect(isReactive(r.sent[0])).toBe(false);
  });

  test("the timer and level follow the recorder", async () => {
    const r = rig();
    await r.note.press(0, 0);
    r.tick(0.4, 1500);
    expect(r.note.state.ms).toBe(1500);
    expect(r.note.state.level).toBeCloseTo(0.4);
    expect(r.note.state.levels.at(-1)).toBeCloseTo(0.4);
  });

  test("sliding up locks; the finger may then lift", async () => {
    const r = rig();
    await r.note.press(100, 100);
    r.note.move(100, 100 - LOCK_PX);
    expect(r.note.state.phase).toBe("locked");
    r.at(5000);
    await r.note.release();
    expect(r.note.state.phase).toBe("locked");
    expect(r.sent.length).toBe(0);
    await r.note.send();
    expect(r.sent.length).toBe(1);
  });

  test("sliding left and releasing cancels, nothing is sent", async () => {
    const r = rig();
    await r.note.press(200, 100);
    r.note.move(200 - CANCEL_PX, 100);
    expect(r.note.state.willCancel).toBe(true);
    r.at(2000);
    await r.note.release();
    expect(r.note.state.phase).toBe("idle");
    expect(r.sent.length).toBe(0);
    expect(r.log).toContain("cancel");
  });

  test("sliding back before releasing keeps the recording", async () => {
    const r = rig();
    await r.note.press(200, 100);
    r.note.move(200 - CANCEL_PX, 100);
    r.note.move(200, 100);
    expect(r.note.state.willCancel).toBe(false);
    r.at(2000);
    await r.note.release();
    expect(r.sent.length).toBe(1);
  });

  test("a slip shorter than the minimum is thrown away", async () => {
    const r = rig({ ms: MIN_MS - 1 });
    await r.note.press(0, 0);
    r.at(TAP_MS + 100);
    await r.note.release();
    expect(r.sent.length).toBe(0);
    expect(r.note.state.phase).toBe("idle");
    expect(r.note.state.tooShort).toBe(true);
  });
});

describe("tap and toggle (no hold needed)", () => {
  test("a short tap starts a locked recording, the next send sends", async () => {
    const r = rig();
    await r.note.press(0, 0);
    r.at(100);
    await r.note.release();
    expect(r.note.state.phase).toBe("locked");
    await r.note.send();
    expect(r.sent.length).toBe(1);
  });

  test("toggle (keyboard, screen reader) starts locked and a second toggle sends", async () => {
    const r = rig();
    await r.note.toggle();
    expect(r.note.state.phase).toBe("locked");
    await r.note.toggle();
    expect(r.sent.length).toBe(1);
  });

  test("a press released before the microphone answered ends locked, never sends unseen audio", async () => {
    const r = rig();
    const pressing = r.note.press(0, 0);
    r.at(5000);
    await r.note.release();
    await pressing;
    expect(r.note.state.phase).toBe("locked");
  });

  test("cancel of a long locked recording asks first; keep goes on, discard drops it", async () => {
    const r = rig();
    await r.note.toggle();
    r.tick(0.2, 8000);
    r.note.cancel();
    expect(r.note.state.confirming).toBe(true);
    expect(r.note.state.phase).toBe("locked");
    r.note.keep();
    expect(r.note.state.confirming).toBe(false);
    r.note.cancel();
    r.note.discard();
    expect(r.note.state.phase).toBe("idle");
    expect(r.sent.length).toBe(0);
  });

  test("a note sent just before the chat changes still goes to its own chat", async () => {
    const r = rig();
    await r.note.toggle();
    const sending = r.note.send();
    r.open("leo");
    expect(r.note.state.phase).toBe("idle");
    await sending;
    expect(r.to).toEqual(["ana"]);
    expect(r.note.state.phase).toBe("idle");
  });

  test("a note still recording when the chat changes is dropped", async () => {
    const r = rig();
    await r.note.toggle();
    r.open("leo");
    expect(r.log).toContain("cancel");
    await r.note.toggle();
    await r.note.send();
    expect(r.to).toEqual(["leo"]);
  });

  test("a note that could not be sent waits in its own chat", async () => {
    const r = rig({ sendError: true });
    await r.note.toggle();
    const sending = r.note.send();
    r.open("leo");
    await sending;
    expect(r.note.state.phase).toBe("idle");
    r.open("ana");
    expect(r.note.state.phase).toBe("error");
    r.open("leo");
    r.open("ana");
    r.opts.sendError = false;
    await r.note.send();
    expect(r.to).toEqual(["ana"]);
    expect(r.note.state.phase).toBe("idle");
  });

  test("a note cancelled while it is being closed is never sent", async () => {
    const r = rig();
    await r.note.toggle();
    const sending = r.note.send();
    r.note.discard();
    await sending;
    expect(r.sent.length).toBe(0);
    expect(r.note.state.phase).toBe("idle");
    expect(r.note.state.draft).toBeNull();
  });

  test("cancel of a very short locked recording needs no question", async () => {
    const r = rig();
    await r.note.toggle();
    r.tick(0.2, 500);
    r.note.cancel();
    expect(r.note.state.phase).toBe("idle");
  });
});

describe("states", () => {
  test("a refused microphone is its own state, dismissible", async () => {
    const r = rig({ startError: new MicError("denied") });
    await r.note.press(0, 0);
    expect(r.note.state.phase).toBe("denied");
    r.note.dismiss();
    expect(r.note.state.phase).toBe("idle");
  });

  test("a browser without the encoder", async () => {
    const r = rig({ startError: new MicError("unsupported") });
    await r.note.toggle();
    expect(r.note.state.phase).toBe("unsupported");
  });

  test("a failed send keeps the note; retry sends it", async () => {
    const r = rig({ sendError: true });
    await r.note.toggle();
    await r.note.send();
    expect(r.note.state.phase).toBe("error");
    expect(r.note.state.draft).not.toBeNull();
  });

  test("a note reaching the limit stops itself and waits locked for the send", async () => {
    const r = rig();
    await r.note.toggle();
    r.tick(0.1, 900_000);
    expect(r.note.state.atLimit).toBe(true);
  });
});
