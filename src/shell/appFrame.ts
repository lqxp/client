/**
 * What AppFrame.vue is given, and its window-wide shortcuts: Ctrl+K
 * switcher, Ctrl+F search in the open chat, Ctrl+N new chat, Ctrl+, settings, Alt+Up/Down previous and next
 * chat, Escape back, F6 / Shift+F6 to the next or previous landmark. Cmd
 * stands for Ctrl on a Mac.
 */
import type { StatusKind } from "@/qxp2/protocol";

export type ShellCommand =
  | { kind: "switcher" }
  | { kind: "find" }
  | { kind: "newChat" }
  | { kind: "settings" }
  | { kind: "step"; by: 1 | -1 }
  | { kind: "back" }
  | { kind: "landmark"; by: 1 | -1 };

export interface ShellKey {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

export function shellCommand(event: ShellKey): ShellCommand | null {
  const mod = event.ctrlKey || event.metaKey;
  if (event.key === "F6" && !mod && !event.altKey) return { kind: "landmark", by: event.shiftKey ? -1 : 1 };
  if (event.altKey && !mod && !event.shiftKey) {
    if (event.key === "ArrowUp") return { kind: "step", by: -1 };
    if (event.key === "ArrowDown") return { kind: "step", by: 1 };
    return null;
  }
  if (mod && !event.altKey && !event.shiftKey) {
    const key = event.key.toLowerCase();
    if (key === "k") return { kind: "switcher" };
    if (key === "f") return { kind: "find" };
    if (key === "n") return { kind: "newChat" };
    if (key === ",") return { kind: "settings" };
    return null;
  }
  if (event.key === "Escape" && !mod && !event.altKey && !event.shiftKey) return { kind: "back" };
  return null;
}

/** The landmark after `current` (or before, with -1), wrapping; the first one when none has the focus. */
export function nextLandmark<T>(landmarks: readonly T[], current: T | null, by: 1 | -1): T | null {
  if (landmarks.length === 0) return null;
  const at = current === null ? -1 : landmarks.indexOf(current);
  if (at < 0) return landmarks[by === 1 ? 0 : landmarks.length - 1] ?? null;
  return landmarks[(at + by + landmarks.length) % landmarks.length] ?? null;
}

export interface FrameText {
  readonly nav: string;
  readonly newChat: string;
  readonly newChannel: string;
}

/** Me, as my picture in the shell shows me. */
export interface Me {
  readonly name: string;
  readonly src: string;
  readonly accent: string;
  readonly status: StatusKind;
}
