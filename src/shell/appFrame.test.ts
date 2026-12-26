// Run: bun test src/shell/appFrame.test.ts
import { describe, expect, test } from "bun:test";
import { nextLandmark, shellCommand, type ShellKey } from "./appFrame";

const key = (k: string, mods: Partial<ShellKey> = {}): ShellKey => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

describe("shell shortcuts", () => {
  test("each shortcut maps to its command, Cmd standing for Ctrl", () => {
    expect(shellCommand(key("k", { ctrlKey: true }))).toEqual({ kind: "switcher" });
    expect(shellCommand(key("K", { metaKey: true }))).toEqual({ kind: "switcher" });
    expect(shellCommand(key("n", { ctrlKey: true }))).toEqual({ kind: "newChat" });
    expect(shellCommand(key(",", { ctrlKey: true }))).toEqual({ kind: "settings" });
    expect(shellCommand(key("ArrowUp", { altKey: true }))).toEqual({ kind: "step", by: -1 });
    expect(shellCommand(key("ArrowDown", { altKey: true }))).toEqual({ kind: "step", by: 1 });
    expect(shellCommand(key("Escape"))).toEqual({ kind: "back" });
    expect(shellCommand(key("F6"))).toEqual({ kind: "landmark", by: 1 });
    expect(shellCommand(key("F6", { shiftKey: true }))).toEqual({ kind: "landmark", by: -1 });
  });

  test("plain typing and other combinations are left alone", () => {
    for (const k of ["k", "n", ",", "ArrowUp", "a", "Enter"]) expect(shellCommand(key(k))).toBeNull();
    expect(shellCommand(key("k", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(shellCommand(key("ArrowUp", { altKey: true, ctrlKey: true }))).toBeNull();
    expect(shellCommand(key("Escape", { shiftKey: true }))).toBeNull();
    expect(shellCommand(key("F6", { ctrlKey: true }))).toBeNull();
  });

  test("F6 cycles the landmarks both ways and starts at an end when none has the focus", () => {
    const marks = ["nav", "list", "main"];
    expect(nextLandmark(marks, null, 1)).toBe("nav");
    expect(nextLandmark(marks, null, -1)).toBe("main");
    expect(nextLandmark(marks, "main", 1)).toBe("nav");
    expect(nextLandmark(marks, "nav", -1)).toBe("main");
    expect(nextLandmark(marks, "list", 1)).toBe("main");
    expect(nextLandmark([], null, 1)).toBeNull();
  });
});
