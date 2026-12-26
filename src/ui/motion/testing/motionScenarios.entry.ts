/** Browser entry of the motion scenarios (bundled by `motion.browser.test.ts`). */
import { installMotionSampler, type MotionSampler, type MotionViolation, type TraceRow } from "../../../../scripts/motion-sampler.mjs";
import { springTo } from "../spring";

declare global {
  interface Window {
    __qxpMotion?: MotionSampler;
    __motionScenario?: (name: ScenarioName) => Promise<ScenarioResult>;
  }
}

export type ScenarioName =
  | "spring-reference" | "spring-retarget" | "spring-retarget-late" | "spring-restart"
  | "state-reference" | "state-retarget"
  | "conflict-two" | "conflict-style" | "reduced-spring" | "reduced-long";

export interface ScenarioResult {
  rows: TraceRow[];
  /** Running animations on the subject right after the interruption. */
  runningAfter: number;
  final: string;
  violations: MotionViolation[];
}

// The generated duration, not the raw token: the identity layer may end a
// spring earlier than its official web duration. One frame at 60 Hz on top.
const FAST_EFFECTS_MS = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--m-fast-effects-duration"));
if (!(FAST_EFFECTS_MS > 0)) throw new Error("--m-fast-effects-duration missing");
installMotionSampler({ reducedLimitMs: FAST_EFFECTS_MS + 17 });

const sampler = (): MotionSampler => {
  if (!window.__qxpMotion) throw new Error("sampler missing");
  return window.__qxpMotion;
};
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function subject(className = ""): HTMLElement {
  document.getElementById("subject")?.remove();
  const el = document.createElement("div");
  el.id = "subject";
  el.className = `box ${className}`.trim();
  document.body.append(el);
  return el;
}

async function settled(el: HTMLElement): Promise<void> {
  for (let i = 0; i < 300 && el.getAnimations().some((a) => a.playState === "running"); i++) await wait(10);
}

const running = (el: HTMLElement) => el.getAnimations().filter((a) => a.playState === "running").length;

async function run(name: ScenarioName, prop: string, className: string, body: (el: HTMLElement) => Promise<number> | number): Promise<ScenarioResult> {
  const el = subject(className);
  const before = sampler().violations.length;
  sampler().setStep(name);
  // Two frames so the start values are in place before anything moves.
  await wait(40);
  sampler().startTrace(name, [{ selector: "#subject", prop }]);
  const runningAfter = await body(el);
  await settled(el);
  await wait(40);
  const rows = sampler().stopTrace(name);
  return { rows, runningAfter, final: getComputedStyle(el).getPropertyValue(prop), violations: sampler().violations.slice(before) };
}

const scenarios: Record<ScenarioName, () => Promise<ScenarioResult>> = {
  "spring-reference": () =>
    run("spring-reference", "translate", "", (el) => {
      springTo(el, { property: "translateX", to: 200, spring: "default-spatial" }, 0);
      return running(el);
    }),
  "spring-retarget": () =>
    run("spring-retarget", "translate", "", async (el) => {
      springTo(el, { property: "translateX", to: 200, spring: "default-spatial" }, 0);
      await wait(90);
      springTo(el, { property: "translateX", to: 40, spring: "default-spatial" }, 0);
      return running(el);
    }),
  // A sheet near the end of a long rise, moved again by a few pixels: the
  // keyframes are a linear sampling of the spring, so the new animation must
  // start from the rendered value, not the exact spring curve.
  "spring-retarget-late": () =>
    run("spring-retarget-late", "translate", "", async (el) => {
      springTo(el, { property: "translateY", to: 0, spring: "default-spatial" }, 600);
      await wait(200);
      for (const to of [3, 0, 2, 0, 1, 0]) {
        springTo(el, { property: "translateY", to, spring: "default-spatial" }, 0);
        await wait(23);
      }
      return running(el);
    }),
  // The fault the sampler must catch: a second animation that starts over
  // from the old start instead of from where the first one is.
  "spring-restart": () =>
    run("spring-restart", "translate", "", async (el) => {
      springTo(el, { property: "translateX", to: 200, spring: "default-spatial" }, 0);
      await wait(90);
      for (const a of el.getAnimations()) a.cancel();
      el.animate([{ translate: "0px 0px" }, { translate: "40px 0px" }], { duration: 300, fill: "forwards" });
      return running(el);
    }),
  "state-reference": () =>
    run("state-reference", "scale", "motion-state", (el) => {
      el.classList.add("is-on");
      return running(el);
    }),
  "state-retarget": () =>
    run("state-retarget", "scale", "motion-state", async (el) => {
      el.classList.add("is-on");
      await wait(60);
      el.classList.remove("is-on");
      return running(el);
    }),
  // Faults: two owners of one property.
  "conflict-two": () =>
    run("conflict-two", "opacity", "", (el) => {
      el.animate([{ opacity: 1 }, { opacity: 0.2 }], { duration: 400 });
      el.animate([{ opacity: 1 }, { opacity: 0.6 }], { duration: 400 });
      return running(el);
    }),
  "conflict-style": () =>
    run("conflict-style", "translate", "", async (el) => {
      springTo(el, { property: "translateX", to: 200, spring: "default-spatial" }, 0);
      await wait(60);
      el.style.translate = "10px 0px";
      return running(el);
    }),
  "reduced-spring": () =>
    run("reduced-spring", "translate", "motion-state", (el) => {
      springTo(el, { property: "translateX", to: 200, spring: "default-spatial" }, 0);
      el.classList.add("is-on");
      return running(el);
    }),
  // Fault under reduced motion: a long fade.
  "reduced-long": () =>
    run("reduced-long", "opacity", "", (el) => {
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600 });
      return running(el);
    }),
};

window.__motionScenario = (name) => scenarios[name]();
