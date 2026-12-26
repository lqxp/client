<script setup lang="ts">
/**
 * The one way into Vue's <Transition>: enter and leave use the motion
 * classes of motion.css, so every screen moves with the same springs and
 * nothing sets its own timing. Listeners such as @after-leave pass through.
 * An overlay's root must carry the class motion-overlay.
 */
import { settleTime } from "@/design/spring";
import { tokenSource } from "@/design/tokens";
import type { Spring } from "@/design/tokens";
import { reducedMotion } from "./spring";

export type MotionKind = "fade" | "rise" | "pop" | "overlay";

const props = withDefaults(defineProps<{ kind: MotionKind; appear?: boolean }>(), { appear: false });

// Vue reads the timing of the root element only, and the overlay's panel
// moves longer than its scrim: Vue is told how long each kind runs (its
// longest spring) so the classes never come off before the motion ends.
function duration(): number {
  const springs = tokenSource.motion.springs;
  const ms = (spring: Spring) => Math.round(settleTime(spring, tokenSource.identity.settleTolerance) * 1000);
  if (props.kind === "fade" || reducedMotion()) return ms(springs.standard["fast-effects"]);
  return ms(springs.expressive["default-spatial"]);
}

// Shown again while it still leaves (v-show): Vue would add the enter-from
// class, which sends the running transitions back to the start state first,
// so they snapped instead of turning round. Dropping that class before any
// style is computed lets each transition retarget from the value it has now.
// Listeners of the caller still run (Vue merges them).
const turningBack = new WeakSet<Element>();

function onLeaveCancelled(el: Element): void {
  turningBack.add(el);
}

function onEnter(el: Element): void {
  if (!turningBack.delete(el)) return;
  el.classList.remove(`motion-${props.kind}-enter-from`);
}

// An overlay is driven here rather than by Vue's classes: Vue takes the
// -active class off a cancelled enter or leave before it puts the next one
// on, and a style computed in between ended the transitions, so the scrim
// jumped (0.59 to 0.98 when reopened during its exit). The caller gives the
// root the class motion-overlay, whose transitions never come off; only
// data-motion moves the targets (an attribute: Vue rewrites the classes).
const timers = new WeakMap<Element, number>();

function settleAfter(el: Element, done: () => void): void {
  window.clearTimeout(timers.get(el));
  timers.set(el, window.setTimeout(done, duration()));
}

function stop(el: Element): void {
  window.clearTimeout(timers.get(el));
}

const overlayHooks = {
  onBeforeEnter(el: Element): void {
    if (!(el instanceof HTMLElement)) return;
    // A fresh overlay starts hidden; one still leaving turns back from where it is.
    if (el.dataset["motion"] !== "leaving") el.dataset["motion"] = "hidden";
  },
  onEnter(el: Element, done: () => void): void {
    if (!(el instanceof HTMLElement)) return done();
    // Commits the hidden start before it is released.
    if (el.dataset["motion"] === "hidden") el.getBoundingClientRect();
    delete el.dataset["motion"];
    settleAfter(el, done);
  },
  onLeave(el: Element, done: () => void): void {
    if (!(el instanceof HTMLElement)) return done();
    el.dataset["motion"] = "leaving";
    settleAfter(el, () => {
      el.dataset["motion"] = "hidden";
      done();
    });
  },
  onEnterCancelled: stop,
  onLeaveCancelled: stop,
};
</script>

<template>
  <Transition v-if="props.kind === 'overlay'" :css="false" :appear="props.appear" v-bind="overlayHooks">
    <slot />
  </Transition>
  <Transition v-else :name="`motion-${props.kind}`" :appear="props.appear" :duration="duration()" @leave-cancelled="onLeaveCancelled" @enter="onEnter">
    <slot />
  </Transition>
</template>
