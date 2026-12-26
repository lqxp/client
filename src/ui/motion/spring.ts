/**
 * Spring animations driven from script (gestures, retargeting), on the Web
 * Animations API. A new target interrupts the running animation of the same
 * property and starts from its current position and velocity, so a
 * retargeted element never jumps.
 */
import { settleTime, springState, springStops } from "@/design/spring";
import { tokenSource } from "@/design/tokens";
import type { MotionScheme, Spring } from "@/design/tokens";

export type SpatialSpring = "fast-spatial" | "default-spatial" | "slow-spatial";
export type EffectsSpring = "fast-effects" | "default-effects" | "slow-effects";

/** translateX and translateY both drive the CSS `translate` property: one at a time. */
export type SpatialProperty = "translateX" | "translateY" | "scale";

export type SpringTarget =
  | { readonly property: SpatialProperty; readonly to: number; readonly spring: SpatialSpring; readonly scheme?: MotionScheme }
  | { readonly property: "opacity"; readonly to: number; readonly spring: EffectsSpring };

interface Running {
  readonly animation: Animation;
  readonly property: SpringTarget["property"];
  readonly from: number;
  readonly to: number;
  readonly spring: Spring;
  readonly v0: number;
  readonly startedAt: number;
}

export interface SpringPlan {
  readonly durationMs: number;
  readonly keyframes: readonly { readonly offset: number; readonly value: number }[];
}

const MAX_DURATION_MS = 1500;

/**
 * Keyframes from `from` to `to` for a spring that starts with `velocity`
 * (units per second). Pure, so the retargeting maths is testable without a DOM.
 */
export function planSpring(spring: Spring, from: number, to: number, velocity = 0): SpringPlan {
  const distance = to - from;
  if (distance === 0) return { durationMs: 0, keyframes: [{ offset: 0, value: to }, { offset: 1, value: to }] };
  const v0 = velocity / distance;
  const durationMs = Math.min(MAX_DURATION_MS, Math.max(1, settleTime(spring, tokenSource.identity.settleTolerance, 0, v0) * 1000));
  const keyframes = springStops(spring, durationMs, 0.0025, 0, v0).map((s) => ({ offset: s.progress, value: from + s.value * distance }));
  return { durationMs, keyframes };
}

/** Position and velocity of a running animation `elapsedMs` after it started. */
export function sampleRunning(r: Pick<Running, "from" | "to" | "spring" | "v0">, elapsedMs: number): { value: number; velocity: number } {
  const { x, v } = springState(r.spring, elapsedMs / 1000, 0, r.v0);
  return { value: r.from + x * (r.to - r.from), velocity: v * (r.to - r.from) };
}

function cssKeyframe(property: SpringTarget["property"], value: number): Keyframe {
  switch (property) {
    case "translateX":
      return { translate: `${value}px 0` };
    case "translateY":
      return { translate: `0 ${value}px` };
    case "scale":
      return { scale: String(value) };
    case "opacity":
      return { opacity: String(value) };
  }
}

/** The value `el` shows now for `property`, or undefined when it cannot be read. */
function renderedValue(el: HTMLElement, property: SpringTarget["property"]): number | undefined {
  const style = getComputedStyle(el);
  const raw =
    property === "translateX" ? style.translate.split(" ")[0]
    : property === "translateY" ? (style.translate === "none" ? "0" : style.translate.split(" ")[1] ?? "0")
    : property === "scale" ? (style.scale === "none" ? "1" : style.scale.split(" ")[0])
    : style.opacity;
  const value = raw === "none" ? 0 : Number.parseFloat(raw ?? "");
  return Number.isFinite(value) ? value : undefined;
}

const cssProperty = (p: SpringTarget["property"]) => (p === "translateX" || p === "translateY" ? "translate" : p);

const running = new WeakMap<Element, Map<string, Running>>();

export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function springOf(target: SpringTarget): Spring {
  return target.property === "opacity"
    ? tokenSource.motion.springs.standard[target.spring]
    : tokenSource.motion.springs[target.scheme ?? "expressive"][target.spring];
}

function elapsedMs(r: Running): number {
  // The animation's own clock: it starts on the frame the animation began,
  // not when springTo() was called.
  const t = r.animation.currentTime;
  return typeof t === "number" ? t : performance.now() - r.startedAt;
}

/**
 * Animates `el` to `target.to` (px for translations, a factor for scale and
 * opacity). `from` and `velocity` (units per second, e.g. a finger's speed
 * on release) are only read when nothing is running on that property.
 * Under reduced motion, spatial changes land at once; opacity still fades.
 */
export function springTo(el: HTMLElement, target: SpringTarget, from: number, velocity = 0): Animation {
  const spring = springOf(target);
  const key = cssProperty(target.property);
  const perElement = running.get(el) ?? new Map<string, Running>();
  running.set(el, perElement);

  let start = from;
  const previous = perElement.get(key);
  if (previous && previous.property === target.property) {
    const now = sampleRunning(previous, elapsedMs(previous));
    // The keyframes sample the spring linearly, so near the end the frame on
    // screen can be a pixel off the curve: start from the frame.
    start = renderedValue(el, target.property) ?? now.value;
    velocity = now.velocity;
  }
  previous?.animation.cancel();

  const instant = target.property !== "opacity" && reducedMotion();
  const plan = instant ? planSpring(spring, target.to, target.to) : planSpring(spring, start, target.to, velocity);
  const animation = el.animate(
    plan.keyframes.map((k) => ({ ...cssKeyframe(target.property, k.value), offset: k.offset })),
    { duration: plan.durationMs, fill: "forwards", easing: "linear" },
  );
  const record: Running = {
    animation,
    property: target.property,
    from: start,
    to: target.to,
    spring,
    v0: target.to === start ? 0 : velocity / (target.to - start),
    startedAt: performance.now(),
  };
  perElement.set(key, record);
  animation.addEventListener("finish", () => {
    if (perElement.get(key) !== record) return;
    // Keep the end value once the animation is gone. Written directly, not
    // through commitStyles(), which throws in Firefox when the element is no
    // longer rendered (a sheet hidden with display: none as its spring ends).
    Object.assign(el.style, cssKeyframe(target.property, target.to));
    animation.cancel();
    perElement.delete(key);
  });
  return animation;
}

/**
 * Puts `el` at `value` at once, stopping any spring on that property: a
 * finger dragging a sheet. The next springTo() starts from `value`.
 */
export function jumpTo(el: HTMLElement, property: SpringTarget["property"], value: number): void {
  const key = cssProperty(property);
  running.get(el)?.get(key)?.animation.cancel();
  running.get(el)?.delete(key);
  Object.assign(el.style, cssKeyframe(property, value));
}

/** Stops any spring on `property` and drops the value springTo() or jumpTo() left. */
export function clearSpring(el: HTMLElement, property: SpringTarget["property"]): void {
  const key = cssProperty(property);
  running.get(el)?.get(key)?.animation.cancel();
  running.get(el)?.delete(key);
  el.style.removeProperty(key);
}

/** Block-size keyframes from `from` to `to` px on the standard default spatial spring (a field growing with its text). */
export function sizePlan(from: number, to: number): { durationMs: number; keyframes: { offset: number; blockSize: string }[] } {
  const plan = planSpring(tokenSource.motion.springs.standard["default-spatial"], from, to);
  return { durationMs: plan.durationMs, keyframes: plan.keyframes.map((k) => ({ offset: k.offset, blockSize: `${k.value}px` })) };
}

const sizing = new WeakMap<HTMLElement, Animation>();

/**
 * `el` sizes itself to its content (field-sizing: content) and just changed
 * size: it grows or shrinks from `from` px (its height before the change) to
 * its new natural height. Nothing is written to its style, so the content
 * keeps sizing it afterwards. Under reduced motion it changes at once.
 */
export function springSize(el: HTMLElement, from: number): void {
  sizing.get(el)?.cancel();
  sizing.delete(el);
  const to = el.getBoundingClientRect().height;
  if (Math.abs(to - from) < 0.5 || reducedMotion() || document.documentElement.dataset["motion"] === "off") return;
  const plan = sizePlan(from, to);
  const animation = el.animate(plan.keyframes, { duration: plan.durationMs, easing: "linear" });
  sizing.set(el, animation);
  animation.addEventListener("finish", () => sizing.delete(el));
}
