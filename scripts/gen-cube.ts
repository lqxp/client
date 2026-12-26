/**
 * public/cube.svg: the scrambled cube as cubeStage.ts draws it first, for the
 * splash of index.html, which shows before any script runs.
 *
 * Usage: bun scripts/gen-cube.ts [--check]
 */
import fs from "node:fs";
import path from "node:path";
import { drawCube } from "../src/ui/cubeDraw";

const FILE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "public", "cube.svg");
/** 10.2 cells fill the picture, as in UNIT of cubeStage.ts. */
const SIZE = 1020;

/** The part of a canvas drawCube uses, written down as paths; at rest no cell hides another, so one path per colour is enough. */
const paths = new Map<string, string>();
let d = "";
const n = (value: number): string => String(Math.round(value));
const recorder = {
  fillStyle: "",
  beginPath: () => (d = ""),
  moveTo: (x: number, y: number) => (d += `M${n(x)} ${n(y)}`),
  lineTo: (x: number, y: number) => (d += `${d ? "L" : "M"}${n(x)} ${n(y)}`),
  quadraticCurveTo: (a: number, b: number, x: number, y: number) => (d += `Q${n(a)} ${n(b)} ${n(x)} ${n(y)}`),
  closePath: () => (d += "Z"),
  fill() {
    paths.set(this.fillStyle, `${paths.get(this.fillStyle) ?? ""}${d}`);
  },
};
drawCube(recorder, { x: SIZE / 2, y: SIZE / 2, unit: SIZE / 10.2, mix: 3, flat: 0, logo: 0, red: 0, dim: 0, turns: [0, 0, 0, 0, 0, 0, 0] });
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">${[...paths].map(([fill, path]) => `<path fill="${fill}" d="${path}"/>`).join("")}</svg>\n`;

if (process.argv.includes("--check")) {
  if (!fs.existsSync(FILE) || fs.readFileSync(FILE, "utf8") !== svg) {
    console.error("public/cube.svg is stale: run bun scripts/gen-cube.ts");
    process.exit(1);
  }
} else fs.writeFileSync(FILE, svg);
