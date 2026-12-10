// Number and duration formatting for the UI.
//
//   0.5 → "0.5"   12.34 → "12.3"   1234 → "1,234"   12345 → "12.3K"   4.56e6 → "4.56M"
//   ... up to decillions ("1.23Dc"), then scientific: "1.23e45".

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export const SUFFIX_NAMES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];

function trim(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Three significant digits, trailing zeros dropped. */
function sig3(x: number): string {
  if (x >= 100) return x.toFixed(0);
  if (x >= 10) return trim(x.toFixed(1));
  return trim(x.toFixed(2));
}

export interface FormatOptions {
  /** Show small numbers with decimals (rates). Default true. */
  decimals?: boolean;
}

export function format(x: number, opts: FormatOptions = {}): string {
  if (Number.isNaN(x)) return '0';
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '-∞';
  const neg = x < 0;
  const a = Math.abs(x);
  let s: string;
  if (a < 10) {
    s = opts.decimals === false ? Math.floor(a).toString() : a === 0 ? '0' : trim(a.toFixed(a < 1 ? 2 : 1));
  } else if (a < 1000) {
    s = opts.decimals === false || a >= 100 ? Math.floor(a).toString() : trim(a.toFixed(1));
  } else if (a < 1e4) {
    s = Math.floor(a).toLocaleString('en-US');
  } else {
    let e = Math.floor(Math.log10(a));
    let mant = a / Math.pow(10, e);
    // rounding can push 9.995 → 10.0
    if (Number(sig3(mant)) >= 10) {
      e += 1;
      mant /= 10;
    }
    const group = Math.floor(e / 3);
    if (group < SUFFIXES.length) {
      const v = a / Math.pow(1000, group);
      let txt = sig3(v);
      let g = group;
      if (Number(txt) >= 1000 && g + 1 < SUFFIXES.length) {
        g += 1;
        txt = sig3(a / Math.pow(1000, g));
      }
      s = txt + SUFFIXES[g];
    } else {
      s = `${trim(mant.toFixed(2))}e${e}`;
    }
  }
  return neg ? `-${s}` : s;
}

/** Integer-only variant (counts: owned voices, overtones). */
export function formatInt(x: number): string {
  return format(Math.floor(x), { decimals: false });
}

/** Rate, e.g. "12.3K/s". */
export function formatRate(x: number): string {
  return `${format(x)}/s`;
}

/** Duration: "45s", "3m 20s", "1h 05m", "2d 3h". */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const s = Math.floor(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${String(m % 60).padStart(2, '0')}m`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}

/** Clock style for timelines: "1:05:09" / "4:09". */
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Frequency: "440 Hz", "3.3 mHz", "1.6e-15 Hz". */
export function formatHz(hz: number): string {
  if (!(hz > 0)) return '—';
  if (hz >= 1000) return `${trim((hz / 1000).toFixed(2))} kHz`;
  if (hz >= 1) return `${trim(hz.toFixed(hz >= 100 ? 0 : 1))} Hz`;
  if (hz >= 1e-3) return `${trim((hz * 1000).toFixed(1))} mHz`;
  if (hz >= 1e-6) return `${trim((hz * 1e6).toFixed(1))} µHz`;
  if (hz >= 1e-9) return `${trim((hz * 1e9).toFixed(1))} nHz`;
  const e = Math.floor(Math.log10(hz));
  return `${trim((hz / Math.pow(10, e)).toFixed(2))}e${e} Hz`;
}
