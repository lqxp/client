/** Worked with a finger: the words say "this phone", else "this computer". */
export const onPhone = typeof matchMedia === "function" && matchMedia("(hover: none) and (pointer: coarse)").matches;
