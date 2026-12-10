// Display formatting for the panels, per DESIGN.md section 7 (not src/game/format.ts, which trims
// trailing zeros and uses Qa/Qi). If the UI lead adds a shared `formatDisplay`, prefer it.

export interface ShortParts {
  /** Mantissa text, e.g. "1.25" or "12,345". */
  m: string;
  /** Magnitude suffix: K, M, B, T or ''. */
  sfx: string;
  /** Power of ten for scientific notation (×10^exp), or null. */
  exp: number | null;
}

const SFX = ['', 'K', 'M', 'B', 'T'];

/** Short format (rows, captions): 3 significant figures, trailing zeros kept. */
export function shortParts(x: number): ShortParts {
  // Prices past the engine's ceiling are Infinity (never affordable): show them as such.
  if (!Number.isFinite(x)) return { m: x === Infinity ? '∞' : '0', sfx: '', exp: null };
  const neg = x < 0 ? '−' : '';
  const a = Math.abs(x);
  if (a < 10) {
    const t = Number.isInteger(a) ? String(a) : a.toFixed(1);
    return { m: neg + t, sfx: '', exp: null };
  }
  if (a < 10_000) return { m: neg + Math.round(a).toLocaleString('en-US'), sfx: '', exp: null };
  let e = Math.floor(Math.log10(a));
  if (Number((a / 10 ** e).toPrecision(3)) >= 10) e += 1;
  if (e >= 15) {
    const mant = a / 10 ** e;
    return { m: neg + mant.toFixed(2), sfx: '', exp: e };
  }
  const g = Math.floor(e / 3);
  const v = a / 1000 ** g;
  return { m: neg + v.toPrecision(3), sfx: SFX[g], exp: null };
}

/** Plain-text short format, for aria labels ("1.25 million"). */
export function shortText(x: number): string {
  const p = shortParts(x);
  if (p.exp !== null) return `${p.m} times 10 to the ${p.exp}`;
  const words: Record<string, string> = { K: ' thousand', M: ' million', B: ' billion', T: ' trillion' };
  return p.m + (p.sfx ? words[p.sfx] : '');
}

/** Counts (overtones, owned): integers, grouped, never abbreviated below a million. */
export function countText(n: number): string {
  const v = Math.floor(Math.max(0, n));
  if (v < 1e6) return v.toLocaleString('en-US');
  const p = shortParts(v);
  return p.exp !== null ? `${p.m}e${p.exp}` : `${p.m}${p.sfx}`;
}

/** Multipliers: "×2.4", one decimal below 10, integer above. */
export function multText(x: number): string {
  if (!Number.isFinite(x)) return '×1';
  if (x < 10) {
    // chord bonuses live between 1 and 2 and need two decimals (×1.25, ×1.06); above, one (×2.4)
    const t = x < 2 ? x.toFixed(2).replace(/0$/, '') : x.toFixed(1);
    return `×${t.replace(/\.0+$/, '')}`;
  }
  return `×${Math.round(x).toLocaleString('en-US')}`;
}

/** Spoken multiplier: "times 2.4". */
export function multSpoken(x: number): string {
  return `times ${multText(x).slice(1)}`;
}

/** Durations per DESIGN 7.2: "45s", "1m 14s", "6h 12m", "2d 3h". */
export function durationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m}m ${s % 60}s` : `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth'];

export function ordinal(n: number): string {
  return ORDINALS[n] ?? `${n}th`;
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** "three", "eleven", "15". */
export function numberWord(n: number): string {
  return WORDS[n] ?? String(n);
}

/** Capitalise the first letter (sentence case from a lower-case fragment). */
export function sentence(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/**
 * The engine's copy capitalises its currencies ("Overtones", "Resonance"); the design writes them
 * lower case mid-sentence (DESIGN 8). Fix those without rewriting the text.
 */
export function engineCopy(text: string): string {
  return text
    .replace(/(?<!^|[.:!?]\s)\bOvertones\b/g, 'overtones')
    .replace(/(?<!^|[.:!?]\s)\bResonance\b/g, 'resonance');
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** Superscript digits: 44 → "⁴⁴". */
export function superscript(n: number): string {
  return String(n).replace(/-/g, '⁻').replace(/\d/g, (d) => SUP[Number(d)]);
}

/** A price in a sentence: "4.1 × 10⁴⁴" from a quadrillion up, else "12.5M"-style short form. */
export function priceText(x: number): string {
  const p = shortParts(x);
  if (p.exp === null) return p.m + p.sfx;
  const m = Number(p.m).toPrecision(2);
  return `${m} × 10${superscript(p.exp)}`;
}
