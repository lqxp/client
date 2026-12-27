/**
 * Turns the token source into `src/styles/tokens.css`. Runs at build time
 * only (scripts/gen-tokens.ts and the Vite plugin). Colour schemes are read
 * from tokens.json, where the design tool computed them from the seed with
 * material-color-utilities; the build refuses any pair below its contrast
 * target in any accent, theme and contrast level.
 */
import fs from "node:fs";
import path from "node:path";
import { TonalPalette, hexFromArgb } from "@material/material-color-utilities";
import { color, elevation } from "./tokens.json";
import { linearEasing, settleTime, springStops } from "./spring";
import { COLOR_ROLES, tokenProblems } from "./tokens";
import type { ColorRole, ContrastName, CubicBezier, IndicatorMotion, Spring, TokenSource } from "./tokens";
import { shapePolygon } from "./shapes";
import type { MaterialShape } from "./shapes";

export type Palette = Record<ColorRole, string>;
export type AccentName = keyof typeof color.accents;
export const ACCENTS = Object.keys(color.accents) as AccentName[];
export const CONTRASTS: readonly ContrastName[] = ["standard", "medium", "high"];

const camel = (role: string) => role.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export function palette(dark: boolean, contrast: ContrastName, accent: AccentName | "default" = "default"): Palette {
  const set = accent === "default" ? color.scheme : color.accents[accent].scheme;
  const scheme: Readonly<Record<string, string>> = set[dark ? "dark" : "light"][contrast];
  const out = {} as Palette;
  for (const role of COLOR_ROLES) {
    const value = scheme[camel(role)];
    if (value === undefined) throw new Error(`tokens.json has no ${camel(role)} in ${accent}/${dark ? "dark" : "light"}/${contrast}`);
    out[role] = value;
  }
  return out;
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/** Foreground and background roles that carry text; 4.5:1, or 7:1 at high contrast (WCAG 1.4.3, 1.4.6). */
export const TEXT_PAIRS: readonly (readonly [ColorRole, ColorRole])[] = [
  ["on-primary", "primary"], ["on-primary-container", "primary-container"],
  ["on-secondary-container", "secondary-container"], ["on-tertiary-container", "tertiary-container"],
  ["on-error", "error"], ["on-error-container", "error-container"],
  ["on-surface", "surface"], ["on-surface-variant", "surface"], ["on-surface-variant", "surface-container-highest"],
  ["on-success", "success"], ["on-success-container", "success-container"], ["on-warning-container", "warning-container"],
  ["on-primary", "primary"], ["on-surface", "surface-container-high"],
];

/** Every pair below its target, across all accents, themes and contrast levels; empty when the source is usable. */
export function contrastFailures(): string[] {
  const failures: string[] = [];
  for (const accent of ["default", ...ACCENTS] as const) {
    for (const dark of [false, true]) {
      for (const level of CONTRASTS) {
        const p = palette(dark, level, accent);
        const min = level === "high" ? 7 : 4.5;
        const where = `${accent}/${dark ? "dark" : "light"}/${level}`;
        for (const [fg, bg] of TEXT_PAIRS) {
          const r = contrastRatio(p[fg], p[bg]);
          if (r < min) failures.push(`${where} ${fg} on ${bg} = ${r.toFixed(2)} < ${min}`);
        }
        const ui = contrastRatio(p.outline, p.surface);
        if (ui < 3) failures.push(`${where} outline on surface = ${ui.toFixed(2)} < 3`);
      }
    }
  }
  return failures;
}

/** CSS duration of a spring under the identity layer: its settle time, in whole ms. */
export function springDurationMs(spring: Spring, source: TokenSource): number {
  return Math.round(settleTime(spring, source.identity.settleTolerance) * 1000);
}

const bezier = (c: CubicBezier) => `cubic-bezier(${c.x1}, ${c.y1}, ${c.x2}, ${c.y2})`;
// Type is in rem so the text-size setting (the root font size) scales it.
const rem = (px: number) => `${round(px / 16)}rem`;
const block = (selector: string, lines: readonly string[]) => `${selector} {\n${lines.map((l) => `  ${l}`).join("\n")}\n}`;
const colorLines = (p: Palette) => COLOR_ROLES.map((role) => `--c-${role}: ${p[role]};`);

/** Container and initials colour of each avatar accent: the dark row's colour, a tenth lighter so it shows on it, and white, in both themes. */
export function avatarColors(source: TokenSource): Record<string, { container: string; on: string }> {
  const out: Record<string, { container: string; on: string }> = {};
  for (const [name, [hue, chroma]] of Object.entries(source.avatar)) {
    const row = TonalPalette.fromHueAndChroma(hue, chroma).tone(30);
    const lighter = [16, 8, 0].reduce((argb, shift) => argb | (Math.round(((row >> shift) & 255) * 0.9 + 25.5) << shift), 0);
    out[name] = { container: hexFromArgb(lighter), on: "#ffffff" };
  }
  return out;
}

const avatarLines = (source: TokenSource) =>
  Object.entries(avatarColors(source)).flatMap(([name, c]) => [`--c-avatar-${name}: ${c.container};`, `--c-on-avatar-${name}: ${c.on};`]);

/** Elevation levels 1-5 from tokens.json, drawn in the shadow role. */
const shadowLines = () =>
  elevation.css.slice(1).map((css, i) => `--e-${i + 1}: ${css.replace(/rgb\(0 0 0 \/ (\.\d+)\)/g, (_, a: string) => `color-mix(in srgb, var(--c-shadow) ${Math.round(Number(a) * 100)}%, transparent)`)};`);

function indicatorLines(source: TokenSource): string[] {
  const m = source.motion.indicator;
  const lines = [
    `--m-wave: ${m.waveMs}ms;`,
    `--m-beat: ${m.beatMs}ms;`,
    `--m-linear-cycle: ${m.linearCycleMs}ms;`,
    `--m-circular-cycle: ${m.circularCycleMs}ms;`,
    `--m-loading-morph: ${m.loadingMorphMs}ms;`,
    `--m-loading-turn: ${m.loadingTurnMs}ms;`,
    `--m-loading-cycle: ${m.loadingMorphMs * LOADING_SHAPES.length}ms;`,
    `--m-circular-arc-min: ${m.circularArc[0] * 100};`,
    `--m-circular-arc-max: ${m.circularArc[1] * 100};`,
    `--m-circular-turns: ${m.circularTurns * 360}deg;`,
  ];
  return lines;
}

const round = (v: number) => Math.round(v * 10000) / 10000;

/** The indeterminate loading indicator's shapes, in Compose's order. */
export const LOADING_SHAPES: readonly MaterialShape[] = ["soft-burst", "cookie-9", "pentagon", "pill", "sunny", "cookie-4", "oval"];

/**
 * `src/styles/shapes.css`: the polygons the loading indicator morphs
 * between. A separate file, so only a screen that shows the indicator loads it.
 */
export function generateShapesCss(source: TokenSource): string {
  const spring = source.motion.indicator.loadingMorphSpring;
  const lines = [
    ...(["circle", ...LOADING_SHAPES] as const).map((name) => `--polygon-${name}: ${shapePolygon(name)};`),
    `--m-loading-spring: ${linearEasing(springStops(spring, source.motion.indicator.loadingMorphMs))};`,
  ];
  return `/* Generated by scripts/gen-tokens.ts from src/design/shapes.ts. Do not edit. */\n@layer tokens {\n${block(":root", lines)}\n}\n`;
}

/** y of a CSS cubic-bezier at time x in [0, 1] (bisection on the curve's x). */
export function cubicAt(c: CubicBezier, x: number): number {
  const along = (t: number, p1: number, p2: number) => 3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (along(mid, c.x1, c.x2) < x) lo = mid;
    else hi = mid;
  }
  return along((lo + hi) / 2, c.y1, c.y2);
}

/** Keyframe stops per cycle of the generated indicator loops. */
const LINE_STOPS = 20;

/**
 * `src/ui/motion/indicators.generated.css`: the keyframes the token source
 * fixes point by point. The linear indicator's two lines move head and tail
 * along Compose's emphasized-accelerate curve within their windows; the
 * loading indicator steps through its shapes four times, so the quarter turn
 * it adds per shape comes back to a whole number of turns (28 x 90 degrees).
 */
export function generateIndicatorCss(source: TokenSource): string {
  const m = source.motion.indicator;
  const ease = source.motion.easing["emphasized-accelerate"];
  const position = (name: keyof IndicatorMotion["linearLines"], ms: number) => {
    const [start, length] = m.linearLines[name];
    return cubicAt(ease, Math.min(1, Math.max(0, (ms - start) / length)));
  };
  const pct = (v: number) => `${Math.round(v * 10000) / 100}%`;
  const lines = (["first", "second"] as const).map((line) => {
    const stops: string[] = [];
    for (let i = 0; i <= LINE_STOPS; i++) {
      const ms = (m.linearCycleMs * i) / LINE_STOPS;
      const head = position(`${line}-head`, ms);
      const tail = position(`${line}-tail`, ms);
      stops.push(`  ${pct(i / LINE_STOPS)} { clip-path: inset(0 ${pct(1 - head)} 0 ${pct(tail)}); }`);
    }
    return `@keyframes motion-linear-${line} {\n${stops.join("\n")}\n}`;
  });
  // One pass through the shapes, turning 720 degrees, so the loop restarts where it ends.
  const steps = LOADING_SHAPES.length;
  const morph: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const shape = LOADING_SHAPES[i % LOADING_SHAPES.length] ?? "circle";
    const timing = i < steps ? " animation-timing-function: var(--m-loading-spring);" : "";
    morph.push(`  ${pct(i / steps)} { clip-path: var(--polygon-${shape}); rotate: ${Math.round((i * 7200) / steps) / 10}deg;${timing} }`);
  }
  return [
    "/* Generated by scripts/gen-tokens.ts from src/design/tokens.ts. Do not edit. */",
    "@layer primitives {",
    ...lines,
    `@keyframes motion-loading-morph {\n${morph.join("\n")}\n}`,
    "}",
    "",
  ].join("\n");
}

function componentLines(source: TokenSource): string[] {
  const lines: string[] = [];
  for (const [component, sizes] of Object.entries(source.components)) {
    for (const [name, px] of Object.entries(sizes)) lines.push(`--${component}-${name}: ${px}px;`);
  }
  // The switch handle is drawn at its selected size and scaled: CSS cannot divide two lengths yet.
  const sw = source.components["switch"] ?? {};
  const on = sw["handle-on"] ?? 1;
  // A text field's label shrinks from body large to body small when it floats.
  lines.push(`--text-field-label-scale: ${round(source.type["body-small"].size / source.type["body-large"].size)};`);
  lines.push(`--switch-scale-off: ${round((sw["handle"] ?? on) / on)};`, `--switch-scale-pressed: ${round((sw["handle-pressed"] ?? on) / on)};`);
  return lines;
}

export function generateTokensCss(source: TokenSource): string {
  const problems = [...tokenProblems(source), ...contrastFailures()];
  if (problems.length) throw new Error(`token source rejected:\n${problems.join("\n")}`);

  const root: string[] = [];
  root.push(`--font: ${source.font.plain};`);
  for (const [role, style] of Object.entries(source.type)) {
    root.push(
      `--t-${role}: ${style.weight} ${rem(style.size)}/${rem(style.lineHeight)} var(--font);`,
      `--ls-${role}: ${style.tracking}px;`,
      `--t-${role}-size: ${rem(style.size)};`,
      `--t-${role}-line-height: ${rem(style.lineHeight)};`,
      `--t-${role}-weight: ${style.weight};`,
      `--t-${role}-weight-emphasized: ${style.emphasizedWeight};`,
    );
  }
  for (const [name, radius] of Object.entries(source.shape)) root.push(`--r-${name}: ${radius}px;`);
  root.push("--r-full: 9999px;");
  for (const step of source.space) root.push(`--s-${step}: ${step}px;`);
  for (const [name, opacity] of Object.entries(source.state)) root.push(`--state-${name}: ${opacity};`);
  root.push(`--target-min: ${source.target.min}px;`);
  for (const [name, z] of Object.entries(source.layer)) root.push(`--layer-${name}: ${z};`);
  root.push(...componentLines(source), ...shadowLines(), ...indicatorLines(source), ...LAYOUT);
  // Timers read the baseline duration table from the source; in CSS only the circular indicator uses a baseline easing.
  root.push(`--easing-standard: ${bezier(source.motion.easing.standard)};`);
  root.push(`--easing-emphasized: ${bezier(source.motion.easing.emphasized)};`);
  root.push(`--easing-emphasized-accelerate: ${bezier(source.motion.easing["emphasized-accelerate"])};`);
  root.push(...Object.entries(source.motion.profile).map(([name, ms]) => `--m-profile-${name}: ${ms}ms;`));

  // Effects springs are the same in both schemes: one property each.
  const springLines = (scheme: "expressive" | "standard", as: "expressive" | "standard") =>
    Object.entries(source.motion.springs[scheme])
      .filter(([name]) => as === scheme || !name.endsWith("-effects"))
      .flatMap(([name, spring]) => {
        const prefix = name.endsWith("-effects") ? `--m-${name}` : `--m-${as}-${name}`;
        const ms = springDurationMs(spring, source);
        return [`${prefix}-duration: ${ms}ms;`, `${prefix}: ${linearEasing(springStops(spring, ms))};`];
      });
  root.push(...springLines("expressive", "expressive"), ...springLines("standard", "standard"));

  const out: string[] = [
    "/* Generated by scripts/gen-tokens.ts from src/design/tokens.json and tokens.ts. Do not edit. */",
    "@layer tokens {",
  ];
  for (const face of source.font.faces) {
    out.push(block("@font-face", [
      `font-family: "${face.family}";`,
      "font-style: normal;",
      "font-display: swap;",
      `font-weight: ${face.weight};`,
      `src: url("${face.file}") format("woff2");`,
      `unicode-range: ${face.unicodeRange};`,
    ]));
  }
  out.push(block(":root", [...root, ...avatarLines(source), "color-scheme: dark;", ...colorLines(palette(true, "standard")), ...ROLE_ALIASES.dark]));
  out.push(block(':root[data-theme="light"]', ["color-scheme: light;", ...colorLines(palette(false, "standard")), ...ROLE_ALIASES.light]));
  // Medium and high contrast are painted from the accent table (src/shell/theme.ts), like the other accents.
  // "Expressive motion" off, and every call screen: the calm springs under the expressive names.
  out.push(block('[data-motion="calm"]', springLines("standard", "expressive")));
  out.push("}");
  return `${out.join("\n")}\n`;
}

/**
 * Drops the custom properties nothing in `src` reads, so the shipped stylesheet carries only what the app
 * uses. Colour roles always stay: the accent and theme code set them from script by computed names.
 */
export function pruneUnusedProperties(css: string, srcDir: string, generated: readonly string[]): string {
  const used = new Set<string>();
  const collect = (text: string) => {
    for (const m of text.matchAll(/--[a-z0-9-]+/g)) used.add(m[0]);
  };
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(vue|ts|css)$/.test(entry.name) && !generated.includes(path.relative(srcDir, file))) collect(fs.readFileSync(file, "utf8"));
    }
  };
  walk(srcDir);
  const lines = css.split("\n");
  const name = (line: string) => /^\s*(--[a-z0-9-]+):/.exec(line)?.[1];
  const keep = (line: string) => {
    const n = name(line);
    return n === undefined || n.startsWith("--c-") || used.has(n);
  };
  // Kept declarations may read others (the type shorthand reads --font): grow the set until it is closed.
  for (let size = -1; size !== used.size; ) {
    size = used.size;
    for (const line of lines) if (name(line) !== undefined && keep(line)) collect(line.slice(line.indexOf(":")));
  }
  return lines.filter(keep).join("\n");
}

/**
 * Accent schemes other than the default (and the default's medium and high
 * contrast), in COLOR_ROLES order, for `src/design/accents.generated.ts`: the
 * page loads them only when the user picks one, so the default stylesheet
 * stays small.
 */
export function generateAccentsTs(): string {
  const schemes: Record<string, Record<string, readonly string[]>> = {};
  for (const accent of ACCENTS.filter((a) => color.accents[a].seed !== color.seed)) {
    schemes[accent] = {};
    for (const dark of [false, true]) {
      for (const level of CONTRASTS) schemes[accent][`${dark ? "dark" : "light"}-${level}`] = COLOR_ROLES.map((role) => palette(dark, level, accent)[role]);
    }
  }
  // The default accent's medium and high contrast: only someone who picks them loads them.
  const blue: Record<string, readonly string[]> = {};
  for (const dark of [false, true]) {
    for (const level of ["medium", "high"] as const) blue[`${dark ? "dark" : "light"}-${level}`] = COLOR_ROLES.map((role) => palette(dark, level)[role]);
  }
  schemes[ACCENTS.find((a) => color.accents[a].seed === color.seed) ?? "blue"] = blue;
  return [
    "// Generated by scripts/gen-tokens.ts from src/design/tokens.json. Do not edit.",
    `export const ACCENT_SCHEMES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = ${JSON.stringify(schemes)};`,
    `export const ACCENT_SEEDS: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries(ACCENTS.map((a) => [a, color.accents[a].seed])))};`,
    "",
  ].join("\n");
}

/** Non-design custom properties: viewport, keyboard and safe-area insets the shell syncs at run time, and stacking. */
const LAYOUT = [
  "--app-viewport-height: 100dvh;",
  "--app-viewport-width: 100vw;",
  // Overlaid virtual-keyboard height, synced from main.ts; 0 when the layout viewport already shrank.
  "--keyboard-height: 0px;",
  "--keyboard-inset: max(var(--keyboard-height, 0px), env(keyboard-inset-height, 0px));",
  "--app-safe-top: env(safe-area-inset-top, 0px);",
  "--app-safe-bottom: env(safe-area-inset-bottom, 0px);",
  "--z-splash: 9999;",
  "--splash-fade: 150ms;",
  "--code-tracking: 0.02em;",
  // A page fades for this long before the next; it waits this long for the logo to land.
  "--page-fade: 90ms;",
  "--page-landing: 580ms;",
  // The sheets of the sign-up: times of the springs, weights, lines, stacking.
  "--sheet-next: 510ms;",
  "--sheet-away: 860ms;",
  "--sheet-return: 610ms;",
  "--sheet-plain: 600;",
  "--sheet-firm: 650;",
  "--sheet-bold: 700;",
  "--sheet-line: 1.3;",
  "--sheet-line-tight: 1.15;",
  "--sheet-z: 2;",
  // A poll's bar growing to its share.
  "--m-poll-fill: 320ms;",
  // Weights and lines the pages' drawings use beside the three above.
  "--w-470: 470;",
  "--w-500: 500;",
  "--w-550: 550;",
  "--w-620: 620;",
  "--w-680: 680;",
  "--lh-120: 1.2;",
  "--lh-125: 1.25;",
  "--lh-135: 1.35;",
  // Black and white that stay so in both themes (the theme buttons), and the accent dots of Settings.
  "--pure-black: #000;",
  "--pure-white: #fff;",
  "--swatch-blue: #2090ea;",
  "--swatch-amber: #f59e0b;",
  "--swatch-emerald: #10b981;",
  // One drawn pixel of layout, and of text (it follows the person's text size).
  "--u: 1px;",
  "--t: 0.0625rem;",
  // Weights of the places of the bar and the rail, and of the rows of the chats list.
  "--place-label: 550;",
  "--place-label-open: 631;",
  "--row-name: 620;",
  "--row-words: 470;",
  "--brand: #1c71d8;",
  // A group or a Kêr is a square with these corners, a part of its side.
  "--group-corner: 28%;",
];

/**
 * Role-derived values shared by several components: grouped-list cards
 * (surfaceContainerLowest in light, High in dark; Low and Container inside a
 * pane), scrollbars, and the QR code, which stays black on white in both themes
 * so every scanner reads it.
 */
const ROLE_ALIASES = {
  dark: [
    "--card: var(--c-surface-container-high);",
    "--card-in: var(--c-surface-container);",
    "--scrollbar-thumb: color-mix(in srgb, var(--c-on-surface) 14%, transparent);",
    "--qr-light: #fff;",
    "--qr-dark: #000;",
    "--lock-ground: #064a97;",
    // The sheets of the sign-up: the colour of a sheet, held between L .34 and .43 (chroma .12 at most), .87 in light (.07).
    "--sheet-blue: #1d4f90;",
    "--sheet-green: #005e52;",
    "--sheet-slate: #37474f;",
    "--sheet-gold: #6c4800;",
    "--sheet-olive: #405a10;",
    "--sheet-red: #7a2b2b;",
    "--sheet-steel: #2f5276;",
    "--sheet-wine: #75212f;",
    "--sheet-brick: #853024;",
    "--sheet-changed: #8c1d18;",
    "--sheet-recording: #ff897d;",
    "--sheet-ink: #fff;",
    "--sheet-on-ink: #0c0e11;",
    "--sheet-alarm: #fff;",
    "--sheet-shade: #000;",
    "--sheet-strong: 26%;",
    "--sheet-quiet: 82%;",
    "--sheet-edge: #fff;",
    "--sheet-edge-part: 30%;",
    "--sheet-edge-on: #000;",
    // My status, always with its shape; a draft; an error said on a sheet.
    "--status-free: #6ddba7;",
    "--status-quiet: #ff8f86;",
    "--status-soon: #8ec7ff;",
    "--draft: #ffb4a9;",
    "--sheet-error: #ffd9d3;",
  ],
  light: [
    "--lock-ground: #99c0f6;",
    "--card: var(--c-surface-container-lowest);",
    "--card-in: var(--c-surface-container-low);",
    "--scrollbar-thumb: color-mix(in srgb, var(--c-on-surface) 18%, transparent);",
    "--sheet-blue: #b7d7ff;",
    "--sheet-green: #a1e4d6;",
    "--sheet-slate: #c5d8e1;",
    "--sheet-gold: #edd0a0;",
    "--sheet-olive: #c7ddac;",
    "--sheet-red: #ffc3be;",
    "--sheet-steel: #b2d9ff;",
    "--sheet-wine: #ffc2c5;",
    "--sheet-brick: #ffc4b9;",
    "--sheet-changed: #ffb4ab;",
    "--sheet-recording: #b3261e;",
    "--sheet-ink: #000;",
    "--sheet-on-ink: #fff;",
    "--sheet-alarm: #8f0f12;",
    "--sheet-shade: #fff;",
    "--sheet-strong: 55%;",
    "--sheet-quiet: 74%;",
    "--sheet-edge: #000;",
    "--sheet-edge-part: 28%;",
    "--sheet-edge-on: initial;",
    "--status-free: #006c49;",
    "--status-quiet: #b3261e;",
    "--status-soon: #0562a4;",
    "--draft: #a12a1c;",
    "--sheet-error: #7a130c;",
  ],
};
