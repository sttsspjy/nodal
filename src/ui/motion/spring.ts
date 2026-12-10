// Springs for every motion in DESIGN 6.1. Mass 1, k and c read from tokens.css.
//
// - Fixed step of 1/120 s inside requestAnimationFrame, with the rendered value interpolated
//   between the last two steps, so 60, 120 and 144 Hz displays all see the same curve.
// - Retargetable: `to()` changes the target only; position and velocity carry on, so a press
//   released halfway springs back from where it is.
// - Reduced motion: `to()` snaps (callers that want a short fade instead do it in CSS).

import { isReduced } from './reduced';

export type SpringName = 'press' | 'pill' | 'sheet' | 'close' | 'number' | 'reveal' | 'mode' | 'snap' | 'plate';

export interface SpringParams {
  k: number;
  c: number;
}

/** Fallbacks identical to tokens.css (used before styles load and in tests). */
const FALLBACK: Record<SpringName, SpringParams> = {
  press: { k: 1542, c: 67.5 },
  pill: { k: 385.5, c: 32.2 },
  sheet: { k: 223.8, c: 26.3 },
  close: { k: 304.6, c: 34.9 },
  number: { k: 273.4, c: 33.1 },
  reveal: { k: 109.7, c: 16.8 },
  mode: { k: 157.9, c: 22.6 },
  snap: { k: 584, c: 30 },
  plate: { k: 195, c: 24 },
};

const cache = new Map<SpringName, SpringParams>();

/** k and c for a named spring, read once from the --spring-*-k / --spring-*-c tokens. */
export function springParams(name: SpringName): SpringParams {
  const hit = cache.get(name);
  if (hit) return hit;
  let p = FALLBACK[name];
  if (typeof document !== 'undefined') {
    const cs = getComputedStyle(document.documentElement);
    const k = parseFloat(cs.getPropertyValue(`--spring-${name}-k`));
    const c = parseFloat(cs.getPropertyValue(`--spring-${name}-c`));
    if (Number.isFinite(k) && Number.isFinite(c) && k > 0) p = { k, c };
    cache.set(name, p);
  }
  return p;
}

const H = 1 / 120;

/** The bare integrator: x, v toward target. No scheduling. */
export class Spring {
  x: number;
  v = 0;
  target: number;
  k: number;
  c: number;
  private px: number;
  private acc = 0;
  /** Distance and speed under which the spring is at rest (in its own units). */
  eps: number;

  constructor(x: number, params: SpringParams, eps = 1e-3) {
    this.x = this.px = this.target = x;
    this.k = params.k;
    this.c = params.c;
    this.eps = eps;
  }

  get resting(): boolean {
    return this.x === this.target && this.v === 0;
  }

  /** The interpolated value to render. */
  get value(): number {
    const a = this.acc / H;
    return this.px + (this.x - this.px) * a;
  }

  snap(x: number): void {
    this.x = this.px = this.target = x;
    this.v = 0;
    this.acc = 0;
  }

  /** Move the position by dx without disturbing the interpolation (a jump the spring absorbs). */
  shift(dx: number): void {
    this.x += dx;
    this.px += dx;
  }

  /** Advance by dt seconds. Returns true while still moving. */
  step(dt: number): boolean {
    if (this.resting) return false;
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= H) {
      this.acc -= H;
      this.px = this.x;
      const a = -this.k * (this.x - this.target) - this.c * this.v;
      this.v += a * H;
      this.x += this.v * H;
    }
    const scale = Math.max(1, Math.abs(this.target) * 1e-6);
    if (Math.abs(this.x - this.target) < this.eps * scale && Math.abs(this.v) < this.eps * 10 * scale) {
      this.snap(this.target);
      return false;
    }
    return true;
  }
}

// ---------------------------------------------------------------------------
// One shared rAF driver for UI motion. It runs only while something moves.

export interface Animated {
  /** Advance; return false when finished (it is then dropped). */
  tick(dt: number, now: number): boolean;
}

const active = new Set<Animated>();
let running = false;
let last = 0;

function frame(now: number): void {
  const dt = Math.min(0.064, Math.max(0, (now - last) / 1000));
  last = now;
  for (const a of active) {
    let keep = false;
    try {
      keep = a.tick(dt, now);
    } catch (e) {
      console.error(e);
    }
    if (!keep) active.delete(a);
  }
  if (active.size > 0) requestAnimationFrame(frame);
  else running = false;
}

export function animate(a: Animated): void {
  active.add(a);
  if (!running && typeof requestAnimationFrame !== 'undefined') {
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
}

export function stopAnimating(a: Animated): void {
  active.delete(a);
}

/**
 * A spring that schedules itself and reports every rendered value.
 *   const s = new SpringValue(0, 'pill', (x) => (el.style.transform = `translateX(${x}px)`));
 *   s.to(120);
 */
export class SpringValue implements Animated {
  readonly spring: Spring;
  private onUpdate: (x: number) => void;
  private onRest: (() => void) | null = null;
  /** Ignore reduced motion (for drags and values that must stay continuous). */
  always = false;

  constructor(x: number, params: SpringName | SpringParams, onUpdate: (x: number) => void, eps = 1e-3) {
    this.spring = new Spring(x, typeof params === 'string' ? springParams(params) : params, eps);
    this.onUpdate = onUpdate;
  }

  get value(): number {
    return this.spring.value;
  }

  get target(): number {
    return this.spring.target;
  }

  get velocity(): number {
    return this.spring.v;
  }

  get moving(): boolean {
    return !this.spring.resting;
  }

  setParams(params: SpringName | SpringParams): void {
    const p = typeof params === 'string' ? springParams(params) : params;
    this.spring.k = p.k;
    this.spring.c = p.c;
  }

  /** Spring toward `target`, optionally with a new velocity (e.g. a released drag). */
  to(target: number, opts: { velocity?: number; onRest?: () => void } = {}): void {
    this.onRest = opts.onRest ?? null;
    if (isReduced() && !this.always) {
      this.snap(target);
      return;
    }
    this.spring.target = target;
    if (opts.velocity !== undefined) this.spring.v = opts.velocity;
    if (this.spring.resting) {
      this.finish();
      return;
    }
    animate(this);
  }

  /** Jump without animation. */
  snap(x: number): void {
    stopAnimating(this);
    this.spring.snap(x);
    this.onUpdate(x);
    this.finish();
  }

  /** Follow a finger: set position directly, keep the given velocity for the release. */
  set(x: number, velocity = 0): void {
    stopAnimating(this);
    this.spring.snap(x);
    this.spring.v = velocity;
    this.onUpdate(x);
  }

  tick(dt: number): boolean {
    const moving = this.spring.step(dt);
    this.onUpdate(moving ? this.spring.value : this.spring.x);
    if (!moving) this.finish();
    return moving;
  }

  private finish(): void {
    const f = this.onRest;
    this.onRest = null;
    f?.();
  }

  stop(): void {
    stopAnimating(this);
  }
}

/** A fixed-duration tween on the same driver (for opacity crossfades and reduced-motion fallbacks). */
export function tween(ms: number, onUpdate: (t: number) => void, ease: (t: number) => number = (t) => t, onDone?: () => void): { stop(): void } {
  let t0 = -1;
  const a: Animated = {
    tick(_dt, now) {
      if (t0 < 0) t0 = now;
      const t = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms);
      onUpdate(ease(t));
      if (t >= 1) {
        onDone?.();
        return false;
      }
      return true;
    },
  };
  animate(a);
  return { stop: () => stopAnimating(a) };
}

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const smooth = (t: number) => t * t * (3 - 2 * t);
