/**
 * Writes the generated stylesheets (tokens, shapes, indicator keyframes) and the accent table from the token
 * source. Fails, writing nothing, when a colour pair is below its contrast target. With --check, writes
 * nothing and fails when the committed file differs (CI and `bun run lint`).
 *
 * Usage: bun scripts/gen-tokens.ts [--check]
 */
import fs from "node:fs";
import path from "node:path";
import { generateAccentsTs, generateIndicatorCss, generateShapesCss, generateTokensCss, pruneUnusedProperties } from "../src/design/generate";
import { tokenSource } from "../src/design/tokens";

const src = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "src");
const generated = ["styles/tokens.css", "styles/shapes.css", "ui/motion/indicators.generated.css", "design/accents.generated.ts"];
const outputs = {
  "styles/tokens.css": pruneUnusedProperties(generateTokensCss(tokenSource), src, generated),
  "styles/shapes.css": generateShapesCss(tokenSource),
  "ui/motion/indicators.generated.css": generateIndicatorCss(tokenSource),
  "design/accents.generated.ts": generateAccentsTs(),
};
const check = process.argv.includes("--check");
let stale = false;

for (const [name, css] of Object.entries(outputs)) {
  const target = path.join(src, name);
  const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  if (current === css) continue;
  if (check) {
    console.error(`src/${name} is out of date: run \`bun run tokens\``);
    stale = true;
  } else {
    fs.writeFileSync(target, css);
    console.log(`wrote src/${name} (${css.length} bytes)`);
  }
}
if (stale) process.exit(1);
if (check) console.log("generated stylesheets match the token source");
