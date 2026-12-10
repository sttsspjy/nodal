// Small math helpers shared by the audio engine. No Web Audio types here.

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

export const dbToGain = (db: number): number => Math.pow(10, db / 20);

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic PRNG (mulberry32). Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** hz * 2^k, folded into [lo, 2 lo). */
export function foldInto(hz: number, lo: number): number {
  if (!(hz > 0) || !Number.isFinite(hz)) return lo;
  let f = hz * Math.pow(2, Math.ceil(Math.log2(lo / hz)));
  if (f >= lo * 2) f /= 2;
  if (f < lo) f *= 2;
  return f;
}

/**
 * Re-fold a voice register after the root moved: keep the octave that is
 * closest to where the voice already sits (minimal motion, so an octave-only
 * change of the root leaves the voice exactly where it is), unless that
 * drifts outside a widened register window, in which case fold back home.
 */
export function refold(current: number | undefined, root: number, lo: number): number {
  if (current === undefined || !(current > 0)) return foldInto(root, lo);
  const c = root * Math.pow(2, Math.round(Math.log2(current / root)));
  if (c >= lo / 1.41 && c < lo * 2 * 1.41) return c;
  return foldInto(root, lo);
}

/** Fold ratios into the octave [1, 2), de-duplicate, sort ascending. */
export function pitchClasses(ratios: readonly number[]): number[] {
  const out: number[] = [];
  for (const r0 of ratios) {
    if (!(r0 > 0) || !Number.isFinite(r0)) continue;
    let r = r0;
    while (r >= 2 - 1e-9) r /= 2;
    while (r < 1 - 1e-9) r *= 2;
    if (!out.some((x) => Math.abs(x - r) < 1e-4)) out.push(r);
  }
  return out.sort((a, b) => a - b);
}

/** 0,1,..,L-1,L-2,..,1,0,1,.. */
export function pingpong(i: number, L: number): number {
  if (L <= 1) return 0;
  const p = i % (2 * (L - 1));
  return p < L ? p : 2 * (L - 1) - p;
}

/** Perceptual level 0..1 to linear gain. */
export const levelGain = (level: number): number => (level <= 0 ? 0 : Math.pow(clamp(level, 0, 1), 1.5));

/**
 * Evaluate this param once per 128-frame block instead of per sample. Chrome
 * keeps a param in per-sample mode for as long as any automation event exists
 * (setTargetAtTime never "finishes"), which made automated oscillators ~4x and
 * automated biquads ~3x more expensive in measurements. Slow glides and LFOs
 * lose nothing at block rate. Gains stay a-rate (click-free envelopes).
 */
export function krate(...ps: AudioParam[]): void {
  for (const p of ps) {
    try {
      p.automationRate = 'k-rate';
    } catch {
      /* fixed-rate param or older browser */
    }
  }
}

/** Cancel pending automation from t and approach v with time constant tau (click-free, interruptible). */
export function glide(p: AudioParam, v: number, t: number, tau: number): void {
  p.cancelScheduledValues(t);
  p.setTargetAtTime(v, t, Math.max(0.001, tau));
}
