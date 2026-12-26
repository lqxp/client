import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { Hct, argbFromHex } from "@material/material-color-utilities";
import { avatarColors, contrastFailures, generateAccentsTs, generateTokensCss, palette, pruneUnusedProperties, springDurationMs } from "./generate";
import { linearEasing, settleTime, springState, springStops, stopsError } from "./spring";
import { COLOR_ROLES, tokenProblems, tokenSource } from "./tokens";
import type { ColorRole, Spring, TokenSource } from "./tokens";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");

describe("spring solver", () => {
  test("settle times match the damped oscillator computed for the plan", () => {
    // Settle within 0.1 % (numerical integration, dt 0.1 ms).
    const expected: [number, number, number][] = [
      [0.6, 800, 359], [0.8, 380, 434], [0.8, 200, 599],
      [0.9, 1400, 222], [0.9, 700, 315], [0.9, 300, 482],
      [1, 3800, 151], [1, 1600, 232], [1, 800, 327],
    ];
    for (const [damping, stiffness, ms] of expected) {
      expect(Math.abs(settleTime({ damping, stiffness }) * 1000 - ms)).toBeLessThan(3);
    }
  });

  test("expressive fast spatial overshoots by 9.45 %, effects never overshoot", () => {
    let peak = 0;
    for (let t = 0; t < 1; t += 0.0001) peak = Math.max(peak, springState({ damping: 0.6, stiffness: 800 }, t).x);
    expect(Math.abs(peak - 1.0945)).toBeLessThan(0.0005);
    for (const spring of Object.values(tokenSource.motion.springs.standard).filter((s) => s.damping === 1)) {
      for (let t = 0; t < 1; t += 0.001) expect(springState(spring, t).x).toBeLessThanOrEqual(1);
    }
  });

  test("velocity is the derivative of position, from a moving start too", () => {
    const spring = { damping: 0.8, stiffness: 380 };
    for (const [x0, v0] of [[0, 0], [0.4, 6], [1.2, -3]] as const) {
      for (const t of [0.01, 0.1, 0.3]) {
        const h = 1e-6;
        const slope = (springState(spring, t + h, x0, v0).x - springState(spring, t - h, x0, v0).x) / (2 * h);
        expect(Math.abs(slope - springState(spring, t, x0, v0).v)).toBeLessThan(1e-4);
      }
      expect(springState(spring, 0, x0, v0).x).toBeCloseTo(x0, 9);
      expect(springState(spring, 0, x0, v0).v).toBeCloseTo(v0, 9);
    }
  });

  test("identity durations: each spring ends at its 0.2 % settle time", () => {
    const ms = (scheme: "expressive" | "standard", name: keyof typeof tokenSource.motion.springs.expressive) =>
      springDurationMs(tokenSource.motion.springs[scheme][name], tokenSource);
    const measured = {
      expressive: [ms("expressive", "fast-spatial"), ms("expressive", "default-spatial"), ms("expressive", "slow-spatial")],
      standard: [ms("standard", "fast-spatial"), ms("standard", "default-spatial"), ms("standard", "slow-spatial")],
      effects: [ms("expressive", "fast-effects"), ms("expressive", "default-effects"), ms("expressive", "slow-effects")],
    };
    expect(measured).toEqual({ expressive: [348, 412, 567], standard: [156, 220, 335], effects: [138, 212, 300] });
  });

  test("every linear() stays within 0.5 % of the spring over its duration, in under 40 stops", () => {
    const springs: Spring[] = [...Object.values(tokenSource.motion.springs.expressive), ...Object.values(tokenSource.motion.springs.standard)];
    for (const spring of springs) {
      const ms = springDurationMs(spring, tokenSource);
      const stops = springStops(spring, ms);
      expect(stops.length).toBeLessThan(40);
      expect(stopsError(spring, ms, stops)).toBeLessThan(0.005);
      expect(stops[0]).toEqual({ progress: 0, value: 0 });
      expect(stops[stops.length - 1]).toEqual({ progress: 1, value: 1 });
    }
  });

  test("linear() text is what CSS expects", () => {
    expect(linearEasing([{ progress: 0, value: 0 }, { progress: 0.25, value: 0.5 }, { progress: 1, value: 1 }])).toBe("linear(0, 0.5 25%, 1)");
  });
});

/** WCAG 2.x contrast ratio between two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const argb = argbFromHex(hex);
    const channel = (shift: number) => {
      const c = ((argb >> shift) & 0xff) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe("colour roles from the seed", () => {
  const textPairs: [ColorRole, ColorRole][] = [
    ["on-primary", "primary"], ["on-primary-container", "primary-container"],
    ["on-secondary", "secondary"], ["on-secondary-container", "secondary-container"],
    ["on-tertiary", "tertiary"], ["on-tertiary-container", "tertiary-container"],
    ["on-error", "error"], ["on-error-container", "error-container"],
    ["on-surface", "surface"], ["on-surface-variant", "surface"],
    ["on-surface", "surface-container-highest"], ["on-surface-variant", "surface-container-highest"],
    ["inverse-on-surface", "inverse-surface"], ["primary", "surface"],
  ];
  const uiPairs: [ColorRole, ColorRole][] = [["outline", "surface"], ["primary", "surface-container-highest"]];

  test("every accent, theme and contrast level meets its target (the build refuses otherwise)", () => {
    expect(contrastFailures()).toEqual([]);
    for (const dark of [false, true]) {
      for (const level of ["standard", "medium", "high"] as const) {
        const p = palette(dark, level);
        expect(textPairs.filter(([fg, bg]) => contrast(p[fg], p[bg]) < 4.5)).toEqual([]);
        expect(uiPairs.filter(([fg, bg]) => contrast(p[fg], p[bg]) < 3)).toEqual([]);
      }
    }
  });

  test("high contrast reaches 7:1 for body text", () => {
    for (const dark of [false, true]) {
      const p = palette(dark, "high");
      expect(contrast(p["on-surface"], p["surface"])).toBeGreaterThanOrEqual(7);
      expect(contrast(p["on-primary-container"], p["primary-container"])).toBeGreaterThanOrEqual(7);
    }
  });

  test("avatar initials reach 4.5:1 on their container in both themes", () => {
    expect(Object.entries(avatarColors(tokenSource)).filter(([, c]) => contrast(c.on, c.container) < 4.5)).toEqual([]);
    expect(Object.keys(tokenSource.avatar).sort()).toEqual(["amber", "blue", "copper", "green", "olive", "rose", "slate", "teal"]);
  });

  test("the primary role keeps the seed's hue", () => {
    const seedHue = Hct.fromInt(argbFromHex("#2090ea")).hue;
    for (const dark of [false, true]) {
      const hue = Hct.fromInt(argbFromHex(palette(dark, "standard").primary)).hue;
      expect(Math.abs(hue - seedHue)).toBeLessThan(5);
    }
  });

  test("tokens.css declares every role in both themes; medium and high contrast come from the accent table", () => {
    const css = generateTokensCss(tokenSource);
    for (const role of COLOR_ROLES) expect(css.split(`--c-${role}:`).length - 1).toBe(2);
    const table = generateAccentsTs();
    for (const key of ["light-medium", "light-high", "dark-medium", "dark-high"]) expect(table).toContain(`"${key}"`);
    expect(table).toContain('"blue":{"light-medium"');
  });
});

describe("token source", () => {
  test("the committed tokens.css is generated from the source", () => {
    const generated = ["styles/tokens.css", "styles/shapes.css", "ui/motion/indicators.generated.css", "design/accents.generated.ts"];
    const expected = pruneUnusedProperties(generateTokensCss(tokenSource), path.join(ROOT, "src"), generated);
    expect(fs.readFileSync(path.join(ROOT, "src", "styles", "tokens.css"), "utf8")).toBe(expected);
  });

  test("out-of-range values are refused", () => {
    const broken: TokenSource = {
      ...tokenSource,
      shape: { ...tokenSource.shape, small: -2 },
      space: [0, 4, 4],
      components: { ...tokenSource.components, chip: { height: -32 } },
      motion: {
        ...tokenSource.motion,
        springs: {
          ...tokenSource.motion.springs,
          standard: { ...tokenSource.motion.springs.standard, "fast-spatial": { ...tokenSource.motion.springs.standard["fast-spatial"], damping: 1.2 } },
          expressive: { ...tokenSource.motion.springs.expressive, "fast-effects": { ...tokenSource.motion.springs.expressive["fast-effects"], damping: 0.7 } },
        },
      },
    };
    expect(tokenProblems(tokenSource)).toEqual([]);
    expect(tokenProblems(broken)).toEqual([
      "shape small is negative",
      "expressive fast-effects: an effects spring must not overshoot",
      "standard fast-spatial damping 1.2 outside (0, 1]",
      "fast-effects differs between schemes, but tokens.css holds one property for it",
      "chip height must be a size in px",
      "space steps must increase",
    ]);
    expect(() => generateTokensCss(broken)).toThrow("token source rejected");
  });
});
