// The generator refuses a drawing that would not come out as drawn.
// Run: bun test scripts/gen-symbols.test.ts
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { load, pathOf } from "./gen-symbols";

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">${body}</svg>\n`;
const square = "M4 4L20 4L20 20L4 20Z";
const one = (d: string) => svg(`<path d="${d}"/>`);

describe("a drawing is refused", () => {
  const bad: [string, string, RegExp][] = [
    ["two paths", svg(`<path d="${square}"/><path d="${square}"/>`), /one path/],
    ["another shape", svg(`<path d="${square}"/><circle r="2"/>`), /one path/],
    ["another box", one(square).replace("0 0 24 24", "0 -960 960 960"), /viewBox/],
    ["a curve command", one("M4 4C4 4 20 4 20 20Z"), /M L A Z/],
    ["a relative command", one("M4 4l16 0l0 16Z"), /M L A Z/],
    ["a point left of 1", one("M0.5 4L20 4L20 20Z"), /1 to 23/],
    ["an arc bulging past 23", one("M12 4A10 10 0 0 1 12 24Z"), /1 to 23/],
    ["over 1.8 kB", one(`M4 4${"L20 4L20 20".repeat(170)}Z`), /1\.8 kB/],
    ["a hole turned like its outline", one(`${square}M8 8L16 8L16 16L8 16Z`), /hole/],
  ];
  for (const [what, source, why] of bad) {
    test(what, () => expect(() => pathOf("x.svg", source)).toThrow(why));
  }

  test("a hole turned the other way passes, so does an island in it", () => {
    expect(pathOf("x.svg", one(`${square}M8 8L8 16L16 16L16 8ZM10 10L14 10L14 14L10 14Z`))).toStartWith("M4 4");
  });

  test("a sign without its selected drawing, or one the map names and nobody drew", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "icons-"));
    const map = { mirrored: [], web: { lock: "lock" }, app: {} };
    fs.writeFileSync(path.join(dir, "map.json"), JSON.stringify(map));
    fs.writeFileSync(path.join(dir, "lock.svg"), one(square));
    expect(() => load(dir)).toThrow(/lock-fill/);
    fs.writeFileSync(path.join(dir, "lock-fill.svg"), one(square));
    expect(load(dir).signs.size).toBe(2);
    fs.writeFileSync(path.join(dir, "map.json"), JSON.stringify({ ...map, web: { key: "key" } }));
    expect(() => load(dir)).toThrow(/key/);
    fs.rmSync(dir, { recursive: true });
  });
});
