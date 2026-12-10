// Just-intonation helpers: exact small rationals, Tenney height, chord detection.

export interface Q {
  n: number;
  d: number;
}

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

export function lcm(a: number, b: number): number {
  return (a / gcd(a, b)) * b;
}

export function reduce(n: number, d: number): Q {
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

export function ratioKey(q: Q): string {
  return `${q.n}/${q.d}`;
}

const parseCache = new Map<string, Q | null>();

/** Parse '3/2' (or '2') into a reduced rational. Returns null on garbage. */
export function parseRatio(s: string): Q | null {
  const hit = parseCache.get(s);
  if (hit !== undefined) return hit;
  let out: Q | null = null;
  const m = /^\s*(\d{1,6})\s*(?:\/\s*(\d{1,6}))?\s*$/.exec(String(s));
  if (m) {
    const n = Number(m[1]);
    const d = m[2] ? Number(m[2]) : 1;
    if (n > 0 && d > 0) out = reduce(n, d);
  }
  if (parseCache.size < 4096) parseCache.set(s, out);
  return out;
}

export function ratioValue(s: string): number {
  const q = parseRatio(s);
  return q ? q.n / q.d : 1;
}

/** Tenney height of an interval p/q in lowest terms: log2(p·q). */
export function tenneyHeight(q: Q): number {
  return Math.log2(q.n * q.d);
}

/** Interval between two notes, as a reduced rational ≥ 1. */
export function interval(a: Q, b: Q): Q {
  // a/b
  let n = a.n * b.d;
  let d = a.d * b.n;
  if (n < d) {
    const t = n;
    n = d;
    d = t;
  }
  return reduce(n, d);
}

/**
 * Consonance of one interval, 0..1. 1 for the octave, ~0.76 for the fifth,
 * ~0.56 for the major third, ~0.3 for the minor second. Soft on purpose:
 * dissonance is weaker, never a penalty.
 */
export function intervalConsonance(q: Q, eps: number): number {
  if (q.n === q.d) return 1;
  const h = tenneyHeight(q);
  return Math.pow(2, -(h - 1) / eps);
}

/**
 * Express a set of notes (rationals) as the smallest integers a1 < a2 < ... with
 * the same ratios (the partial numbers of their common fundamental).
 */
export function chordIntegers(notes: Q[]): number[] {
  if (notes.length === 0) return [];
  let L = 1;
  for (const q of notes) L = lcm(L, q.d);
  let ints = notes.map((q) => (q.n * L) / q.d);
  let g = 0;
  for (const v of ints) g = gcd(g, v);
  ints = ints.map((v) => v / g);
  ints.sort((a, b) => a - b);
  return ints;
}

/**
 * Does the note set contain the chord `ints` (e.g. [4,5,6]) at any transposition?
 * Returns the anchor note key (the note playing ints[0]) or null.
 */
export function findChord(noteKeys: Set<string>, notes: Q[], ints: readonly number[]): string | null {
  const a0 = ints[0];
  for (const x of notes) {
    let ok = true;
    for (let j = 1; j < ints.length; j++) {
      const r = reduce(x.n * ints[j], x.d * a0);
      if (!noteKeys.has(ratioKey(r))) {
        ok = false;
        break;
      }
    }
    if (ok) return ratioKey(x);
  }
  return null;
}
