// Words and small numbers for the later movements (DESIGN 8 voice, 7.1 numbers, 13.3-13.6).

import * as G from '../../game';
import { duration } from '../format';

// ---------------------------------------------------------------------------
// Stations

/** The live reading beside a lifted marker (DESIGN 13.3). */
export function hearingWord(q: number): string {
  if (q >= 0.85) return 'hears nearly everything';
  if (q >= 0.5) return 'hears well';
  if (q >= 0.25) return 'hears a little';
  return 'on a still line';
}

export const pct = (q: number) => Math.round(Math.max(0, Math.min(1, q)) * 100);

/** The voice each phenomenon feeds, as a noun in a sentence ("the choir ×3.3"). */
export const VOICE_NOUN: Record<G.VoiceId, string> = {
  fork: 'the fork', glass: 'the glass', string: 'the monochord', bowl: 'the bowl', pipe: 'the pipe', bell: 'the bell',
  choir: 'the choir', nave: 'the nave', whale: 'the whale', storm: 'the thunderhead', earth: 'the Earth’s hum',
  sun: 'the Sun', pulsar: 'the pulsar', perseus: 'Perseus', first: 'the first sound',
};

/** A phenomenon as the object of "Record … first." */
export const PHENOMENON_OBJECT: Record<G.PhenomenonId, string> = {
  evensong: 'evensong',
  impulse: 'the impulse response',
  whalesong: 'whale song',
  infrasound: 'infrasound',
  hum: 'the hum',
};

/** What a station is listening for, said short (the detail line of an unheard phenomenon). */
export const LISTENING_FOR: Record<G.PhenomenonId, string> = {
  evensong: 'A choir in a stone church, and the room answering.',
  impulse: 'One sharp sound, and the whole decay of a room.',
  whalesong: 'Blue whales, heard across an ocean basin.',
  infrasound: 'A thunderhead, felt as pressure too slow to hear.',
  hum: 'The planet’s free oscillations, never silent.',
};

export function heardTimes(n: number): string {
  if (n <= 0) return 'not yet heard';
  if (n === 1) return 'heard once';
  if (n === 2) return 'heard twice';
  return `heard ${n.toLocaleString('en-US')} times`;
}

const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
export const ordinal = (n: number) => ORD[n] ?? `${n}th`;

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
export const countWord = (n: number) => WORDS[n] ?? String(n);

/** Multipliers per DESIGN 7.1: two decimals below 2, one below 10, then whole and grouped. */
export function multPlain(x: number): string {
  if (!(x > 0) || !Number.isFinite(x)) return '×1';
  if (x < 2) return '×' + x.toFixed(2);
  if (x < 10) return '×' + x.toFixed(1);
  if (x < 1e6) return '×' + Math.round(x).toLocaleString('en-US');
  const e = Math.floor(Math.log10(x));
  return `×${(x / 10 ** e).toFixed(2)} × 10${sup(e)}`;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function sup(e: number): string {
  return (e < 0 ? '⁻' : '') + String(Math.abs(e)).split('').map((d) => SUP[Number(d)]).join('');
}

/** Product of an upgrade effect over the owned upgrades (the engine keeps these private). */
export function upgradeMult(s: G.GameState, kind: 'stationSpeed' | 'recordingMult'): number {
  let m = 1;
  for (const u of G.UPGRADES) {
    if (!s.upgrades.includes(u.id)) continue;
    for (const e of u.effects as { kind: string; mult?: number }[]) if (e.kind === kind && e.mult) m *= e.mult;
  }
  return m;
}

export function ownsUpgrade(s: G.GameState, id: string): boolean {
  return s.upgrades.includes(id);
}

/** "1m at full hearing" for the target chooser (true seconds, with the speed upgrades). */
export function atFullHearing(seconds: number, speed: number): string {
  return `${duration(seconds / Math.max(1e-9, speed))} at full hearing`;
}

// ---------------------------------------------------------------------------
// Depth: frequencies and periods (DESIGN 13.4)

const MINUS = '−';
const NNBSP = ' ';

function sigFig(v: number, sig: number): string {
  // toPrecision keeps trailing zeros ("4.0"), never goes exponential in our ranges
  const s = v.toPrecision(sig);
  return s.includes('e') ? String(Number(s)) : s;
}

/**
 * A frequency for the sounding line. ≥ 1 Hz: "261.63 Hz", "32.7 Hz"; 1 mHz to 1 Hz: "4.0 mHz";
 * below: "1.19 × 10<sup>−10</sup> Hz" with a true minus inside a real sup.
 */
export function freqParts(hz: number, sig = 3): { html: string; text: string } {
  if (!(hz > 0) || !Number.isFinite(hz)) return { html: '0 Hz', text: '0 hertz' };
  if (Math.abs(hz - G.MIDDLE_C_HZ) < 1e-6) return { html: '261.63 Hz', text: '261.63 hertz' };
  if (hz >= 1) {
    const t = hz >= 1000 ? Math.round(hz).toLocaleString('en-US') : sigFig(hz, sig);
    return { html: `${t} Hz`, text: `${t} hertz` };
  }
  if (hz >= 1e-3) {
    const t = sigFig(hz * 1000, sig);
    return { html: `${t} mHz`, text: `${t} millihertz` };
  }
  let e = Math.floor(Math.log10(hz));
  let m = hz / 10 ** e;
  if (Number(m.toFixed(sig - 1)) >= 10) {
    e += 1;
    m = hz / 10 ** e;
  }
  const mant = m.toFixed(sig - 1);
  const exp = e < 0 ? MINUS + String(-e) : String(e);
  return {
    html: `${mant}${NNBSP}×${NNBSP}10<sup>${exp}</sup> Hz`,
    text: `${mant} times 10 to the minus ${-e} hertz`,
  };
}

const YEAR = 365.25 * 86400;

/**
 * The human handle on a frequency: "every 4 minutes", "every 33 years", "every 17 million years";
 * at a cycle a second or faster, "261 cycles a second". `sig` significant figures (2 on the
 * landmark rows, 3 in the header), whole numbers below 10. Returns HTML: past a thousand billion
 * years it is "every 4.9 × 10<sup>21</sup> years".
 */
export function periodWords(hz: number, sig = 2): string {
  if (!(hz > 0) || !Number.isFinite(hz)) return '';
  if (hz >= 1) {
    const c = Math.floor(hz);
    return `${c.toLocaleString('en-US')} cycle${c === 1 ? '' : 's'} a second`;
  }
  const sec = 1 / hz;
  let u: number, one: string, many: string;
  if (sec < 90) [u, one, many] = [1, 'second', 'seconds'];
  else if (sec < 90 * 60) [u, one, many] = [60, 'minute', 'minutes'];
  else if (sec < 36 * 3600) [u, one, many] = [3600, 'hour', 'hours'];
  else if (sec < 1.5 * YEAR) [u, one, many] = [86400, 'day', 'days'];
  else if (sec < 1e6 * YEAR) [u, one, many] = [YEAR, 'year', 'years'];
  else if (sec < 1e9 * YEAR) [u, one, many] = [YEAR * 1e6, 'million years', 'million years'];
  else if (sec < 1e12 * YEAR) [u, one, many] = [YEAR * 1e9, 'billion years', 'billion years'];
  else {
    // Past a thousand billion years the words stop helping: years in powers of ten (HTML).
    const y = sec / YEAR;
    const e = Math.floor(Math.log10(y));
    const m = (y / Math.pow(10, e)).toFixed(1);
    return `every ${m} × 10<sup>${e}</sup> years`;
  }
  const v = sec / u;
  const n = v < 10 ? Math.max(1, Math.round(v)) : Number(v.toPrecision(sig));
  const t = n >= 1000 ? Math.round(n).toLocaleString('en-US') : String(n);
  return `every ${t} ${n === 1 ? one : many}`;
}

/** Landmarks on the sounding line (the voices come from depthView; middle C is the top). */
export interface Landmark {
  depth: number;
  name: string;
  voice: G.VoiceId | null;
}

export const LANDMARKS: Landmark[] = [
  { depth: 0, name: 'middle C', voice: null },
  { depth: 16, name: 'the Sun', voice: 'sun' },
  { depth: 38, name: 'a pulsar', voice: 'pulsar' },
  { depth: G.DESCENT.perseus, name: 'Perseus', voice: 'perseus' },
];

/** What the caption says while a descent passes a landmark (DESIGN 13.4). */
export const PASSING: Record<number, string> = {
  16: 'Sixteen octaves down: the Sun.',
  38: 'Thirty-eight: a pulsar.',
  57: 'Fifty-seven: Perseus.',
};

export function octavesLabel(n: number): string {
  return n === 1 ? 'octave' : 'octaves';
}
