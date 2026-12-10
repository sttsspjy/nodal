// Spring curves as easing functions, for Svelte transitions (slide on a reveal, etc.).
// Closed form of a mass-1 spring from rest at 0 toward 1 (DESIGN.md 6.1).
import type { SpringParams } from './spring';

/** Duration (ms) after which the spring is within 0.1 % of its target. */
export function springDuration(p: SpringParams): number {
  const w = Math.sqrt(p.k);
  const z = p.c / (2 * w);
  return Math.min(2000, Math.max(120, (Math.log(1000) / (z * w)) * 1000));
}

export function springEase(p: SpringParams): (t: number) => number {
  const w = Math.sqrt(p.k);
  const z = p.c / (2 * w);
  const T = springDuration(p) / 1000;
  if (z >= 1) {
    return (t) => {
      const s = t * T;
      return 1 - Math.exp(-w * s) * (1 + w * s);
    };
  }
  const wd = w * Math.sqrt(1 - z * z);
  return (t) => {
    if (t >= 1) return 1;
    const s = t * T;
    return 1 - Math.exp(-z * w * s) * (Math.cos(wd * s) + ((z * w) / wd) * Math.sin(wd * s));
  };
}
