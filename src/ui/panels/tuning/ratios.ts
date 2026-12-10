// Just-intonation helpers for the monochord strings (DESIGN.md 5.9, 13.2).

export interface Fret {
  id: string;
  name: string;
  value: number;
  /** Position along the string, 0..1 = log2(value) over one octave. */
  x: number;
  /** Tick length in px: simpler ratios get longer frets, like the graduations on a ruler. */
  len: number;
  isNew: boolean;
}

export function parseRatio(id: string): { n: number; d: number } {
  const [a, b] = id.split('/').map(Number);
  return { n: a > 0 ? a : 1, d: b > 0 ? b : 1 };
}

function largestPrime(x: number): number {
  let n = Math.abs(Math.round(x));
  let p = 1;
  for (let f = 2; f * f <= n; f++) {
    while (n % f === 0) {
      p = f;
      n /= f;
    }
  }
  return n > 1 ? Math.max(p, n) : p;
}

/** 2 and 3: 12 px; 5: 9 px; 7: 7 px; 11 and 13: 5 px. */
export function fretLength(id: string): number {
  const { n, d } = parseRatio(id);
  const p = Math.max(largestPrime(n), largestPrime(d));
  if (p <= 3) return 12;
  if (p <= 5) return 9;
  if (p <= 7) return 7;
  return 5;
}

export function fretX(value: number): number {
  return Math.max(0, Math.min(1, Math.log2(value)));
}

/** The 3-limit landmarks the shared scale always tries to label. */
export const LANDMARKS = new Set(['1/1', '4/3', '3/2', '2/1']);

/** Rough rendered width of a diagonal fraction at 15 px, for label collision. */
export function fracWidth(id: string, px = 15): number {
  const digits = id.replace('/', '').length;
  return (digits * 0.42 + 0.35) * px;
}

/** Index of the fret nearest to x (0..1). */
export function nearestFret(frets: readonly Fret[], x: number): number {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < frets.length; i++) {
    const d = Math.abs(frets[i].x - x);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}
