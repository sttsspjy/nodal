// Display formatting for every number the player reads. DESIGN.md section 7 is the spec.
//
// Two number formats:
//   long  (the readout): whole units below 10^9, then 4 significant figures with K M B T,
//                        then m.mmm × 10ⁿ from 10^15.
//   short (everywhere else): one decimal below 10, grouped integers below 10,000, then
//                        3 significant figures (trailing zeros kept) with K M B T, then m.mm × 10ⁿ.
// Every function has an HTML form (for the screen: suffix in a .sfx span, exponent in <sup>) and a
// plain-text form (for aria labels and titles: Unicode superscripts).

export type NumMode = 'long' | 'short';

/** A formatted number in parts: mantissa, magnitude suffix, power of ten. */
export interface NumParts {
  sign: string;
  mant: string;
  sfx: string;
  exp: number | null;
}

const SFX = ['', 'K', 'M', 'B', 'T'];
const MINUS = '−';
const NNBSP = ' '; // narrow no-break space around ×, so "1.23 × 10¹⁵" never wraps
const SUP_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Integer with en-US grouping (1,248,906). Fast: no Intl in the per-frame path. */
export function groupInt(n: number): string {
  const s = Math.trunc(n).toString();
  if (s.length <= 3) return s;
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** floor(log10(x)) that is exact at powers of ten. x > 0. */
function exp10(x: number): number {
  let e = Math.floor(Math.log10(x));
  if (Math.pow(10, e + 1) <= x) e++;
  else if (Math.pow(10, e) > x) e--;
  return e;
}

/** m.mm… × 10^e with `digits` significant figures, trailing zeros kept, rollover handled. */
function sci(x: number, digits: number): NumParts {
  let e = exp10(x);
  let r = Number((x / Math.pow(10, e)).toPrecision(digits));
  if (r >= 10) {
    e++;
    r = Number((x / Math.pow(10, e)).toPrecision(digits));
  }
  return { sign: '', mant: r.toFixed(digits - 1), sfx: '', exp: e };
}

/** digits significant figures with a K/M/B/T suffix. Returns null past T (caller goes scientific). */
function suffixed(x: number, digits: number): NumParts | null {
  let tier = Math.floor(exp10(x) / 3);
  for (let guard = 0; guard < 2; guard++) {
    if (tier >= SFX.length) return null;
    const m = x / Math.pow(1000, tier);
    const r = Number(m.toPrecision(digits)); // round first, so 9.9996 counts as two integer digits
    const intDigits = r >= 100 ? 3 : r >= 10 ? 2 : 1;
    const dec = Math.max(0, digits - intDigits);
    const s = r.toFixed(dec);
    if (r >= 1000) {
      tier++;
      continue;
    }
    return { sign: '', mant: s, sfx: SFX[tier], exp: null };
  }
  return null;
}

/** Split a number into display parts (DESIGN 7.1). */
export function numParts(x: number, mode: NumMode = 'short'): NumParts {
  if (!Number.isFinite(x)) return { sign: '', mant: x > 0 ? '∞' : '0', sfx: '', exp: null };
  const sign = x < 0 ? MINUS : '';
  const a = Math.abs(x);
  let p: NumParts | null;
  if (mode === 'long') {
    if (a < 1e9) p = { sign: '', mant: groupInt(Math.floor(a)), sfx: '', exp: null };
    else if (a < 1e15) p = suffixed(a, 4) ?? sci(a, 4);
    else p = sci(a, 4);
  } else {
    if (a === 0) p = { sign: '', mant: '0', sfx: '', exp: null };
    else if (a < 10) {
      const r = Math.round(a * 10) / 10;
      p = { sign: '', mant: Number.isInteger(r) ? String(r) : r.toFixed(1), sfx: '', exp: null };
    } else if (a < 1e4 && Math.round(a) < 1e4) p = { sign: '', mant: groupInt(Math.round(a)), sfx: '', exp: null };
    else if (a < 1e15) p = suffixed(a, 3) ?? sci(a, 3);
    else p = sci(a, 3);
  }
  p.sign = sign;
  return p;
}

function expString(e: number): string {
  return e < 0 ? MINUS + String(-e) : String(e);
}

function supText(e: number): string {
  const s = String(Math.abs(e));
  let out = e < 0 ? '⁻' : '';
  for (const ch of s) out += SUP_DIGITS[Number(ch)];
  return out;
}

/** HTML for the screen. Only digits and our own markup: safe for {@html}. */
export function partsHtml(p: NumParts): string {
  let h = p.sign + p.mant;
  if (p.sfx) h += `<span class="sfx">${p.sfx}</span>`;
  if (p.exp !== null) h += `${NNBSP}×${NNBSP}10<sup>${expString(p.exp)}</sup>`;
  return h;
}

/** Plain text (aria labels, titles): "1.25M", "1.23 × 10¹⁵". */
export function partsText(p: NumParts): string {
  let t = p.sign + p.mant;
  if (p.sfx) t += ' ' + p.sfx;
  if (p.exp !== null) t += ` × 10${supText(p.exp)}`;
  return t;
}

/** Number as HTML (short by default). */
export function num(x: number, mode: NumMode = 'short'): string {
  return partsHtml(numParts(x, mode));
}

/** Number as plain text (short by default). */
export function numText(x: number, mode: NumMode = 'short'): string {
  return partsText(numParts(x, mode));
}

/** Counts (owned, overtones): grouped integers, never abbreviated below 10^6. */
export function count(n: number): string {
  const r = Math.max(0, Math.floor(n));
  return r < 1e6 ? groupInt(r) : num(r, 'short');
}

export function countText(n: number): string {
  const r = Math.max(0, Math.floor(n));
  return r < 1e6 ? groupInt(r) : numText(r, 'short');
}

/** Multipliers: "×2.4", "×8", "×128", "×12.3K". */
export function mult(x: number): string {
  return '×' + multBody(x, true);
}

export function multText(x: number): string {
  return '×' + multBody(x, false);
}

function multBody(x: number, html: boolean): string {
  if (!(x > 0) || !Number.isFinite(x)) return '1';
  if (x < 10) {
    const r = Math.round(x * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  }
  if (x < 1e4) return groupInt(Math.round(x));
  return html ? num(x, 'short') : numText(x, 'short');
}

/** "+38.6K per second" (readout), or "13.9K per second" (rows). */
export function rate(x: number, plus = false): string {
  return (plus ? '+' : '') + num(Math.max(0, x), 'short') + ' per second';
}

// ---------------------------------------------------------------------------
// Time (DESIGN 7.2)

/** "45s", "1m 14s", "6h 12m", "2d 3h". Seconds are rounded up so a wait never reads 0s. */
export function duration(seconds: number, roundUp = false): string {
  let s = Math.max(0, seconds);
  s = roundUp ? Math.ceil(s) : Math.round(s);
  if (s < 60) return `${Math.max(roundUp ? 1 : 0, s)}s`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r ? `${m}m ${r}s` : `${m}m`;
  }
  if (s < 86400) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  return h ? `${d}d ${h}h` : `${d}d`;
}

/** Time to afford: "in 1m 14s", "in over a day"; null when it will never come (no income). */
export function waitText(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds > 86400) return 'in over a day';
  return 'in ' + duration(seconds, true);
}

/** Spoken durations for flavour text: "six hours", "forty minutes", "two days". */
export function durationWords(seconds: number): string {
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const w = (n: number) => (n <= 12 ? words[n] : String(n));
  const s = Math.max(0, seconds);
  if (s < 90) return `${w(Math.max(1, Math.round(s)))} second${Math.round(s) === 1 ? '' : 's'}`;
  if (s < 5400) {
    const m = Math.round(s / 60);
    return `${w(m)} minute${m === 1 ? '' : 's'}`;
  }
  if (s < 129600) {
    const h = Math.round(s / 3600);
    return `${w(h)} hour${h === 1 ? '' : 's'}`;
  }
  const d = Math.round(s / 86400);
  return `${w(d)} day${d === 1 ? '' : 's'}`;
}

// ---------------------------------------------------------------------------
// Frequencies (DESIGN 7.3): "440 Hz", "3.1 mHz", "1.2 × 10⁻¹⁵ Hz". 3 significant figures, trimmed.

const HZ_UNITS: [number, string][] = [
  [1e6, 'MHz'],
  [1e3, 'kHz'],
  [1, 'Hz'],
  [1e-3, 'mHz'],
];
// Below 1 mHz: "1.19 × 10⁻¹⁰ Hz" (DESIGN 13.4), never µHz or nHz: the exponent is the point.

function trimSig(v: number, sig = 3): string {
  let s = v.toPrecision(sig);
  if (s.includes('e')) s = String(Number(s));
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

function hzParts(hz: number): { mant: string; unit: string; exp: number | null } {
  if (!(hz > 0) || !Number.isFinite(hz)) return { mant: '0', unit: 'Hz', exp: null };
  for (const [u, name] of HZ_UNITS) {
    if (hz >= u * 0.9995) {
      const v = hz / u;
      if (v >= 999.5 && u < 1e6) continue;
      return { mant: trimSig(v), unit: name, exp: null };
    }
  }
  let e = exp10(hz);
  let m = hz / Math.pow(10, e);
  if (Number(m.toPrecision(3)) >= 10) {
    e++;
    m = hz / Math.pow(10, e);
  }
  return { mant: trimSig(m, 3), unit: 'Hz', exp: e };
}

export function hz(x: number): string {
  const p = hzParts(x);
  if (p.exp === null) return `${p.mant} ${p.unit}`;
  return `${p.mant}${NNBSP}×${NNBSP}10<sup>${expString(p.exp)}</sup> ${p.unit}`;
}

export function hzText(x: number): string {
  const p = hzParts(x);
  if (p.exp === null) return `${p.mant} ${p.unit}`;
  return `${p.mant} × 10${supText(p.exp)} ${p.unit}`;
}

// ---------------------------------------------------------------------------
// Music

/** Share of the hum as a dynamic (DESIGN 5.7). */
export function dynamic(share: number): string {
  if (share >= 0.5) return 'ff';
  if (share >= 0.3) return 'f';
  if (share >= 0.15) return 'mf';
  if (share >= 0.07) return 'mp';
  if (share >= 0.02) return 'p';
  return 'pp';
}

/** "4 : 5 : 6 : 7" (a normal space either side of each colon). */
export function ratioLabel(ints: readonly number[]): string {
  return ints.join(' : ');
}

/** Roman numerals for movement numbers. */
export function roman(n: number): string {
  return ['', 'I', 'II', 'III', 'IV', 'V'][n] ?? String(n);
}

/** "Mode (3, 5)": square and circle read (m, n); the sphere reads (l, m). */
export function figureLabel(f: { shape: string; m: number; n: number; l?: number }): string {
  if (f.shape === 'sphere') return `(${f.l ?? f.n}, ${f.m})`;
  return `(${f.m}, ${f.n})`;
}

/**
 * The label with the square plate's variant (the two figures of one pair: difference − and
 * sum +), as the figure book writes it. HTML; the mark is muted (.fig-mark).
 */
export function figureLabelHtml(f: { shape: string; m: number; n: number; l?: number; variant?: number }): string {
  const base = figureLabel(f);
  if (f.shape !== 'square') return base;
  return `${base}<span class="fig-mark" aria-label="${(f.variant ?? 0) === 1 ? 'sum' : 'difference'}">${(f.variant ?? 0) === 1 ? '+' : '−'}</span>`;
}

/** Plain-text label for screen readers: "(1, 2), sum". */
export function figureLabelText(f: { shape: string; m: number; n: number; l?: number; variant?: number }): string {
  const base = figureLabel(f);
  if (f.shape !== 'square') return base;
  return `${base}, ${(f.variant ?? 0) === 1 ? 'sum' : 'difference'}`;
}
