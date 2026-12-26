/**
 * Typed view of `tokens.json`, the design token source shared with the
 * Compose apps (colour schemes, type, shape, spacing, springs, window
 * classes), plus the web-only component measures below. `scripts/gen-tokens.ts`
 * turns both into `src/styles/tokens.css`; nothing else may hold a literal
 * colour, size, radius or duration.
 *
 * Component measures come from the m3.material.io token database
 * (dsdb-m3 2026-10-13, `platform=web`) and material-web's token files.
 */
import { motion as motionJson, shape as shapeJson, spacing, typography, window as windowJson } from "./tokens.json";


export type ContrastName = "standard" | "medium" | "high";

/** The 26 standard roles of styles/color/roles, plus inverse, scrim and shadow. */
export const COLOR_ROLES = [
  "primary", "on-primary", "primary-container", "on-primary-container",
  "secondary", "on-secondary", "secondary-container", "on-secondary-container",
  "tertiary", "on-tertiary", "tertiary-container", "on-tertiary-container",
  "error", "on-error", "error-container", "on-error-container",
  "surface", "surface-dim", "surface-bright", "on-surface", "on-surface-variant",
  "surface-container-lowest", "surface-container-low", "surface-container",
  "surface-container-high", "surface-container-highest",
  "outline", "outline-variant",
  "inverse-surface", "inverse-on-surface", "inverse-primary",
  "scrim", "shadow",
  "success", "on-success", "success-container", "on-success-container",
  "warning", "on-warning", "warning-container", "on-warning-container",
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

export type ShapeName =
  | "none" | "extra-small" | "small" | "medium" | "large" | "large-increased"
  | "extra-large" | "extra-large-increased" | "extra-extra-large";

export type TypeRole =
  | "display-large" | "display-medium" | "display-small"
  | "headline-large" | "headline-medium" | "headline-small"
  | "title-large" | "title-medium" | "title-small"
  | "body-large" | "body-medium" | "body-small"
  | "label-large" | "label-medium" | "label-small";

/**
 * SN Pro weights in use, from the owner's site: book, normal, medium,
 * semibold. They stand for Material's 400 (display, headline), 400 (body),
 * 500 and 600.
 */
export type FontWeight = number;

export interface TypeStyle {
  readonly size: number;
  readonly lineHeight: number;
  readonly tracking: number;
  readonly weight: FontWeight;
  /** Emphasised variant: Material's 500 becomes 550, its 600 (variable-font set) 631. */
  readonly emphasizedWeight: FontWeight;
}

export interface CubicBezier {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export type SpringName =
  | "fast-spatial" | "default-spatial" | "slow-spatial"
  | "fast-effects" | "default-effects" | "slow-effects";
export type MotionScheme = "expressive" | "standard";

export interface Spring {
  /** Damping ratio in (0, 1]; 1 never overshoots. */
  readonly damping: number;
  readonly stiffness: number;
}

export type LegacyDuration =
  | "short1" | "short2" | "short3" | "short4" | "medium1" | "medium2" | "medium3" | "medium4"
  | "long1" | "long2" | "long3" | "long4" | "extra-long1" | "extra-long2" | "extra-long3" | "extra-long4";
export type LegacyEasing =
  | "standard" | "standard-decelerate" | "standard-accelerate"
  | "emphasized" | "emphasized-decelerate" | "emphasized-accelerate";

export type WindowClass = "medium" | "expanded" | "large" | "extra-large";
export type StateLayer = "hover" | "focus" | "pressed" | "dragged" | "disabled" | "disabled-container" | "scrim";

/**
 * Component measures in px, `--<component>-<name>`, from the component token
 * tables (md.comp.*, web) and, for switches, checkboxes, radios, text fields,
 * cards and tooltips, material-web's token files (tokens/versions/v0_192).
 */
export type ComponentTokens = Readonly<Record<string, Readonly<Record<string, number>>>>;

/** Timing of the endless indicators, from Compose's ProgressIndicator.kt and LoadingIndicator.kt. */
export interface IndicatorMotion {
  /** One wavelength per second, the wavy indicators' default speed. */
  readonly waveMs: number;
  /** An incoming call beats twice, then rests. */
  readonly beatMs: number;
  readonly linearCycleMs: number;
  /** Start and length in ms of each line's head and tail within the linear cycle. */
  readonly linearLines: Readonly<Record<"first-head" | "first-tail" | "second-head" | "second-tail", readonly [number, number]>>;
  readonly circularCycleMs: number;
  /** Shortest and longest arc of the indeterminate circle, as a fraction of the turn. */
  readonly circularArc: readonly [number, number];
  readonly circularTurns: number;
  readonly loadingMorphMs: number;
  readonly loadingMorphSpring: { readonly damping: number; readonly stiffness: number };
  readonly loadingTurnMs: number;
}

export interface FontFace {
  readonly family: string;
  /** Path relative to `src/styles/`, so Vite emits the file under our origin. */
  readonly file: string;
  readonly weight: string;
  readonly unicodeRange: string;
}

export interface TokenSource {
  readonly shape: Readonly<Record<ShapeName, number>>;
  /** Spacing steps in px; `--s-<px>`. */
  readonly space: readonly number[];
  readonly type: Readonly<Record<TypeRole, TypeStyle>>;
  readonly font: { readonly plain: string; readonly faces: readonly FontFace[] };
  readonly state: Readonly<Record<StateLayer, number>>;
  readonly target: { readonly min: number };
  /** Stacking order of whole-window layers; `--layer-<name>`. */
  readonly layer: { readonly modal: number; readonly popover: number };
  readonly components: ComponentTokens;
  /**
   * Avatar colours without a picture: hue and chroma of a tonal palette per
   * accent; the container is tone 90 (light) or 30 (dark), the initials
   * tone 10 or 90, as Material builds a container pair.
   */
  readonly avatar: Readonly<Record<string, readonly [hue: number, chroma: number]>>;
  readonly motion: {
    readonly springs: Readonly<Record<MotionScheme, Readonly<Record<SpringName, Spring>>>>;
    readonly duration: Readonly<Record<LegacyDuration, number>>;
    readonly easing: Readonly<Record<LegacyEasing, CubicBezier>>;
    readonly indicator: IndicatorMotion;
    /** Timings of the profile (owner-approved film): the status tab, its sheet, the pile. */
    readonly profile: Readonly<Record<"tab" | "tab-delay" | "unroll" | "give-way" | "join" | "move" | "part" | "marquee-delay", number>>;
  };
  /** Lower bound of each window size class in px (compact is below `medium`). */
  readonly window: Readonly<Record<WindowClass, number>>;
  /**
   * QxChat's motion character, taken from the owner's site. The springs keep
   * Material's damping and stiffness; only how long a CSS transition lasts
   * differs from the official tables.
   */
  readonly identity: {
    /**
     * A spring's CSS duration ends once it stays within this fraction of its
     * target. The official web durations run on for another 100 to 350 ms
     * at under 0.3 % from the target, which reads as lag.
     */
    readonly settleTolerance: number;
  };
}

const curve = (x1: number, y1: number, x2: number, y2: number): CubicBezier => ({ x1, y1, x2, y2 });
const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function springsOf(set: Readonly<Record<string, { readonly damping: number; readonly stiffness: number }>>): Record<SpringName, Spring> {
  const out = {} as Record<SpringName, Spring>;
  for (const [name, spring] of Object.entries(set)) out[kebab(name) as SpringName] = { damping: spring.damping, stiffness: spring.stiffness };
  return out;
}

function typeOf(): Record<TypeRole, TypeStyle> {
  const out = {} as Record<TypeRole, TypeStyle>;
  const emphasized: Readonly<Record<string, number>> = typography.emphasizedWeight;
  for (const [name, [size, lineHeight, tracking, weight]] of Object.entries(typography.scale)) {
    const family = name.replace(/(Large|Medium|Small)$/, "");
    out[kebab(name) as TypeRole] = { size: size ?? 0, lineHeight: lineHeight ?? 0, tracking: tracking ?? 0, weight: weight ?? 0, emphasizedWeight: emphasized[family] ?? weight ?? 0 };
  }
  return out;
}

function shapeOf(): Record<ShapeName, number> {
  const out = {} as Record<ShapeName, number>;
  for (const [name, radius] of Object.entries(shapeJson)) if (typeof radius === "number" && name !== "full") out[kebab(name) as ShapeName] = radius;
  return out;
}

// unicode-range values copied from @fontsource-variable/sn-pro 5.3.0 (the
// Google Fonts subsets).
const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";
const CYRILLIC = "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116";
const SN_PRO = "../../node_modules/@fontsource-variable/sn-pro/files/sn-pro";

export const tokenSource = {
  shape: shapeOf(),
  space: spacing,
  type: typeOf(),
  font: {
    plain: '"SN Pro", sans-serif',
    faces: [
      { family: "SN Pro", file: `${SN_PRO}-latin-wght-normal.woff2`, weight: "200 900", unicodeRange: LATIN },
      { family: "SN Pro", file: `${SN_PRO}-latin-ext-wght-normal.woff2`, weight: "200 900", unicodeRange: LATIN_EXT },
      { family: "SN Pro", file: `${SN_PRO}-cyrillic-wght-normal.woff2`, weight: "200 900", unicodeRange: CYRILLIC },
    ],
  },
  state: { "hover": 0.08, "focus": 0.1, "pressed": 0.1, "dragged": 0.16, "disabled": 0.38, "disabled-container": 0.1, "scrim": 0.32 },
  target: { min: 48 },
  // The old screens' --z-dialog and --z-select: a sheet sits above the
  // screens and below the update screen and toasts; a pop-up list sits above
  // the sheet that holds it.
  layer: { modal: 500, popover: 9999998 },
  components: {
    focus: { width: 3, offset: 2 },
    button: {
      "height-xs": 32, "height-s": 40, "height-m": 56, "height-l": 96, "height-xl": 136,
      "icon-xs": 20, "icon-s": 20, "icon-m": 24, "icon-l": 32, "icon-xl": 40,
      "pad-xs": 12, "pad-s": 16, "pad-m": 24, "pad-l": 48, "pad-xl": 64,
      "gap-xs": 4, "gap-s": 8, "gap-m": 8, "gap-l": 12, "gap-xl": 16,
      "outline-xs": 1, "outline-s": 1, "outline-m": 1, "outline-l": 2, "outline-xl": 3,
    },
    "icon-button": {
      "narrow-xs": 4, "narrow-s": 4, "narrow-m": 12, "narrow-l": 16, "narrow-xl": 32,
      "pad-xs": 6, "pad-s": 8, "pad-m": 16, "pad-l": 32, "pad-xl": 48,
      "wide-xs": 10, "wide-s": 14, "wide-m": 24, "wide-l": 48, "wide-xl": 72,
      "icon-xs": 20, "icon-s": 24, "icon-m": 24, "icon-l": 32, "icon-xl": 40,
    },
    "button-group": { "gap-xs": 18, "gap-s": 12, "gap-m": 8, "gap-l": 8, "gap-xl": 8, "connected-gap": 2 },
    "split-button": {
      "lead-s": 16, "lead-end-s": 12, "lead-m": 24, "lead-end-m": 24, "lead-l": 48, "lead-end-l": 48,
      "trail-s": 13, "trail-m": 15, "trail-l": 29, "icon-s": 22, "icon-m": 26, "icon-l": 38,
    },
    fab: {
      "size": 56, "size-m": 80, "size-l": 96, "icon": 24, "icon-m": 28, "icon-l": 36,
      "pad": 16, "pad-m": 26, "pad-l": 28, "gap": 8, "gap-m": 12, "gap-l": 16,
    },
    chip: { "height": 32, "icon": 18, "avatar": 24, "pad": 16, "pad-icon": 8, "gap": 8 },
    list: { "one-line": 56, "two-line": 72, "three-line": 88, "avatar": 40, "icon": 24, "pad": 16, "gap": 16, "pad-block": 10, "segmented-gap": 2, "lead": 40, "lead-icon": 22 },
    // The expressive menu item is 44 high; 48 keeps the touch target.
    menu: { "item": 48, "pad": 16, "gap": 12, "icon": 20, "group-pad": 2, "min": 112, "max": 280 },
    "nav-bar": { "height": 64, "indicator-width": 56, "indicator-height": 32, "horizontal-height": 40, "horizontal-pad": 16, "icon": 24, "gap": 4 },
    "nav-rail": { "width": 96, "expanded-min": 220, "expanded-max": 360, "top": 12, "item": 64, "indicator-width": 56, "indicator-height": 32, "expanded-indicator": 56, "gap": 4, "expanded-gap": 8 },
    "app-bar": { "small": 64, "medium": 112, "medium-subtitle": 136, "large": 120, "large-subtitle": 152, "edge": 4 },
    snackbar: { "height": 48, "two-lines": 68, "pad": 16 },
    progress: {
      "thickness": 4, "gap": 4, "stop": 4, "amplitude": 3, "wavelength": 40, "indeterminate-wavelength": 20,
      "wave-height": 10, "circular": 40, "circular-wave": 48, "circular-amplitude": 1.6, "circular-wavelength": 15,
    },
    loading: { container: 48, shape: 38 },
    switch: { "width": 52, "height": 32, "outline": 2, "handle": 16, "handle-on": 24, "handle-pressed": 28, "icon": 16, "state": 40 },
    checkbox: { box: 18, corner: 2, outline: 2, state: 40 },
    radio: { icon: 20, dot: 10, outline: 2, state: 40 },
    // One-of-N controls (radio list aside): connected choice group, slider with stops, accent swatches.
    choice: { "height": 48, "icon": 20 },
    slider: { "height": 48, "track": 16, "handle": 4, "handle-height": 44, "handle-gap": 6, "stop": 4, "inset": 4 },
    swatch: { "size": 48, "icon": 22, "ring": 2, "ring-gap": 4 },
    "selectable-card": { "pad": 20, "badge": 24, "badge-icon": 16, "outline": 2 },
    toolbar: { "height": 64, "pad": 8, "gap": 4 },
    "text-field": { "height": 56, "indicator": 1, "indicator-focus": 2, "pad": 16, "icon": 24, "pad-icon": 12, "support": 4 },
    card: { pad: 16, outline: 1 },
    tooltip: { "height": 24, "pad": 8, "max": 200, "rich-pad": 12 },
    badge: { "small": 6, "large": 16, "pad": 4 },
    // Full-screen gates (sign-in, lock, recovery, refusals): card widths from medium windows up, and the width of the two-pane layout.
    gate: { "narrow": 480, "card": 560, "wide": 720, "split": 1040, "icon": 56, "logo": 40 },
    // Arrival and unlock: the logo at the top of a page and on the welcome page, the column, the fields, the cube, the picture, the invitation card.
    arrival: {
      "top": 52, "logo": 36, "logo-wide": 44, "mark": 98, "mark-wide": 154, "narrow": 480, "column": 880, "lock": 500, "wide": 1078, "pair": 620,
      "field": 80, "field-wide": 112, "area": 176, "area-wide": 216, "tile": 72, "cube": 176, "cube-wide": 480, "start": 286, "start-wide": 510,
      "photo": 280, "photo-wide": 360, "word": 46, "word-wide": 60,
    },
    // Chat: list pane of the list-detail layout (wider from 1600 px), the info pane, the composer's tallest growth, the emoji panel,
    // the search pill, unread counters, the composer's 52 controls, the profile popover.
    chat: {
      "list": 392, "info": 360, "composer-max": 160,
      "search": 56, "counter": 20, "control": 52, "header": 72, "media": 224, "profile": 360, "tick": 16,
    },
    dialog: { "min": 280, "max": 560, "pad": 24, "gap": 16, "actions-gap": 8 },
    // Sheet drag thresholds come from Compose's BottomSheetDefaults: 56 px
    // past a stop, or a fling of 125 px/s, moves the sheet to the next stop.
    sheet: { "max": 640, "handle-width": 32, "handle-height": 4, "handle-pad": 22, "top": 48, "threshold": 56, "fling": 125 },
    avatar: { "size-s": 32, "size-m": 40, "size-row": 48, "size-l": 56, "size-xl": 96 },
  },
  avatar: {
    amber: [70, 40], blue: [255, 40], green: [145, 36], olive: [105, 32],
    rose: [15, 40], slate: [230, 12], teal: [190, 32], copper: [45, 40],
  },
  motion: {
    springs: { expressive: springsOf(motionJson.springs.expressive), standard: springsOf(motionJson.springs.standard) },
    duration: {
      short1: 50, short2: 100, short3: 150, short4: 200,
      medium1: 250, medium2: 300, medium3: 350, medium4: 400,
      long1: 450, long2: 500, long3: 550, long4: 600,
      "extra-long1": 700, "extra-long2": 800, "extra-long3": 900, "extra-long4": 1000,
    },
    easing: {
      "standard": curve(0.2, 0, 0, 1),
      "standard-decelerate": curve(0, 0, 0, 1),
      "standard-accelerate": curve(0.3, 0, 1, 1),
      "emphasized": curve(0.2, 0, 0, 1),
      "emphasized-decelerate": curve(0.05, 0.7, 0.1, 1),
      "emphasized-accelerate": curve(0.3, 0, 0.8, 0.15),
    },
    indicator: {
      waveMs: 1000,
      beatMs: 1600,
      linearCycleMs: 1750,
      linearLines: { "first-head": [0, 1000], "first-tail": [250, 1000], "second-head": [650, 850], "second-tail": [900, 850] },
      circularCycleMs: 6000,
      circularArc: [0.1, 0.87],
      circularTurns: 3,
      loadingMorphMs: 650,
      loadingMorphSpring: { damping: 0.6, stiffness: 200 },
      loadingTurnMs: 4666,
    },
    profile: { "tab": 560, "tab-delay": 160, "unroll": 420, "give-way": 520, "join": 620, "move": 460, "part": 340, "marquee-delay": 1100 },
  },
  window: { medium: windowJson.medium, expanded: windowJson.expanded, large: windowJson.large, "extra-large": windowJson.extraLarge },
  identity: {
    settleTolerance: 0.002,
  },
} satisfies TokenSource;

/**
 * Range checks the type system cannot express. Returns one message per
 * problem; the generator refuses to write tokens while any is left.
 */
export function tokenProblems(source: TokenSource): string[] {
  const problems: string[] = [];
  for (const [name, radius] of Object.entries(source.shape)) if (radius < 0) problems.push(`shape ${name} is negative`);
  for (const [scheme, springs] of Object.entries(source.motion.springs)) {
    for (const [name, spring] of Object.entries(springs)) {
      if (!(spring.damping > 0 && spring.damping <= 1)) problems.push(`${scheme} ${name} damping ${spring.damping} outside (0, 1]`);
      if (spring.stiffness <= 0) problems.push(`${scheme} ${name} stiffness must be positive`);
      if (name.endsWith("-effects") && spring.damping !== 1) problems.push(`${scheme} ${name}: an effects spring must not overshoot`);
    }
  }
  for (const name of ["fast-effects", "default-effects", "slow-effects"] as const) {
    if (JSON.stringify(source.motion.springs.expressive[name]) !== JSON.stringify(source.motion.springs.standard[name])) {
      problems.push(`${name} differs between schemes, but tokens.css holds one property for it`);
    }
  }
  const tolerance = source.identity.settleTolerance;
  if (!(tolerance > 0 && tolerance <= 0.005)) problems.push(`identity settle tolerance ${tolerance} outside (0, 0.005]`);
  for (const [name, style] of Object.entries(source.type)) {
    if (style.emphasizedWeight <= style.weight) problems.push(`${name}: the emphasised weight must be heavier`);
  }
  for (const [component, sizes] of Object.entries(source.components)) {
    for (const [name, px] of Object.entries(sizes)) if (!(px >= 0)) problems.push(`${component} ${name} must be a size in px`);
  }
  const steps = source.space;
  for (let i = 1; i < steps.length; i++) if ((steps[i] ?? 0) <= (steps[i - 1] ?? 0)) problems.push("space steps must increase");
  return problems;
}
