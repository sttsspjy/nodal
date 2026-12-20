// Every word the player reads, in one place. The engine keeps its internal names (voices,
// overtones, modes, movements); this file says what the player sees instead. See
// docs/GLOSSARY.md for the full old → new table.

import * as G from '../game';

// ---------------------------------------------------------------------------
// Currencies

export const NOTES = 'notes';
export const GEMS = 'gems';

// ---------------------------------------------------------------------------
// Stages (engine: movements)

export interface StageCopy {
  n: 1 | 2 | 3;
  name: string;
  /** One line, verb first, on the stage's intro card. */
  goal: string;
}

export const STAGES: Record<1 | 2 | 3, StageCopy> = {
  1: { n: 1, name: 'Workshop', goal: 'Buy instruments and find new patterns.' },
  2: { n: 2, name: 'Earth', goal: 'Put mics on the bright spots to record sounds.' },
  3: { n: 3, name: 'Space', goal: 'Dive deeper and deeper. Every level down makes all notes count for more.' },
};

export function stageLabel(m: number): string {
  const s = STAGES[(m as 1 | 2 | 3)] ?? STAGES[1];
  return `Stage ${s.n}: ${s.name}`;
}

// ---------------------------------------------------------------------------
// Instruments (engine: voices)

export type IconName =
  | 'fork' | 'glass' | 'harp' | 'bowl' | 'organ' | 'bell' | 'choir' | 'cathedral' | 'whale' | 'storm' | 'earth'
  | 'sun' | 'pulsar' | 'blackhole' | 'bang';

export interface InstrumentCopy {
  name: string;
  icon: IconName;
  /** Tile colour behind the icon: a quiet wash of the stage's tint. */
  color: string;
  /** The icon's colour on that tile. */
  ink: string;
}

const W_TILE = 'rgb(242 196 109 / 0.15)';
const W_INK = '#f2c46d';
const E_TILE = 'rgb(95 201 185 / 0.16)';
const E_INK = '#7fd8ca';
const S_TILE = 'rgb(157 192 242 / 0.16)';
const S_INK = '#b8d0f5';

export const INSTRUMENTS: Record<G.VoiceId, InstrumentCopy> = {
  fork: { name: 'Tuning fork', icon: 'fork', color: W_TILE, ink: W_INK },
  glass: { name: 'Wine glass', icon: 'glass', color: W_TILE, ink: W_INK },
  string: { name: 'Harp', icon: 'harp', color: W_TILE, ink: W_INK },
  bowl: { name: 'Singing bowl', icon: 'bowl', color: W_TILE, ink: W_INK },
  pipe: { name: 'Organ', icon: 'organ', color: W_TILE, ink: W_INK },
  bell: { name: 'Big bell', icon: 'bell', color: W_TILE, ink: W_INK },
  choir: { name: 'Choir', icon: 'choir', color: E_TILE, ink: E_INK },
  nave: { name: 'Cathedral', icon: 'cathedral', color: E_TILE, ink: E_INK },
  whale: { name: 'Whale', icon: 'whale', color: E_TILE, ink: E_INK },
  storm: { name: 'Thunderstorm', icon: 'storm', color: E_TILE, ink: E_INK },
  earth: { name: 'Earth', icon: 'earth', color: E_TILE, ink: E_INK },
  sun: { name: 'Sun', icon: 'sun', color: S_TILE, ink: S_INK },
  pulsar: { name: 'Pulsar', icon: 'pulsar', color: S_TILE, ink: S_INK },
  perseus: { name: 'Black hole', icon: 'blackhole', color: S_TILE, ink: S_INK },
  first: { name: 'Big Bang', icon: 'bang', color: S_TILE, ink: S_INK },
};

export function instrumentName(id: G.VoiceId): string {
  return INSTRUMENTS[id]?.name ?? id;
}

/** What it takes to unlock an instrument, in a few words. */
export function unlockText(id: G.VoiceId): string {
  const u = G.VOICE_BY_ID[id].unlock;
  switch (u.kind) {
    case 'start':
      return '';
    case 'earned':
      return `Unlocks at ${shortWords(u.amount)} ${NOTES}`;
    case 'capture':
      return `Unlocks when you record ${SOUNDS[u.phenomenon].name.toLowerCase()}`;
    case 'depth':
      return `Unlocks at depth ${u.depth}`;
    case 'final':
      return `Unlocks at depth ${u.depth} with a ${instrumentName(u.requires).toLowerCase()}`;
  }
}

// ---------------------------------------------------------------------------
// Sounds to record in Stage 2 (engine: phenomena) and the mics (engine: stations)

export const SOUNDS: Record<G.PhenomenonId, { name: string; icon: IconName }> = {
  evensong: { name: 'Choir singing', icon: 'choir' },
  impulse: { name: 'Church echo', icon: 'cathedral' },
  whalesong: { name: 'Whale song', icon: 'whale' },
  infrasound: { name: 'Storm rumble', icon: 'storm' },
  hum: { name: 'Earth hum', icon: 'earth' },
};

/** How well a mic hears at its spot, as a word. */
export function signalWord(q: number): string {
  if (q >= 0.85) return 'Great spot';
  if (q >= 0.5) return 'Good spot';
  if (q >= 0.25) return 'Weak spot';
  return 'Dead spot';
}

// ---------------------------------------------------------------------------
// Upgrades (engine: overtone upgrades, the harmonic tree)

export interface UpgradeCopy {
  name: string;
  /** What it does, plainly. */
  text: string;
  icon: 'boost' | 'hand' | 'cart' | 'note' | 'clock' | 'gem' | 'mic' | 'star' | 'down' | 'ring' | 'pattern';
}

export const UPGRADE_COPY: Record<string, UpgradeCopy> = {
  h2: { name: 'Double up', text: 'Everything makes 2× more notes.', icon: 'boost' },
  arm1: { name: 'Auto-play', text: 'Plays the plate for you at 30% power. Holding still goes to 100%.', icon: 'hand' },
  h3: { name: 'Stronger patterns', text: 'Notes ×1.5, and each new pattern gives ×2.25 instead of ×2.', icon: 'pattern' },
  autoWorkshop: { name: 'Auto-buy: Workshop', text: 'Buys Workshop instruments for you.', icon: 'cart' },
  rosin: { name: 'Longer ring', text: 'The plate keeps ringing 60% longer after you let go. Holding adds 25% more.', icon: 'ring' },
  h4: { name: 'Triple up', text: 'Everything makes 3× more notes.', icon: 'boost' },
  sympathetic: { name: 'Away bonus', text: 'Earn the full amount while you are away (not half). Start each run with 300 notes.', icon: 'clock' },
  autoModes: { name: 'Auto-buy: Patterns', text: 'Buys the next pattern as soon as you can afford it.', icon: 'cart' },
  h5: { name: 'New notes: E and A', text: 'Unlocks 4 new notes for chords. Notes ×1.5.', icon: 'note' },
  workshopVoices: { name: 'Workshop ×5', text: 'Workshop instruments make 5× more.', icon: 'boost' },
  autoTune: { name: 'Auto-tune', text: 'Picks the best chord for your instruments, all the time.', icon: 'note' },
  h6: { name: 'Patterns ×2.5', text: 'Each new pattern gives ×2.5. Notes ×2.', icon: 'pattern' },
  arm2: { name: 'Auto-play 45%', text: 'Auto-play works at 45% power.', icon: 'hand' },
  resonantOvertones: { name: 'More gems', text: 'Get 50% more gems when you start over.', icon: 'gem' },
  h7: { name: 'New notes: B♭ and more', text: 'Unlocks 4 new notes for chords. Notes ×1.5.', icon: 'note' },
  array: { name: 'Smart mics', text: 'Mics move to the best spots on their own and record 50% faster.', icon: 'mic' },
  h8: { name: 'Bigger chords', text: 'Chords give 50% more. Notes ×2.', icon: 'note' },
  autoEarth: { name: 'Auto-buy: Earth', text: 'Buys Earth instruments for you.', icon: 'cart' },
  station3: { name: 'Extra mic', text: 'One more mic.', icon: 'mic' },
  h9: { name: 'New notes: D and more', text: 'Unlocks 5 new notes for chords. Notes ×1.5.', icon: 'note' },
  archive: { name: 'Better recordings', text: 'Recordings count double. Mics record 50% faster.', icon: 'mic' },
  h10: { name: 'Bigger milestones', text: 'Every milestone gives ×2.5 instead of ×2.', icon: 'star' },
  arm3: { name: 'Auto-play 60%', text: 'Auto-play works at 60% power.', icon: 'hand' },
  earthVoices: { name: 'Earth ×5', text: 'Earth instruments make 5× more.', icon: 'boost' },
  h11: { name: 'New notes: in-betweens', text: 'Unlocks 4 notes between the piano keys. Notes ×1.5.', icon: 'note' },
  autoSky: { name: 'Auto-buy: Space', text: 'Buys Space instruments for you.', icon: 'cart' },
  h12: { name: 'Stronger playing', text: 'Holding the plate adds 50% more. Notes ×2.', icon: 'hand' },
  longSustain: { name: 'Longest ring', text: 'The plate rings twice as long. 50% more gems.', icon: 'ring' },
  h13: { name: 'New notes: 3 more', text: 'Unlocks 3 new notes for chords. Notes ×1.5.', icon: 'note' },
  skyVoices: { name: 'Space ×5', text: 'Space instruments make 5× more.', icon: 'boost' },
  h14: { name: 'Deeper dives', text: 'Each level of depth counts for a bit more. Notes ×2.', icon: 'down' },
  h15: { name: 'New notes: the last 3', text: 'Unlocks the last 3 notes. Notes ×1.5.', icon: 'note' },
  h16: { name: 'Quadruple up', text: 'Everything makes 4× more notes.', icon: 'boost' },
};

export function upgradeName(id: string): string {
  return UPGRADE_COPY[id]?.name ?? id;
}

// ---------------------------------------------------------------------------
// Chords

export const CHORD_NAMES: Record<string, string> = {
  octave: 'Octave',
  fifth: 'Power chord',
  fourth: 'Fourth',
  open: 'Open chord',
  sus4: 'Sus chord',
  major: 'Major chord',
  minor: 'Minor chord',
  sixth: 'Sixth chord',
  harm7: 'Barbershop chord',
  subminor: 'Blue minor',
  dim: 'Spooky chord',
  maj7: 'Major 7th',
  min7: 'Minor 7th',
  quartal: 'Stacked fourths',
  pentatonic: 'Five-note scale',
  ninth: '9th chord',
  neutral: 'In-between chord',
  otonal: 'Big bright chord',
  tridecimal: 'Odd sixth chord',
  series: 'Full harmony',
};

export function chordName(id: string): string {
  return CHORD_NAMES[id] ?? id;
}

// ---------------------------------------------------------------------------
// Notes (engine: just-intonation ratios over the fundamental)

/** The nearest piano key for a ratio over C. Several ratios share a key; that is fine. */
const KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function noteName(ratio: string): string {
  const [n, d] = ratio.split('/').map(Number);
  if (!(n > 0 && d > 0)) return '?';
  const cents = 1200 * Math.log2(n / d);
  const step = Math.round(cents / 100);
  if (step >= 12) return 'High C';
  return KEYS[((step % 12) + 12) % 12];
}

/** A colour per note (by its nearest key), for the chips. */
const NOTE_COLORS = ['#F2C46D', '#EDB978', '#E3AE86', '#D6A596', '#C39FA8', '#AE9CBA', '#9C9FCB', '#8FA8D8', '#88B5DD', '#7FC2D6', '#73CCC6', '#5FC9B9'];

export function noteColor(ratio: string): string {
  const [n, d] = ratio.split('/').map(Number);
  if (!(n > 0 && d > 0)) return '#8E8E93';
  const step = Math.round(1200 * Math.log2(n / d) / 100);
  if (step >= 12) return NOTE_COLORS[0];
  return NOTE_COLORS[((step % 12) + 12) % 12];
}

// ---------------------------------------------------------------------------
// Numbers

// The usual idle-game names: thousand, million, billion, trillion, quadrillion, quintillion,
// sextillion, septillion, octillion, nonillion, decillion, then undecillion (Ud) and on to
// vigintillion (Vg). Past 10^65 the number falls back to 1.23e66.
const SFX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td', 'Qad', 'Qid', 'Sxd', 'Spd', 'Ocd', 'Nod', 'Vg'];

/** 478.6M, 12.3K, 9, 0.6, 1.2Sp. Plain text. */
export function short(x: number): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '0';
  const a = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (a < 10) {
    const r = Math.round(a * 10) / 10;
    return sign + (Number.isInteger(r) ? String(r) : r.toFixed(1));
  }
  if (a < 1000) return sign + String(Math.round(a));
  let tier = Math.floor(Math.log10(a) / 3);
  if (tier < SFX.length) {
    let m = a / Math.pow(1000, tier);
    let s = m >= 100 ? m.toFixed(0) : m >= 10 ? m.toFixed(1) : m.toFixed(2);
    if (Number(s) >= 1000) {
      tier++;
      if (tier < SFX.length) {
        m = a / Math.pow(1000, tier);
        s = m.toFixed(2);
      }
    }
    if (tier < SFX.length) return sign + trimZeros(s) + SFX[tier];
  }
  const e = Math.floor(Math.log10(a));
  return `${sign}${(a / Math.pow(10, e)).toFixed(2)}e${e}`;
}

/** The big number: 12,345 below a million, then 4 figures: 478.6M, 12.35B, 1.235T. */
export function big(x: number): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '0';
  const a = Math.max(0, x);
  if (a < 1e6) return Math.floor(a).toLocaleString('en-US');
  let tier = Math.floor(Math.log10(a) / 3);
  if (tier < SFX.length) {
    const m = a / Math.pow(1000, tier);
    const s = m >= 100 ? m.toFixed(1) : m >= 10 ? m.toFixed(2) : m.toFixed(3);
    if (Number(s) < 1000) return s + SFX[tier];
    tier++;
    if (tier < SFX.length) return (a / Math.pow(1000, tier)).toFixed(3) + SFX[tier];
  }
  const e = Math.floor(Math.log10(a));
  return `${(a / Math.pow(10, e)).toFixed(3)}e${e}`;
}

// Full names for the tiers past a trillion: "Qa" or "Sxd" means nothing to most people, so the
// places with room (the score, the rate, the away card) spell them out.
const WORDS = [
  '', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion',
  'septillion', 'octillion', 'nonillion', 'decillion', 'undecillion', 'duodecillion', 'tredecillion',
  'quattuordecillion', 'quindecillion', 'sexdecillion', 'septendecillion', 'octodecillion',
  'novemdecillion', 'vigintillion',
];
const FIRST_WORD_TIER = 5; // quadrillion; M, B and T stay as letters

function splitWord(s: string): { n: string; word: string } {
  const m = /^(−?[\d.,]+)([A-Za-z]+)$/.exec(s);
  const i = m ? SFX.indexOf(m[2]) : -1;
  return m && i >= FIRST_WORD_TIER ? { n: m[1], word: WORDS[i] } : { n: s, word: '' };
}

/** The score, split: "478.6M" / "" below a quadrillion, then "1.234" / "quadrillion". */
export function bigParts(x: number): { n: string; word: string } {
  return splitWord(big(x));
}

/** short(), with the full name past a trillion: "5.92 septendecillion". For lines with room. */
export function shortWords(x: number): string {
  const p = splitWord(short(x));
  return p.word ? `${p.n} ${p.word}` : p.n;
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Whole counts: 1,234 below a million, then short. */
export function countStr(n: number): string {
  const r = Math.max(0, Math.floor(n));
  return r < 1e6 ? r.toLocaleString('en-US') : short(r);
}

/** ×2, ×1.25, ×12.3K */
export function times(x: number): string {
  if (!(x > 0) || !Number.isFinite(x)) return '×1';
  if (x < 10) {
    const r = Math.round(x * 100) / 100;
    return '×' + String(r);
  }
  return '×' + short(x);
}

/** 45s, 3m 12s, 2h 5m */
export function timeStr(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  if (s < 60) return `${s}s`;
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
