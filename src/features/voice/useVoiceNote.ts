/**
 * The recorder's state machine. Hold the microphone to record and lift to
 * send; slide left to cancel, up to lock (then the hand may leave). A tap,
 * the keyboard or a screen reader starts a locked recording at once, sent
 * by a second press of the same button. Nothing is sent that the person
 * did not see recording: a press released before the microphone answered
 * ends locked, waiting for Send.
 *
 * A note belongs to the chat its recording started in. Another chat opening
 * drops one still recording; one already sent goes on to its chat, and one
 * whose send failed waits there for a retry.
 */
import { reactive, toRaw } from "vue";
import type { VoiceBitrate, VoiceDraft } from "@/qxp2/protocol";
import { sending } from "@/qxp2/store/unfinished";
import type { ActiveRecorder, Recording } from "./recorder";
import { FRAME_MS, MAX_FRAMES, MIN_MS, TAP_MS, WAVE_POINTS, MicError, gestureOf } from "./voice";

export type VoicePhase = "idle" | "held" | "locked" | "denied" | "unsupported" | "error";
export type VoiceCue = "start" | "stop" | "sent";

/** Discarding a locked recording longer than this asks first. */
export const CONFIRM_MS = 3000;

export interface VoiceNoteState {
  phase: VoicePhase;
  ms: number;
  level: number;
  /** The latest loudness values, for the live bars. */
  levels: number[];
  willCancel: boolean;
  tooShort: boolean;
  confirming: boolean;
  atLimit: boolean;
  /** A note whose send failed, kept for a retry. */
  draft: VoiceDraft | null;
}

/** A note on its way: `dropped` once the person cancelled it. */
interface Outgoing<C> {
  to: C;
  /** The chat on screen when Send was pressed. */
  shown: C | null;
  dropped: boolean;
}

export interface VoiceNoteDeps<C> {
  /** The chat on screen. */
  chat: () => C | null;
  bitrate: () => VoiceBitrate | Promise<VoiceBitrate>;
  now: () => number;
  cue: (cue: VoiceCue) => void;
  start: (bitrate: VoiceBitrate, tick: (level: number, ms: number) => void) => Promise<ActiveRecorder>;
  send: (to: C, draft: VoiceDraft, shown: C | null) => Promise<void>;
  /** Where notes whose send failed wait; it outlives the screen (chatWork.ts). */
  waiting?: { to: C; draft: VoiceDraft }[];
  /** Throws once another account is on screen. */
  stillHere?: () => void;
}

const LIMIT_MS = MAX_FRAMES * FRAME_MS;

export function useVoiceNote<C extends string>(deps: VoiceNoteDeps<C>) {
  const state = reactive<VoiceNoteState>({ phase: "idle", ms: 0, level: 0, levels: [], willCancel: false, tooShort: false, confirming: false, atLimit: false, draft: null });
  let recorder: ActiveRecorder | null = null;
  let stopped: Promise<Recording> | null = null;
  let bitrate: VoiceBitrate = "kbps16";
  let origin = { x: 0, y: 0 };
  let pressedAt = 0;
  /** Where the note on screen goes: the chat its recording started in. */
  let target: C | null = null;
  /** The note on screen, once Send was pressed. */
  let outgoing: Outgoing<C> | null = null;
  /** Notes whose send failed while another chat was open. */
  const failed = deps.waiting ?? [];
  let gone = false;
  /** Bumped on every new recording, so a late microphone answer for an abandoned one is dropped. */
  let run = 0;

  function reset(): void {
    Object.assign(state, { phase: "idle", ms: 0, level: 0, levels: [], willCancel: false, confirming: false, atLimit: false, draft: null });
    recorder = null;
    stopped = null;
    outgoing = null;
  }

  /** Offers the retry of a note of this chat that failed meanwhile, unless one is under way. */
  function showFailed(): void {
    const next = state.phase === "idle" && !gone ? failed.find((f) => f.to === deps.chat()) : undefined;
    if (!next) return;
    failed.splice(failed.indexOf(next), 1);
    target = next.to;
    state.draft = next.draft;
    state.phase = "error";
  }

  function tick(level: number, ms: number): void {
    if (state.phase !== "held" && state.phase !== "locked") return;
    state.level = level;
    state.ms = ms;
    state.levels = [...state.levels.slice(1 - WAVE_POINTS), level];
    if (ms >= LIMIT_MS && recorder && !stopped) {
      state.atLimit = true;
      state.phase = "locked";
      stopped = recorder.stop();
    }
  }

  async function begin(phase: "held" | "locked"): Promise<void> {
    const mine = ++run;
    reset();
    target = deps.chat();
    state.tooShort = false;
    state.phase = phase;
    try {
      bitrate = await deps.bitrate();
      const started = await deps.start(bitrate, tick);
      // A discard while the microphone was opening bumped `run`.
      if (mine !== run) {
        started.cancel();
        return;
      }
      recorder = started;
      deps.cue("start");
    } catch (error) {
      if (mine !== run) return;
      state.phase = error instanceof MicError && error.reason === "unsupported" ? "unsupported" : "denied";
    }
  }

  /** Answers whether the note went out, or was not wanted any more. */
  async function deliver(note: Outgoing<C>, draft: VoiceDraft): Promise<boolean> {
    try {
      deps.stillHere?.();
      await deps.send(note.to, toRaw(draft), note.shown);
    } catch {
      if (outgoing === note) {
        outgoing = null;
        state.phase = "error";
      } else if (!note.dropped) {
        failed.push({ to: note.to, draft });
        showFailed();
      }
      return note.dropped;
    }
    // Another chat may be open, and another note recording there.
    if (outgoing !== note) return true;
    deps.cue("sent");
    reset();
    showFailed();
    return true;
  }

  async function retry(): Promise<void> {
    if (outgoing || !target || !state.draft) return;
    outgoing = { to: target, shown: deps.chat(), dropped: false };
    await sending(deliver(outgoing, state.draft));
  }

  const finish = (): Promise<void> => sending(close());

  async function close(): Promise<boolean> {
    if (!recorder || !target) return true;
    const note: Outgoing<C> = { to: target, shown: deps.chat(), dropped: false };
    outgoing = note;
    const rate = bitrate;
    const pending = stopped ?? recorder.stop();
    recorder = null;
    deps.cue("stop");
    const recording = await pending;
    // Cancelled while the recorder was closing: never sent.
    if (note.dropped) return true;
    if (recording.durationMs < MIN_MS) {
      if (outgoing !== note) return true;
      reset();
      state.tooShort = true;
      return true;
    }
    const draft: VoiceDraft = { kind: "voice", bitrate: rate, frames: recording.frames, lengths: recording.lengths, waveform: recording.waveform };
    if (outgoing === note) state.draft = draft;
    return deliver(note, draft);
  }

  function discard(): void {
    run++;
    if (outgoing) outgoing.dropped = true;
    recorder?.cancel();
    reset();
    showFailed();
  }

  /** Another chat opened. */
  function switched(): void {
    if (outgoing) {
      // Sent already: it goes on by itself.
      run++;
      reset();
    } else {
      if (state.phase === "error" && target && state.draft) failed.push({ to: target, draft: toRaw(state.draft) });
      discard();
    }
    showFailed();
  }

  /** The screen goes: what failed waits for the next one, nothing records on. */
  function closed(): void {
    gone = true;
    switched();
  }

  return {
    state,
    closed,
    async press(x: number, y: number): Promise<void> {
      if (state.phase !== "idle") return;
      origin = { x, y };
      pressedAt = deps.now();
      await begin("held");
    },
    move(x: number, y: number): void {
      if (state.phase !== "held") return;
      const gesture = gestureOf(x - origin.x, y - origin.y);
      if (gesture === "lock") {
        state.phase = "locked";
        state.willCancel = false;
      } else state.willCancel = gesture === "cancel";
    },
    async release(): Promise<void> {
      if (state.phase !== "held") return;
      if (state.willCancel) return discard();
      if (!recorder || deps.now() - pressedAt < TAP_MS) {
        state.phase = "locked";
        return;
      }
      await finish();
    },
    /** The button pressed without a hold: start locked, or send what is locked. */
    async toggle(): Promise<void> {
      if (state.phase === "idle") return begin("locked");
      if (state.phase === "locked") return finish();
      if (state.phase === "error") return retry();
    },
    send: async (): Promise<void> => {
      if (state.phase === "locked") return finish();
      if (state.phase === "error") return retry();
    },
    cancel(): void {
      if (state.phase === "locked" && state.ms >= CONFIRM_MS) state.confirming = true;
      else discard();
    },
    keep(): void {
      state.confirming = false;
    },
    discard,
    switched,
    /** The microphone is taking a note. */
    recording: (): boolean => (state.phase === "held" || state.phase === "locked") && !state.atLimit && !outgoing,
    /** A note of any chat still to be sent: being recorded, or waiting for Send or a retry. */
    waiting: (): boolean => failed.length > 0 || (!outgoing && (state.phase === "held" || state.phase === "locked" || state.phase === "error")),
    dismiss(): void {
      if (state.phase === "denied" || state.phase === "unsupported" || state.phase === "error") discard();
    }
  };
}

export type VoiceNote = ReturnType<typeof useVoiceNote>;
