// A tiny interruptible spring for the panels (DESIGN.md 6.1, 6.2).
//
// Mass 1, k = (2π / response)², c = 4π × dampingFraction / response. Stepped at a fixed 1/120 s
// inside requestAnimationFrame; retargeting changes the target only, so position and velocity
// carry on (a drag released mid-flight springs from where it is, with its velocity).
//
// Why a local copy: src/ui/motion/spring.ts (the UI lead's) did not exist when these panels were
// written. If it lands, this file can become a re-export of it.

export interface SpringParams {
  k: number;
  c: number;
}

/** The token springs (tokens.css `--spring-*-k/c`), with the values as fallbacks. */
const FALLBACK: Record<string, SpringParams> = {
  press: { k: 1542, c: 67.5 },
  pill: { k: 385.5, c: 32.2 },
  close: { k: 304.6, c: 34.9 },
  number: { k: 273.4, c: 33.1 },
  reveal: { k: 109.7, c: 16.8 },
  mode: { k: 157.9, c: 22.6 },
  snap: { k: 584, c: 30 },
};

/** Reduced motion: about 100 ms, critically damped, never overshoots. */
export const REDUCED: SpringParams = { k: 3948, c: 125.7 };

const cache = new Map<string, SpringParams>();

/** Read a spring from the tokens (cached). */
export function tokenSpring(name: keyof typeof FALLBACK | string): SpringParams {
  const hit = cache.get(name);
  if (hit) return hit;
  let p = FALLBACK[name] ?? FALLBACK.pill;
  if (typeof document !== 'undefined') {
    const cs = getComputedStyle(document.documentElement);
    const k = parseFloat(cs.getPropertyValue(`--spring-${name}-k`));
    const c = parseFloat(cs.getPropertyValue(`--spring-${name}-c`));
    if (k > 0 && c > 0) p = { k, c };
  }
  cache.set(name, p);
  return p;
}

const STEP = 1 / 120;

/**
 * An animated value. `onFrame(x)` is called every animation frame while it moves and once
 * when it settles. Call `to()` as often as you like; it never restarts the motion.
 */
export class SpringValue {
  x: number;
  v = 0;
  target: number;
  params: SpringParams;
  #onFrame: (x: number) => void;
  #raf = 0;
  #last = 0;
  #acc = 0;
  #eps: number;

  constructor(initial: number, params: SpringParams, onFrame: (x: number) => void, eps = 0.0005) {
    this.x = initial;
    this.target = initial;
    this.params = params;
    this.#onFrame = onFrame;
    this.#eps = eps;
  }

  /** Move toward `target`. `velocity` replaces the current velocity (a thrown drag). */
  to(target: number, opts: { velocity?: number; params?: SpringParams } = {}): void {
    this.target = target;
    if (opts.velocity !== undefined) this.v = opts.velocity;
    if (opts.params) this.params = opts.params;
    this.#start();
  }

  /** Jump without animating (drag follow, reduced motion). */
  set(x: number): void {
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
    this.x = x;
    this.target = x;
    this.v = 0;
    this.#onFrame(x);
  }

  get moving(): boolean {
    return this.#raf !== 0;
  }

  destroy(): void {
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  #start(): void {
    if (this.#raf) return;
    this.#last = performance.now();
    this.#acc = 0;
    this.#raf = requestAnimationFrame(this.#frame);
  }

  #frame = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - this.#last) / 1000));
    this.#last = now;
    this.#acc += dt;
    const { k, c } = this.params;
    while (this.#acc >= STEP) {
      // semi-implicit Euler: stable at these stiffnesses with a 1/120 s step
      const a = -k * (this.x - this.target) - c * this.v;
      this.v += a * STEP;
      this.x += this.v * STEP;
      this.#acc -= STEP;
    }
    const done = Math.abs(this.x - this.target) < this.#eps && Math.abs(this.v) < this.#eps * 10;
    if (done) {
      this.x = this.target;
      this.v = 0;
      this.#raf = 0;
      this.#onFrame(this.x);
      return;
    }
    this.#onFrame(this.x);
    this.#raf = requestAnimationFrame(this.#frame);
  };
}

/** True when motion should be reduced (the game setting, or the system preference). */
export function prefersReducedMotion(flag: boolean | undefined): boolean {
  if (flag) return true;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
