/**
 * A full colour scheme from any seed colour, built like tokens.json's:
 * TonalSpot roles on
 * QxChat's own palettes, so no role of a custom theme lands in the violet
 * band. Loaded only when someone picks a custom colour.
 */
import { argbFromHex, Blend, DynamicScheme, Hct, hexFromArgb, MaterialDynamicColors, TonalPalette, Variant } from "@material/material-color-utilities";
import type { DynamicColor } from "@material/material-color-utilities";
import { COLOR_ROLES } from "@/design/tokens";

const VIOLET: readonly [number, number] = [265, 335];
const inViolet = (hue: number) => hue >= VIOLET[0] && hue <= VIOLET[1];
const LEVELS = { standard: 0, medium: 0.5, high: 1 } as const;
/** Success and warning at M3's container tones: [colour, on, container, on-container]. */
const SEMANTIC = { success: "#1e8e3e", warning: "#e37400" } as const;
const TONES = {
  light: { standard: [40, 100, 90, 30], medium: [30, 100, 85, 15], high: [20, 100, 70, 0] },
  dark: { standard: [80, 20, 30, 90], medium: [85, 10, 25, 100], high: [90, 0, 20, 100] },
} as const;

const roles = (c: MaterialDynamicColors): [string, DynamicColor][] => [
    ["primary", c.primary()],
    ["on-primary", c.onPrimary()],
    ["primary-container", c.primaryContainer()],
    ["on-primary-container", c.onPrimaryContainer()],
    ["secondary", c.secondary()],
    ["on-secondary", c.onSecondary()],
    ["secondary-container", c.secondaryContainer()],
    ["on-secondary-container", c.onSecondaryContainer()],
    ["tertiary", c.tertiary()],
    ["on-tertiary", c.onTertiary()],
    ["tertiary-container", c.tertiaryContainer()],
    ["on-tertiary-container", c.onTertiaryContainer()],
    ["error", c.error()],
    ["on-error", c.onError()],
    ["error-container", c.errorContainer()],
    ["on-error-container", c.onErrorContainer()],
    ["surface", c.surface()],
    ["surface-dim", c.surfaceDim()],
    ["surface-bright", c.surfaceBright()],
    ["on-surface", c.onSurface()],
    ["on-surface-variant", c.onSurfaceVariant()],
    ["surface-container-lowest", c.surfaceContainerLowest()],
    ["surface-container-low", c.surfaceContainerLow()],
    ["surface-container", c.surfaceContainer()],
    ["surface-container-high", c.surfaceContainerHigh()],
    ["surface-container-highest", c.surfaceContainerHighest()],
    ["outline", c.outline()],
    ["outline-variant", c.outlineVariant()],
    ["inverse-surface", c.inverseSurface()],
    ["inverse-on-surface", c.inverseOnSurface()],
    ["inverse-primary", c.inversePrimary()],
    ["scrim", c.scrim()],
    ["shadow", c.shadow()],
];

/** Role values in COLOR_ROLES order; the seed itself is never used as a text colour. */
export function customScheme(seed: string, dark: boolean, level: keyof typeof LEVELS): string[] {
  const hct = Hct.fromInt(argbFromHex(seed));
  let tertiaryHue = (hct.hue + 180) % 360;
  if (inViolet(tertiaryHue)) tertiaryHue = tertiaryHue - VIOLET[0] < VIOLET[1] - tertiaryHue ? VIOLET[0] - 10 : (VIOLET[1] + 10) % 360;
  // A violet seed keeps its lightness but leaves the band too.
  const hue = inViolet(hct.hue) ? (hct.hue - VIOLET[0] < VIOLET[1] - hct.hue ? VIOLET[0] - 10 : VIOLET[1] + 10) : hct.hue;
  const scheme = new DynamicScheme({
    sourceColorHct: hct,
    variant: Variant.TONAL_SPOT,
    contrastLevel: LEVELS[level],
    isDark: dark,
    specVersion: "2025",
    primaryPalette: TonalPalette.fromHueAndChroma(hue, Math.min(hct.chroma, 48)),
    secondaryPalette: TonalPalette.fromHueAndChroma(hue, 8),
    tertiaryPalette: TonalPalette.fromHueAndChroma(tertiaryHue, 22),
  });
  const out = new Map(roles(new MaterialDynamicColors()).map(([role, color]) => [role, hexFromArgb(color.getArgb(scheme))]));
  for (const [name, hex] of Object.entries(SEMANTIC)) {
    const palette = TonalPalette.fromInt(Blend.harmonize(argbFromHex(hex), argbFromHex(seed)));
    const [a, onA, c, onC] = TONES[dark ? "dark" : "light"][level];
    out.set(name, hexFromArgb(palette.tone(a)));
    out.set(`on-${name}`, hexFromArgb(palette.tone(onA)));
    out.set(`${name}-container`, hexFromArgb(palette.tone(c)));
    out.set(`on-${name}-container`, hexFromArgb(palette.tone(onC)));
  }
  return COLOR_ROLES.map((role) => out.get(role) ?? "");
}
