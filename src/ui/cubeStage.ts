/**
 * One cube for the whole window. A page says where the cube is and what it
 * is there for (CubeSpot.vue); the stage takes it from one to the next. At
 * rest it is the logo, drawn by the page itself, and nothing runs here. It
 * never waits for anything and never holds anything up: pages and chats are
 * in place and take input while it moves.
 */
import { shallowReactive } from "vue";
import { reducedMotion } from "@/ui/motion/spring";
import { FAST, ORDER, SLOW, SPRING, clamp, drawCube, drawLogo, drawRows, lerp, swing, type CubePose, type Row } from "./cubeDraw";

/** rest: the logo. busy: something loads. lock: shut, or opening. */
export type SpotKind = "rest" | "busy" | "lock";

const TURNS = [0, 1, 2, 3, 4, 5, 6] as const;
type Key = "x" | "y" | "unit" | "mix" | "flat" | "logo" | "red" | "dim" | "rows" | "seen" | "cover" | `w${(typeof TURNS)[number]}`;
type Curve = (t: number) => number;
interface Move {
  a: number;
  b: number;
  start: number;
  curve: Curve;
}

const eased = (seconds: number): Curve => (t) => swing(t / seconds);
/** For `mix`, whose three turns are each eased already. */
const steady = (seconds: number): Curve => (t) => clamp(t / seconds);
const at = (value: number): Move => ({ a: value, b: value, start: -99, curve: steady(1) });
/** Every curve has arrived by then. */
const SETTLED = 1.2;
/** The unit of the cube, or of the logo, that fills a spot of side 1. */
const UNIT = { rest: 1 / (7 * 0.86), busy: 1 / 10.2, lock: 1 / 10.2 } as const;
/** One layer after another while something loads; under reduced motion the colour comes and goes. */
const BEAT = { moving: 0.13, still: 0.7 } as const;

export class CubeStage {
  /** `resting`: the page shows the logo itself. */
  readonly state = shallowReactive({ resting: false });
  private canvas: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private logo: HTMLImageElement | null = null;
  private spot: { el: HTMLElement; kind: SpotKind } | null = null;
  private last: SpotKind | null = null;
  private readonly m: Record<Key, Move>;
  private due: { t: number; run: () => void }[] = [];
  private beat: { t: number; n: number } | null = null;
  private rows: Row[] | null = null;
  private bar = "";
  private frame = 0;
  private around: ResizeObserver | null = null;
  private now = 0;

  constructor() {
    const zero = { x: at(0), y: at(0), unit: at(0), mix: at(3), flat: at(0), logo: at(0), red: at(0), dim: at(0), rows: at(0), seen: at(1), cover: at(0) };
    this.m = { ...zero, w0: at(0), w1: at(0), w2: at(0), w3: at(0), w4: at(0), w5: at(0), w6: at(0) };
  }

  mount(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.logo = new Image();
    this.logo.src = `${import.meta.env.BASE_URL}favicon.svg`;
    const place = (): void => this.follow();
    window.addEventListener("resize", place);
    // A page taller than the window scrolls: the cube stays on its spot.
    document.addEventListener("scroll", place, { capture: true, passive: true });
    // The first page is there before the canvas: it enters again, now that it can be drawn.
    this.last = null;
    if (this.spot) this.enter(this.spot.el, this.spot.kind);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, { capture: true });
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.canvas = this.g = null;
    };
  }

  /** The cube is about to become the logo: a page that opens now lets it arrive first. */
  lands(): boolean {
    return this.last !== null && this.last !== "rest";
  }

  /** A page puts the cube here. */
  enter(el: HTMLElement, kind: SpotKind): void {
    const before = this.last;
    this.spot = { el, kind };
    this.last = kind;
    // A title that takes another line moves the spot without changing its size.
    this.around?.disconnect();
    let first = true;
    this.around = new ResizeObserver(() => {
      if (!first) this.follow();
      first = false;
    });
    if (kind === "lock") for (const part of el.parentElement?.children ?? []) this.around.observe(part);
    if (!this.g) {
      this.state.resting = kind === "rest";
      return;
    }
    if (kind === "busy" && before === "busy") {
      // Still loading, on another page: the turning goes on.
      this.tick();
      this.place(null);
      this.wake();
      return;
    }
    this.due = [];
    this.rows = null;
    this.tick();
    const still = this.calm() || before === null;
    // At the start the splash already shows this very cube: no fade.
    if (still) this.set("seen", before === null && kind === "busy" ? 1 : 0);
    this.to("seen", 1, eased(0.15));
    for (const k of ["rows", "cover", "red", "dim"] as const) this.set(k, 0);
    for (const i of TURNS) this.to(`w${i}`, 0, eased(0.12));
    this.beat = null;
    this.state.resting = false;
    if (kind === "rest") {
      const solving = !still && before !== "rest";
      if (solving) {
        // Solved, facing us, then the logo: 0.83 s, while the page is there and takes input.
        this.to("mix", 0, steady(0.4));
        this.to("flat", 1, eased(0.35), 0.2);
        this.to("logo", 1, eased(0.25), 0.58);
        this.after(0.32, () => this.place(SLOW));
        this.after(0.85, () => this.rest());
      } else {
        for (const [k, v] of [["mix", 0], ["flat", 1], ["logo", 1]] as const) this.set(k, v);
        this.place(still ? null : SLOW);
        this.after(still ? 0.15 : 0.6, () => this.rest());
      }
    } else {
      if (kind === "lock" || still) {
        this.place(before === "busy" && !still ? SLOW : null);
        this.set("mix", 3);
        this.set("flat", 0);
        this.set("logo", 0);
        if (kind === "busy") this.beat = { t: this.now + 0.3, n: 0 };
      } else {
        this.place(SLOW);
        this.to("logo", 0, eased(0.16));
        this.to("flat", 0, eased(0.35), 0.1);
        this.to("mix", 3, steady(0.6), 0.25);
        this.beat = { t: this.now + 0.8, n: 0 };
      }
    }
    this.wake();
  }

  /** The page is gone. Without another one, the cube opens on the chats, or was only the logo and goes. */
  leave(el: HTMLElement): void {
    if (this.spot?.el !== el) return;
    this.tick();
    const { kind } = this.spot;
    this.spot = null;
    this.around?.disconnect();
    queueMicrotask(() => {
      if (this.spot) return;
      this.last = null;
      this.beat = null;
      if (kind === "rest") this.end();
      else this.open();
    });
  }

  /** Something typed: one layer turns. The nth character, from 0. */
  typed(n: number): void {
    if (this.calm() || n < 0) return;
    const key = `w${ORDER[n % 7] ?? 0}` as const;
    this.to(key, Math.round(this.m[key].b) + (n % 2 ? -1 : 1), SPRING);
    this.wake();
  }

  wrong(): void {
    this.working(false);
    this.to("red", 1, eased(0.12));
    if (!this.calm()) {
      this.to("mix", 2.55, eased(0.16));
      this.after(0.18, () => this.to("mix", 3, FAST));
    }
    this.wake();
  }

  /** Typing again after a refusal, or an emptied field. */
  ready(): void {
    this.to("red", 0, eased(0.12));
    for (const i of TURNS) this.to(`w${i}`, 0, eased(0.25));
    this.wake();
  }

  /** The secret is being tried: the layers turn once that has lasted 0.3 s. */
  working(on: boolean): void {
    this.tick();
    this.beat = on ? { t: this.now + 0.3, n: 0 } : null;
    if (!on) {
      this.to("dim", 0, eased(0.12));
      for (const i of TURNS) this.to(`w${i}`, 0, eased(0.12));
    }
    this.wake();
  }

  /** 0.78 s in all, over chats that are already in place: solved, flat, and its seven rows become the first seven chats. */
  private open(): void {
    // Under reduced motion, or over a page without chats (a refusal), it only fades.
    if (this.calm() || !document.querySelector(".app-frame")) {
      this.to("seen", 0, eased(0.15));
      this.after(0.16, () => this.end());
      this.wake();
      return;
    }
    for (const i of TURNS) this.to(`w${i}`, 0, eased(0.12));
    for (const k of ["red", "dim"] as const) this.to(k, 0, eased(0.1));
    this.set("cover", 1);
    this.to("cover", 0, eased(0.2), 0.36);
    this.to("mix", 0, steady(0.3), 0.06);
    this.to("flat", 1, eased(0.3), 0.1);
    this.after(0.4, () => {
      this.rows = this.chats();
      this.to("rows", 1, SPRING);
    });
    this.after(0.56, () => this.to("seen", 0, eased(0.22)));
    this.after(0.79, () => this.end());
    this.wake();
  }

  private chats(): Row[] {
    const view = document.documentElement;
    this.bar = getComputedStyle(view).getPropertyValue("--c-surface-container-highest");
    return [...document.querySelectorAll<HTMLElement>(".chat-row")].slice(0, 7).flatMap((row) => {
      const picture = row.querySelector(".avatar");
      const [whole, a] = [row.getBoundingClientRect(), picture?.getBoundingClientRect()];
      if (!picture || !a?.width || a.top > view.clientHeight) return [];
      return [{ x: a.left, y: a.top, size: a.width, width: whole.right - a.left - 16, color: getComputedStyle(picture).backgroundColor }];
    });
  }

  private calm(): boolean {
    return reducedMotion() || document.documentElement.dataset["motion"] === "off";
  }

  private rest(): void {
    this.state.resting = true;
    this.end();
  }

  /** Nothing left to draw. */
  private end(): void {
    this.due = [];
    this.rows = null;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.g?.clearRect(0, 0, this.canvas?.width ?? 0, this.canvas?.height ?? 0);
    this.set("cover", 0);
  }

  private follow(): void {
    if (!this.spot || this.state.resting) return;
    this.place(null);
    this.wake();
  }

  private place(curve: Curve | null): void {
    if (!this.spot) return;
    const box = this.spot.el.getBoundingClientRect();
    const to = { x: box.left + box.width / 2, y: box.top + box.height / 2, unit: Math.min(box.width, box.height) * UNIT[this.spot.kind] };
    for (const k of ["x", "y", "unit"] as const) {
      if (curve) this.to(k, to[k], curve);
      else this.set(k, to[k]);
    }
  }

  private get(k: Key): number {
    const m = this.m[k];
    const t = this.now - m.start;
    return t > SETTLED ? m.b : lerp(m.a, m.b, m.curve(t));
  }
  private set(k: Key, value: number): void {
    this.m[k] = at(value);
  }
  private to(k: Key, value: number, curve: Curve, wait = 0): void {
    this.m[k] = { a: this.get(k), b: value, start: this.now + wait, curve };
  }
  private after(seconds: number, run: () => void): void {
    this.due.push({ t: this.now + seconds, run });
  }

  private tick(): void {
    this.now = performance.now() / 1000;
  }

  private wake(): void {
    if (!this.frame && this.g) this.frame = requestAnimationFrame(() => this.step());
  }

  private step(): void {
    this.frame = 0;
    this.tick();
    for (const { run } of this.due.filter((d) => d.t <= this.now)) run();
    this.due = this.due.filter((d) => d.t > this.now);
    if (this.beat && this.now >= this.beat.t) this.pulse(this.beat);
    if (this.state.resting || (!this.spot && !this.due.length)) return;
    this.draw();
    if (this.beat || this.due.length || Object.values(this.m).some((m) => this.now - m.start < SETTLED)) this.wake();
  }

  private pulse(beat: { t: number; n: number }): void {
    const calm = this.calm();
    if (calm) this.to("dim", beat.n % 2 ? 0 : 0.7, eased(0.6));
    else this.to(`w${ORDER[beat.n % 7] ?? 0}`, (Math.floor(beat.n / 7) & 1) ^ 1, SPRING);
    this.beat = { t: this.now + (calm ? BEAT.still : BEAT.moving), n: beat.n + 1 };
  }

  private draw(): void {
    const { canvas, g } = this;
    if (!canvas || !g) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, w, h);
    const cover = this.get("cover");
    if (cover > 0) {
      g.globalAlpha = cover;
      g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--c-surface");
      g.fillRect(0, 0, w, h);
    }
    g.globalAlpha = clamp(this.get("seen"));
    const pose: CubePose = {
      x: this.get("x"), y: this.get("y"), unit: this.get("unit"), mix: this.get("mix"),
      flat: clamp(this.get("flat")), logo: clamp(this.get("logo")), red: clamp(this.get("red")), dim: clamp(this.get("dim")),
      // A layer within a hair of its place is in place: the inside need not be drawn.
      turns: TURNS.map((i) => {
        const turn = this.get(`w${i}`);
        return Math.abs(turn - Math.round(turn)) < 0.004 ? Math.round(turn) : turn;
      }),
    };
    if (this.rows) drawRows(g, pose, this.rows, this.bar, (row) => SPRING(this.now - this.m.rows.start - row * 0.018));
    else if (this.logo && pose.logo > 0) drawLogo(g, pose, this.logo);
    else drawCube(g, pose);
    g.globalAlpha = 1;
  }
}

export const cube = new CubeStage();
