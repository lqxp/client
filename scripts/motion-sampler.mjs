/**
 * Animation-conflict sampler, run inside the page (Playwright addInitScript,
 * or bundled into a browser test). Every frame it reads
 * document.getAnimations() (CSS transitions, CSS animations, Web Animations)
 * and reports:
 *
 *   two     two running animations on one property of one element
 *   style   a style attribute write to a property that a running
 *           animation drives on that element (two owners)
 *   jump    an animation replaced while running and the value jumped
 *           instead of turning back from where it was (no retarget). A
 *           script animation started in the task that cancelled the old
 *           one is checked exactly: its first keyframe against the value
 *           at the cancel. Others by speed, which a slow frame can hide.
 *   reduced under prefers-reduced-motion, an animation that moves or
 *           resizes something, loops, or runs longer than the fast effects
 *           spring plus one frame
 *
 * The sampler must stay self-contained: Playwright serialises the function.
 * `report(violation)` is called at once for each violation when the page
 * exposes `window.__qxpMotionReport` (the E2E binds it to Node); they are
 * also kept in `window.__qxpMotion.violations`.
 */
export function installMotionSampler({ reducedLimitMs }) {
  const SPATIAL = new Set([
    "transform", "translate", "scale", "rotate", "width", "height", "top", "right", "bottom", "left", "inset",
    "margin", "padding", "clip-path", "border-radius", "offset-path",
  ]);
  const META = new Set(["offset", "computedOffset", "easing", "composite"]);
  // A replaced animation that moves more than this factor times its
  // fastest speed in one frame has jumped.
  const JUMP_FACTOR = 3;
  const MAX_VIOLATIONS = 200;
  const MAX_TRACKED = 2000;

  const state = {
    frames: 0,
    animationsSeen: 0,
    step: "",
    violations: [],
    traces: new Map(),
  };
  window.__qxpMotion = state;

  const ids = new WeakMap();
  let nextId = 1;
  const idOf = (el) => {
    let id = ids.get(el);
    if (!id) ids.set(el, (id = nextId++));
    return id;
  };
  const kebab = (p) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const describe = (el, pseudo) => {
    if (!(el instanceof Element)) return String(el);
    const cls = [...el.classList].slice(0, 4).join(".");
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${pseudo || ""}`;
  };
  const nameOf = (a) =>
    typeof CSSTransition !== "undefined" && a instanceof CSSTransition
      ? `transition ${a.transitionProperty}`
      : typeof CSSAnimation !== "undefined" && a instanceof CSSAnimation
        ? `animation ${a.animationName}`
        : `script ${a.id || "animate()"}`;
  const propsOf = (a) => {
    if (typeof CSSTransition !== "undefined" && a instanceof CSSTransition) return [a.transitionProperty];
    const out = new Set();
    for (const k of a.effect?.getKeyframes?.() ?? []) for (const key of Object.keys(k)) if (!META.has(key)) out.add(kebab(key));
    return [...out];
  };
  const report = (kind, detail) => {
    const v = { kind, step: state.step, detail };
    if (state.violations.length < MAX_VIOLATIONS) state.violations.push(v);
    if (typeof window.__qxpMotionReport === "function") void window.__qxpMotionReport(v);
  };
  const IDENTITY = { transform: "matrix(1, 0, 0, 1, 0, 0)", translate: "0px 0px", scale: "1 1", rotate: "0deg" };
  const numbers = (prop, value) => {
    let text = value === "none" && prop in IDENTITY ? IDENTITY[prop] : value;
    if (prop === "scale" && /^[\d.-]+$/.test(text)) text = `${text} ${text}`;
    if (prop === "translate" && /^[\d.-]+px$/.test(text)) text = `${text} 0px`;
    const list = (text.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
    // rgb() is rgba() with an alpha of 1.
    if (/^rgb\(/.test(text) && list.length === 3) list.push(1);
    return list;
  };
  const valueOf = (target, pseudo, prop) => {
    try {
      return getComputedStyle(target, pseudo || null).getPropertyValue(prop);
    } catch {
      return "";
    }
  };
  const reducedQuery = matchMedia("(prefers-reduced-motion: reduce)");
  // A CSS transition names the value it starts from. One that takes over
  // from where the replaced one stood is continuous, however fast it then
  // moves on its spring: a theme switch during a colour transition starts
  // the new one at the current colour, and the step-speed rule above alone
  // read its steep first frame as a jump. A transition that starts
  // elsewhere (its predecessor was dropped, the value snapped) still is one.
  // The old one kept moving after the last sample, so the start may lie as
  // far from that sample as the old one could travel in the meantime.
  const startsWhereItWas = (a, prop, values, tolerance) => {
    if (typeof CSSTransition === "undefined" || !(a instanceof CSSTransition)) return false;
    const first = a.effect?.getKeyframes?.().find((k) => k.computedOffset === 0 && camel(prop) in k);
    if (!first) return false;
    const from = numbers(prop, String(first[camel(prop)]));
    return from.length === values.length && from.every((v, i) => Math.abs(v - values[i]) <= tolerance);
  };

  // Per element and property: the running animation and its recent samples.
  const tracked = new Map();
  const reducedSeen = new WeakSet();

  // Value of each property when a running script animation is cancelled,
  // until the next frame: an animation started meanwhile must start there.
  const cancelledAt = new Map();
  const startChecked = new WeakSet();
  const nativeCancel = Animation.prototype.cancel;
  Animation.prototype.cancel = function cancel() {
    const target = this.effect?.target;
    if (this.playState === "running" && target && cancelledAt.size < MAX_TRACKED) {
      const pseudo = this.effect.pseudoElement || "";
      for (const prop of propsOf(this)) {
        const raw = valueOf(target, pseudo, prop);
        cancelledAt.set(`${idOf(target)}${pseudo}|${prop}`, { values: numbers(prop, raw), raw, name: nameOf(this) });
      }
    }
    return nativeCancel.call(this);
  };
  const camel = (p) => p.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const nativeAnimate = Element.prototype.animate;
  Element.prototype.animate = function animate(keyframes, options) {
    const a = nativeAnimate.call(this, keyframes, options);
    const frames = a.effect?.getKeyframes?.() ?? [];
    const pseudo = a.effect?.pseudoElement || "";
    for (const prop of propsOf(a)) {
      const key = `${idOf(this)}${pseudo}|${prop}`;
      const before = cancelledAt.get(key);
      const first = frames.find((k) => k.computedOffset === 0 && camel(prop) in k);
      const last = [...frames].reverse().find((k) => k.computedOffset === 1 && camel(prop) in k);
      if (!before || !first) continue;
      cancelledAt.delete(key);
      startChecked.add(a);
      const start = numbers(prop, String(first[camel(prop)]));
      if (start.length !== before.values.length) continue;
      const end = last ? numbers(prop, String(last[camel(prop)])) : [];
      const scale = Math.max(...before.values.map(Math.abs), ...start.map(Math.abs), ...end.map(Math.abs), 1);
      const gap = Math.max(...start.map((v, i) => Math.abs(v - before.values[i])));
      if (gap > 0.02 * scale) report("jump", `${describe(this, pseudo)}: ${prop} ${before.raw} -> ${String(first[camel(prop)])} when ${before.name} was replaced by ${nameOf(a)}`);
    }
    return a;
  };

  const sample = (now) => {
    state.frames++;
    cancelledAt.clear();
    const running = document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target);
    const seenKeys = new Set();
    const byTarget = new Map();
    for (const a of running) {
      const target = a.effect.target;
      const pseudo = a.effect.pseudoElement || "";
      const tkey = `${idOf(target)}${pseudo}`;
      let group = byTarget.get(tkey);
      if (!group) byTarget.set(tkey, (group = new Map()));
      if (!ids.has(a)) {
        idOf(a);
        state.animationsSeen++;
      }
      if (reducedQuery.matches && !reducedSeen.has(a)) {
        reducedSeen.add(a);
        const timing = a.effect.getComputedTiming();
        const moving = propsOf(a).filter((p) => SPATIAL.has(p));
        // A zero-length animation sets a value; it does not move anything.
        if (moving.length && timing.activeDuration > 0) report("reduced", `${describe(target, pseudo)}: ${nameOf(a)} moves ${moving.join(", ")}`);
        else if (!(timing.activeDuration <= reducedLimitMs)) report("reduced", `${describe(target, pseudo)}: ${nameOf(a)} runs ${timing.activeDuration} ms (limit ${reducedLimitMs} ms)`);
      }
      for (const prop of propsOf(a)) {
        const other = group.get(prop);
        if (other && other !== a) report("two", `${describe(target, pseudo)}: ${prop} by ${nameOf(other)} and ${nameOf(a)}`);
        group.set(prop, a);
        const key = `${tkey}|${prop}`;
        seenKeys.add(key);
        const values = numbers(prop, valueOf(target, pseudo, prop));
        let t = tracked.get(key);
        if (t && t.animation !== a && !startChecked.has(a) && t.animation.playState !== "finished" && t.lastFrame === state.frames - 1 && t.steps >= 2 && t.values.length === values.length) {
          // Replaced while running: compare this frame's step with the
          // fastest step the old animation took.
          const dt = Math.max(1, now - t.time);
          const step = Math.max(...values.map((v, i) => Math.abs(v - t.values[i]))) / dt;
          const scale = Math.max(...t.values.map(Math.abs), ...values.map(Math.abs), 1);
          if (step > JUMP_FACTOR * t.maxSpeed && step * dt > 0.02 * scale && !startsWhereItWas(a, prop, t.values, 0.02 * scale + JUMP_FACTOR * t.maxSpeed * dt)) {
            report("jump", `${describe(target, pseudo)}: ${prop} ${t.raw} -> ${valueOf(target, pseudo, prop)} when ${nameOf(t.animation)} was replaced by ${nameOf(a)}`);
          }
        }
        if (!t || t.animation !== a) {
          t = { animation: a, values, raw: "", time: now, maxSpeed: 0, steps: 0, lastFrame: state.frames };
          if (tracked.size < MAX_TRACKED) tracked.set(key, t);
        } else if (t.values.length === values.length) {
          const dt = Math.max(1, now - t.time);
          const speed = Math.max(...values.map((v, i) => Math.abs(v - t.values[i]))) / dt;
          t.maxSpeed = Math.max(t.maxSpeed, speed);
          t.steps++;
        }
        t.values = values;
        t.raw = valueOf(target, pseudo, prop);
        t.time = now;
        t.lastFrame = state.frames;
      }
    }
    for (const key of tracked.keys()) if (!seenKeys.has(key) && tracked.get(key).lastFrame < state.frames - 1) tracked.delete(key);
    for (const trace of state.traces.values()) {
      const row = [now];
      for (const { selector, prop } of trace.columns) {
        const el = document.querySelector(selector);
        row.push(el ? numbers(prop, valueOf(el, "", prop)) : null);
      }
      if (trace.rows.length < 4000) trace.rows.push(row);
    }
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);

  // Declarations of a style attribute as the browser serialises it. Parsed
  // by hand: setAttribute("style") on a scratch element breaks the page's
  // CSP (style-src 'self').
  const declarations = (text) => {
    const out = new Map();
    for (const part of (text || "").split(/;(?![^(]*\))/)) {
      const colon = part.indexOf(":");
      if (colon > 0) out.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
    }
    return out;
  };
  new MutationObserver((records) => {
    for (const r of records) {
      const el = r.target;
      if (!(el instanceof Element)) continue;
      const before = declarations(r.oldValue);
      const after = declarations(el.getAttribute("style"));
      const changed = new Set();
      for (const p of new Set([...before.keys(), ...after.keys()])) {
        if (!p.startsWith("--") && before.get(p) !== after.get(p)) changed.add(p);
      }
      if (!changed.size) continue;
      for (const a of el.getAnimations()) {
        if (a.playState !== "running" || a.effect?.target !== el || a.effect.pseudoElement) continue;
        const hit = propsOf(a).filter((p) => changed.has(p) || [...changed].some((c) => c.startsWith(`${p}-`)));
        if (hit.length) report("style", `${describe(el, "")}: style wrote ${hit.join(", ")} while ${nameOf(a)} ran`);
      }
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"], attributeOldValue: true });

  /** Labels later violations with the current flow step. */
  state.setStep = (step) => {
    state.step = step;
  };
  /** Records `prop` of the first match of each selector every frame. */
  state.startTrace = (name, columns) => {
    state.traces.set(name, { columns, rows: [] });
  };
  state.stopTrace = (name) => {
    const trace = state.traces.get(name);
    state.traces.delete(name);
    return trace ? trace.rows : [];
  };
}

/**
 * Largest speed (units per ms) of each traced column, ignoring frames where
 * the element was missing or changed shape. Pure, for Node.
 */
export function maxSpeeds(rows) {
  const speeds = [];
  for (let i = 1; i < rows.length; i++) {
    const [t0, ...a] = rows[i - 1];
    const [t1, ...b] = rows[i];
    const dt = Math.max(1, t1 - t0);
    b.forEach((values, c) => {
      const prev = a[c];
      if (!values || !prev || values.length !== prev.length) return;
      const step = Math.max(0, ...values.map((v, k) => Math.abs(v - prev[k]))) / dt;
      speeds[c] = Math.max(speeds[c] ?? 0, step);
    });
  }
  return speeds;
}
