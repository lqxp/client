/**
 * Appearance settings of this device, applied to <html>: `data-theme`,
 * `data-contrast`, `data-motion`, `data-layout`, `data-density`,
 * the root font size (text size; type tokens are in rem), the
 * bubble corner radius and, for an accent other than the default, the colour
 * roles of that accent's scheme (a custom colour builds its scheme on the
 * device). Stored per device, never synced: it says nothing about the
 * account.
 */
import { reactive, ref, watchEffect } from "vue";
import { APP_STORAGE_PREFIX } from "@/bootstrap/storage";
import { COLOR_ROLES } from "@/design/tokens";

export const THEME_MODES = ["system", "light", "dark", "time"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const ACCENT_NAMES = ["blue", "graphite", "emerald", "rose", "amber", "custom"] as const;
export type AccentName = (typeof ACCENT_NAMES)[number];
export const CONTRAST_LEVELS = ["standard", "medium", "high"] as const;
export type ContrastLevel = (typeof CONTRAST_LEVELS)[number];
export const MESSAGE_LAYOUTS = ["bubbles", "lines"] as const;
export type MessageLayout = (typeof MESSAGE_LAYOUTS)[number];
export const MOTION_LEVELS = ["full", "reduced", "off"] as const;
export type MotionLevel = (typeof MOTION_LEVELS)[number];
export const DENSITIES = ["compact", "normal", "comfortable"] as const;
export type Density = (typeof DENSITIES)[number];
export const CORNERS = ["square", "small", "medium", "round"] as const;
export type Corners = (typeof CORNERS)[number];
export const WALLPAPERS = ["none", "dots", "grid", "image"] as const;
export type Wallpaper = (typeof WALLPAPERS)[number];
/** Text size stops in percent (85 to 200 %, WCAG 1.4.4). */
export const TEXT_SIZES = [85, 100, 115, 130, 150, 175, 200] as const;
/** Dim and blur of the chat wallpaper, in percent and pixels. */
export const DIM_STOPS = [0, 20, 40, 60] as const;
export const BLUR_STOPS = [0, 4, 8, 16] as const;

export interface Appearance {
  theme: ThemeMode;
  /** "By time": light from `lightFrom` to `darkFrom`, hours of the local day. */
  lightFrom: number;
  darkFrom: number;
  accent: AccentName;
  /** The seed of the custom accent, #rrggbb. */
  seed: string;
  contrast: ContrastLevel;
  pureBlack: boolean;
  textSize: number;
  motion: MotionLevel;
  layout: MessageLayout;
  corners: Corners;
  density: Density;
  wallpaper: Wallpaper;
  dim: number;
  blur: number;
  groupByRole: boolean;
}

const KEY = `${APP_STORAGE_PREFIX}appearance`;
export const APPEARANCE_DEFAULTS: Readonly<Appearance> = {
  theme: "system", lightFrom: 7, darkFrom: 19, accent: "blue", seed: "#2090ea", contrast: "standard", pureBlack: false,
  textSize: 100, motion: "full", layout: "bubbles", corners: "medium", density: "normal", wallpaper: "none", dim: 0, blur: 0,
  groupByRole: true,
};

/** Named starting points; each sets only the fields it lists. */
export const PRESETS = {
  classic: { accent: "blue", contrast: "standard", pureBlack: false, corners: "medium", density: "normal" },
  ink: { accent: "graphite", contrast: "medium", pureBlack: true, corners: "small", density: "compact" },
  moss: { accent: "emerald", contrast: "standard", pureBlack: false, corners: "round", density: "comfortable" },
  dusk: { accent: "amber", contrast: "standard", pureBlack: false, corners: "medium", density: "normal" },
} as const satisfies Record<string, Partial<Appearance>>;
export type PresetName = keyof typeof PRESETS;

const oneOf = <T extends string | number>(list: readonly T[], value: unknown, fallback: T): T => list.find((v) => v === value) ?? fallback;
const hour = (value: unknown, fallback: number) => (Number.isInteger(value) && Number(value) >= 0 && Number(value) < 24 ? Number(value) : fallback);
const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

/** Validates what storage holds; anything unknown falls back to the default. */
export function decodeAppearance(raw: unknown): Appearance {
  const o: Record<string, unknown> = typeof raw === "object" && raw !== null ? { ...raw } : {};
  const d = APPEARANCE_DEFAULTS;
  const seed = typeof o["seed"] === "string" && /^#[0-9a-f]{6}$/i.test(o["seed"]) ? o["seed"].toLowerCase() : d.seed;
  return {
    theme: oneOf(THEME_MODES, o["theme"], d.theme),
    lightFrom: hour(o["lightFrom"], d.lightFrom),
    darkFrom: hour(o["darkFrom"], d.darkFrom),
    accent: oneOf(ACCENT_NAMES, o["accent"], d.accent),
    seed,
    contrast: oneOf(CONTRAST_LEVELS, o["contrast"], d.contrast),
    pureBlack: flag(o["pureBlack"], d.pureBlack),
    textSize: oneOf<number>(TEXT_SIZES, o["textSize"], d.textSize),
    motion: oneOf(MOTION_LEVELS, o["motion"], d.motion),
    layout: oneOf(MESSAGE_LAYOUTS, o["layout"], d.layout),
    corners: oneOf(CORNERS, o["corners"], d.corners),
    density: oneOf(DENSITIES, o["density"], d.density),
    wallpaper: oneOf(WALLPAPERS, o["wallpaper"], d.wallpaper),
    dim: oneOf<number>(DIM_STOPS, o["dim"], d.dim),
    blur: oneOf<number>(BLUR_STOPS, o["blur"], d.blur),
    groupByRole: flag(o["groupByRole"], d.groupByRole),
  };
}

function stored(): Appearance {
  try {
    const text = localStorage.getItem(KEY);
    return text ? decodeAppearance(JSON.parse(text)) : { ...APPEARANCE_DEFAULTS };
  } catch {
    return { ...APPEARANCE_DEFAULTS };
  }
}

export const appearance = reactive<Appearance>(stored());

const WALLPAPER_KEY = `${APP_STORAGE_PREFIX}wallpaper`;
const storedImage = (): string => {
  try {
    const value = localStorage.getItem(WALLPAPER_KEY) ?? "";
    return value.startsWith("data:image/jpeg;base64,") ? value : "";
  } catch {
    return "";
  }
};
/** The chat wallpaper image, a JPEG data URL kept on this device only (never uploaded). */
export const wallpaperImage = ref(storedImage());

/** Scales the picked image down to 1280 px and keeps it as a JPEG on this device. */
export async function setWallpaperImage(file: Blob): Promise<void> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  wallpaperImage.value = canvas.toDataURL("image/jpeg", 0.8);
  try {
    localStorage.setItem(WALLPAPER_KEY, wallpaperImage.value);
  } catch {
    // too large for this browser's storage: kept for this session only
  }
  setAppearance({ wallpaper: "image" });
}

export function setAppearance(patch: Partial<Appearance>): void {
  Object.assign(appearance, decodeAppearance({ ...appearance, ...patch }));
  try {
    localStorage.setItem(KEY, JSON.stringify(appearance));
  } catch {
    // kept for this session only
  }
}

/** "By time": light between the two hours of the local day (the range may wrap past midnight). */
export function resolvedTheme(mode: ThemeMode, now = new Date(), from = appearance.lightFrom, to = appearance.darkFrom): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  if (mode === "time") {
    const h = now.getHours();
    const light = from <= to ? h >= from && h < to : h >= from || h < to;
    return light ? "light" : "dark";
  }
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** The operating system's "more contrast" raises standard to high. */
function resolvedContrast(level: ContrastLevel): ContrastLevel {
  if (level === "standard" && window.matchMedia?.("(prefers-contrast: more)").matches) return "high";
  return level;
}

type AccentTable = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
let accentTable: AccentTable | null = null;
type SchemeMaker = (seed: string, dark: boolean, level: ContrastLevel) => string[];
let schemeMaker: SchemeMaker | null = null;
/** True once a custom colour's scheme differs from its seed: the page says the tones were adjusted. */
export const seedAdjusted = ref(false);

/** Pure black dark (AMOLED): the surfaces go to black and near-black; text roles keep their contrast. */
const BLACK: Readonly<Record<string, string>> = {
  surface: "#000000", "surface-dim": "#000000", "surface-container-lowest": "#000000", "surface-container-low": "#08090a",
  "surface-container": "#101113", "surface-container-high": "#191a1c", "surface-container-highest": "#232426",
};

function blacken(root: HTMLElement): void {
  if (!appearance.pureBlack || root.dataset["theme"] !== "dark") return;
  for (const [role, value] of Object.entries(BLACK)) root.style.setProperty(`--c-${role}`, value);
}

/**
 * A theme, contrast or accent change repaints at once (`data-instant` turns
 * transitions off for two frames): otherwise every element starts a colour
 * transition, and the next change, often a frame later (the system theme
 * and contrast arrive one by one), cuts each of them mid-way.
 */
function instant(root: HTMLElement): void {
  root.dataset["instant"] = "";
  requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset["instant"]));
}

function paint(root: HTMLElement, values: readonly string[] | undefined): void {
  instant(root);
  if (values) COLOR_ROLES.forEach((role, i) => root.style.setProperty(`--c-${role}`, values[i] ?? ""));
  blacken(root);
}

function applyAccent(root: HTMLElement, a: Appearance, theme: "light" | "dark", contrast: ContrastLevel): void {
  if (a.accent === "blue" && contrast === "standard") {
    for (const role of COLOR_ROLES) root.style.removeProperty(`--c-${role}`);
    return blacken(root);
  }
  if (a.accent === "custom") {
    const make = (m: SchemeMaker) => {
      const values = m(a.seed, theme === "dark", contrast);
      seedAdjusted.value = values[0] !== a.seed;
      paint(root, values);
    };
    blacken(root);
    if (schemeMaker) return make(schemeMaker);
    // The colour library is loaded only once someone picks a custom colour.
    void import("@/design/customScheme").then((m) => {
      schemeMaker = m.customScheme;
      if (appearance.accent === "custom") make(schemeMaker);
    });
    return;
  }
  const key = `${theme}-${contrast}`;
  if (accentTable) return paint(root, accentTable[a.accent]?.[key]);
  // Loaded only once someone picks another accent.
  void import("@/design/accents.generated").then((m) => {
    accentTable = m.ACCENT_SCHEMES;
    if (appearance.accent === a.accent) paint(root, accentTable[a.accent]?.[key]);
  });
}

const flagAttr = (root: HTMLElement, name: string, value: string | null) => {
  if (value === null) delete root.dataset[name];
  else root.dataset[name] = value;
};

let look = "";

function apply(): void {
  const root = document.documentElement;
  const theme = resolvedTheme(appearance.theme);
  const contrast = resolvedContrast(appearance.contrast);
  const next = [theme, contrast, appearance.accent, appearance.seed, appearance.pureBlack].join(" ");
  if (look && next !== look) instant(root);
  look = next;
  root.dataset["theme"] = theme;
  flagAttr(root, "contrast", contrast === "standard" ? null : contrast);
  flagAttr(root, "motion", appearance.motion === "full" ? null : appearance.motion === "reduced" ? "calm" : "off");
  flagAttr(root, "density", appearance.density === "normal" ? null : appearance.density);
  flagAttr(root, "corners", appearance.corners === "medium" ? null : appearance.corners);
  flagAttr(root, "wallpaper", appearance.wallpaper === "none" || (appearance.wallpaper === "image" && !wallpaperImage.value) ? null : appearance.wallpaper);
  root.style.setProperty("--wall-dim", String(appearance.dim / 100));
  root.style.setProperty("--wall-blur", `${appearance.blur}px`);
  if (wallpaperImage.value) root.style.setProperty("--wall-image", `url("${wallpaperImage.value}")`);
  else root.style.removeProperty("--wall-image");
  root.dataset["layout"] = appearance.layout;
  root.style.setProperty("font-size", `${appearance.textSize}%`);
  applyAccent(root, appearance, theme, contrast);
}

export function installTheme(): void {
  watchEffect(apply);
  window.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change", apply);
  window.matchMedia?.("(prefers-contrast: more)").addEventListener?.("change", apply);
  // "By time" switches at the hour boundary.
  window.setInterval(() => {
    if (appearance.theme === "time") apply();
  }, 60_000);
}
