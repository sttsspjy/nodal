// Nodal: all content and balance numbers live here. The pacing simulator
// (sim/run.ts) was used to tune them; see docs/GAME.md for the reasoning.

import type { AutoKey, Movement, PhenomenonId, VoiceId } from './types';

export const SAVE_VERSION = 1;

/** Hard ceiling for every stored number. Nothing in normal play gets near it. */
export const MAX_NUMBER = 1e300;

// ---------------------------------------------------------------------------
// Voices

export type VoiceUnlock =
  | { kind: 'start' }
  | { kind: 'earned'; amount: number }
  | { kind: 'capture'; phenomenon: PhenomenonId }
  | { kind: 'depth'; depth: number }
  | { kind: 'final'; depth: number; requires: VoiceId };

export interface VoiceDef {
  id: VoiceId;
  name: string;
  movement: Movement;
  baseCost: number;
  growth: number;
  /** Resonance per second per unit before multipliers. */
  baseOutput: number;
  unlock: VoiceUnlock;
  /** Real-world frequency in Hz, for flavour and audio hints. */
  hz: number;
  hzLabel: string;
  flavor: string;
}

export const VOICES: VoiceDef[] = [
  {
    id: 'fork', name: 'Tuning fork', movement: 1,
    baseCost: 10, growth: 1.12, baseOutput: 0.125,
    unlock: { kind: 'start' }, hz: 440, hzLabel: '440 Hz',
    flavor: 'Invented in 1711 by John Shore, trumpeter to Handel. The two tines swing in opposition, so the stem barely moves and the tone rings out almost pure.',
  },
  {
    id: 'glass', name: 'Wine glass', movement: 1,
    baseCost: 200, growth: 1.14, baseOutput: 1,
    unlock: { kind: 'earned', amount: 80 }, hz: 900, hzLabel: '~900 Hz',
    flavor: 'A wet finger sticks and slips on the rim hundreds of times a second, the same stick-slip motion as a violin bow. Benjamin Franklin built a glass armonica of nested bowls in 1761.',
  },
  {
    id: 'string', name: 'Monochord', movement: 1,
    baseCost: 4e3, growth: 1.16, baseOutput: 8,
    unlock: { kind: 'earned', amount: 1600 }, hz: 196, hzLabel: '196 Hz',
    flavor: 'One string over a sliding bridge: stop it at half its length and it sounds the octave, at two thirds the fifth. The Pythagoreans heard ratios with it.',
  },
  {
    id: 'bowl', name: 'Singing bowl', movement: 1,
    baseCost: 8e4, growth: 1.18, baseOutput: 64,
    unlock: { kind: 'earned', amount: 3.2e4 }, hz: 220, hzLabel: '~220 Hz',
    flavor: 'No bowl is perfectly round, so each of its modes splits into two close frequencies. The slow wah-wah you hear is those twins beating: the bowl’s own imperfection, made audible.',
  },
  {
    id: 'pipe', name: 'Organ pipe', movement: 1,
    baseCost: 1.6e6, growth: 1.2, baseOutput: 512,
    unlock: { kind: 'earned', amount: 6.4e5 }, hz: 32.7, hzLabel: '32 Hz to 8 kHz',
    flavor: 'An open pipe is half a wavelength long. A 16-foot pipe sounds low C at about 32 Hz; the smallest pipes, a couple of centimetres of speaking length, reach 8 kHz.',
  },
  {
    id: 'bell', name: 'Bronze bell', movement: 1,
    baseCost: 3.2e7, growth: 1.22, baseOutput: 4096,
    unlock: { kind: 'earned', amount: 1.3e7 }, hz: 110, hzLabel: 'strike tone + hum',
    flavor: 'A tuned bell sounds hum, prime, tierce, quint and nominal at once. The hum lies an octave below the strike note; the tierce is a minor third, which is why bells sound faintly sad.',
  },
  {
    id: 'choir', name: 'Choir', movement: 2,
    baseCost: 1e12, growth: 1.2, baseOutput: 3e7,
    unlock: { kind: 'capture', phenomenon: 'evensong' }, hz: 220, hzLabel: 'voices',
    flavor: 'No two singers are ever exactly in tune or in time. That spread of a few cents and milliseconds is what makes forty voices sound like a choir instead of one loud singer.',
  },
  {
    id: 'nave', name: 'Cathedral nave', movement: 2,
    baseCost: 3e13, growth: 1.22, baseOutput: 9e7,
    unlock: { kind: 'capture', phenomenon: 'impulse' }, hz: 0, hzLabel: 'reverberation',
    flavor: 'A great stone nave can hold a note for eight seconds or more. Wallace Sabine turned that into a number around 1900: reverberation time = 0.161 · volume / absorption.',
  },
  {
    id: 'whale', name: 'Whale song', movement: 2,
    baseCost: 1e15, growth: 1.24, baseOutput: 3e8,
    unlock: { kind: 'capture', phenomenon: 'whalesong' }, hz: 20, hzLabel: '10–40 Hz',
    flavor: 'Blue whales moan at 10 to 40 Hz. About a kilometre down, the SOFAR channel traps low sound at the ocean’s speed-of-sound minimum, and a call can cross an ocean basin.',
  },
  {
    id: 'storm', name: 'Thunderhead', movement: 2,
    baseCost: 3e16, growth: 1.26, baseOutput: 9e8,
    unlock: { kind: 'capture', phenomenon: 'infrasound' }, hz: 1, hzLabel: 'infrasound',
    flavor: 'Storms radiate infrasound below 20 Hz that no ear can hear. The microbarometer arrays built to detect nuclear tests also pick up thunderheads, meteors and volcanoes thousands of kilometres away.',
  },
  {
    id: 'earth', name: 'The Earth’s hum', movement: 2,
    baseCost: 1e18, growth: 1.28, baseOutput: 3e9,
    unlock: { kind: 'capture', phenomenon: 'hum' }, hz: 0.005, hzLabel: '3–7 mHz',
    flavor: 'The Earth never stops ringing. Ocean waves keep its free oscillations going at 2 to 7 millihertz: a hum first pulled out of seismometer records in 1998.',
  },
  {
    id: 'sun', name: 'The Sun', movement: 3,
    baseCost: 1e28, growth: 1.26, baseOutput: 1e15,
    unlock: { kind: 'depth', depth: 16 }, hz: 0.0033, hzLabel: '~3 mHz',
    flavor: 'Convection rings the Sun with millions of sound modes near 3 mHz, so its surface rises and falls every five minutes. Robert Leighton found the five-minute oscillation in 1960.',
  },
  {
    id: 'pulsar', name: 'Pulsar', movement: 3,
    baseCost: 1e35, growth: 1.28, baseOutput: 3e18,
    unlock: { kind: 'depth', depth: 38 }, hz: 11, hzLabel: '1–700 Hz; nHz timing',
    flavor: 'A pulsar ticks up to 700 times a second, steady as an atomic clock. Timing dozens of them lets astronomers listen at nanohertz, where in 2023 they found evidence of a gravitational-wave background.',
  },
  {
    id: 'perseus', name: 'Perseus B-flat', movement: 3,
    baseCost: 1e41, growth: 1.3, baseOutput: 3e21,
    unlock: { kind: 'depth', depth: 57 }, hz: 3.2e-15, hzLabel: '~10⁻¹⁵ Hz',
    flavor: 'In 2003 the Chandra telescope found pressure ripples spreading through the gas of the Perseus cluster from its central black hole: a B-flat 57 octaves below middle C, one cycle every ten million years.',
  },
  {
    id: 'first', name: 'The first sound', movement: 3,
    baseCost: 1e43, growth: 1.35, baseOutput: 1e22,
    unlock: { kind: 'final', depth: 57, requires: 'perseus' }, hz: 4e-14, hzLabel: 'baryon acoustic oscillation',
    flavor: 'For 380,000 years sound crossed the young universe’s plasma. When the light broke free the pattern froze into the cosmic microwave background, whose peaks fall like the harmonics of one fundamental.',
  },
];

export const VOICE_BY_ID: Record<VoiceId, VoiceDef> = Object.fromEntries(VOICES.map((v) => [v.id, v])) as Record<VoiceId, VoiceDef>;

/** Owned counts that multiply a voice's output. */
export const MILESTONES = [25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000];
export const MILESTONE_MULT = 2;

// ---------------------------------------------------------------------------
// Bowing

export const BOW = {
  /** Spring natural frequency (rad/s) for the rise while the bow is in contact. */
  omega: 2 * Math.PI * 0.9,
  /** Spring damping ratio (slight overshoot: the plate "catches"). */
  zeta: 0.6,
  /** Ring-down time constant (s) after release. */
  tauRing: 1.6,
  /** Flat bow output (resonance/s at amp 1) before global multipliers. */
  flat: 0.5,
  /** Fraction of voice production added by bowing at amp 1. */
  frac: 0.5,
  maxAmp: 1.5,
};

// ---------------------------------------------------------------------------
// Modes (figures)

export interface ModeCurve {
  base: number;
  a: number;
  b: number;
}

/** cost of reaching mode k+1 from k = base · a^k · b^(k(k−1)/2) */
export const MODE_CURVE: Record<Movement, ModeCurve> = {
  1: { base: 50, a: 12, b: 1.05 },
  2: { base: 1e11, a: 14, b: 1.15 },
  3: { base: 1e12, a: 14, b: 1.15 },
};
export const MODE_MULT = 2;

/** Movement I mode thresholds that unlock tuning/ratios the first time they are reached. */
export const MODE_UNLOCKS: { mode: number; feature?: 'tuning'; ratios?: string[] }[] = [
  { mode: 2, feature: 'tuning', ratios: ['2/1'] },
  { mode: 3, ratios: ['3/2'] },
  { mode: 5, ratios: ['4/3'] },
];

// ---------------------------------------------------------------------------
// Tuning

export interface RatioDef {
  id: string;
  name: string;
}

export const RATIO_NAMES: Record<string, string> = {
  '1/1': 'unison',
  '2/1': 'octave',
  '3/2': 'perfect fifth',
  '4/3': 'perfect fourth',
  '5/4': 'major third',
  '6/5': 'minor third',
  '5/3': 'major sixth',
  '8/5': 'minor sixth',
  '7/4': 'harmonic seventh',
  '7/6': 'septimal minor third',
  '7/5': 'septimal tritone',
  '8/7': 'septimal whole tone',
  '9/8': 'major whole tone',
  '9/5': 'just minor seventh',
  '16/9': 'Pythagorean minor seventh',
  '9/7': 'septimal major third',
  '10/9': 'minor whole tone',
  '11/8': 'undecimal tritone',
  '11/6': 'undecimal neutral seventh',
  '11/9': 'neutral third',
  '12/11': 'neutral second',
  '13/8': 'tridecimal neutral sixth',
  '13/10': 'tridecimal major third',
  '16/13': 'tridecimal neutral third',
  '15/8': 'major seventh',
  '16/15': 'minor second',
  '45/32': 'tritone',
};

/** Pair consonance = 2^(−(TenneyHeight − 1)/EPS). */
export const CONSONANCE_EPS = 4;
/** Chord multiplier = 1 + alpha · (notes − 1) · meanPairConsonance. */
export const CHORD_ALPHA = 0.5;

export interface ChordDef {
  id: string;
  name: string;
  ints: number[];
  /** Permanent ×bonus once discovered. */
  found: number;
  /** Extra ×bonus while the chord is sounding. */
  held: number;
  hint: string;
}

export const CHORDS: ChordDef[] = [
  { id: 'octave', name: 'Octave', ints: [1, 2], found: 1.1, held: 1.03, hint: 'A note and its double.' },
  { id: 'fifth', name: 'Perfect fifth', ints: [2, 3], found: 1.15, held: 1.04, hint: 'The second and third harmonics together.' },
  { id: 'fourth', name: 'Perfect fourth', ints: [3, 4], found: 1.1, held: 1.03, hint: 'A fifth turned upside down.' },
  { id: 'open', name: 'Open fifth', ints: [2, 3, 4], found: 1.15, held: 1.04, hint: 'A fifth with its octave above: hollow, medieval.' },
  { id: 'sus4', name: 'Suspended fourth', ints: [6, 8, 9], found: 1.12, held: 1.04, hint: 'Root, fourth and fifth, waiting to resolve.' },
  { id: 'major', name: 'Major triad', ints: [4, 5, 6], found: 1.25, held: 1.06, hint: 'Harmonics four, five and six.' },
  { id: 'minor', name: 'Minor triad', ints: [10, 12, 15], found: 1.25, held: 1.06, hint: 'The major triad mirrored: a minor third under a major third.' },
  { id: 'sixth', name: 'Major sixth chord', ints: [12, 15, 18, 20], found: 1.2, held: 1.05, hint: 'A major triad with a sixth added on top.' },
  { id: 'harm7', name: 'Harmonic seventh', ints: [4, 5, 6, 7], found: 1.35, held: 1.08, hint: 'Harmonics four to seven, the barbershop chord.' },
  { id: 'subminor', name: 'Septimal minor triad', ints: [6, 7, 9], found: 1.2, held: 1.05, hint: 'A minor triad whose third is a seventh harmonic.' },
  { id: 'dim', name: 'Septimal diminished', ints: [5, 6, 7], found: 1.2, held: 1.05, hint: 'Harmonics five, six and seven alone.' },
  { id: 'maj7', name: 'Major seventh', ints: [8, 10, 12, 15], found: 1.3, held: 1.07, hint: 'A major triad and the leading tone above it.' },
  { id: 'min7', name: 'Minor seventh', ints: [10, 12, 15, 18], found: 1.3, held: 1.07, hint: 'A minor triad with a minor seventh of 9/5.' },
  { id: 'quartal', name: 'Stacked fourths', ints: [9, 12, 16], found: 1.15, held: 1.04, hint: 'Two perfect fourths, one on the other.' },
  { id: 'pentatonic', name: 'Pentatonic', ints: [24, 27, 30, 36, 40], found: 1.3, held: 1.06, hint: 'Five notes with no semitone: do re mi sol la.' },
  { id: 'ninth', name: 'Harmonic ninth', ints: [8, 9, 10, 12, 14], found: 1.4, held: 1.08, hint: 'The harmonic seventh with the ninth harmonic folded in.' },
  { id: 'neutral', name: 'Neutral triad', ints: [18, 22, 27], found: 1.2, held: 1.05, hint: 'A third that is neither major nor minor: 11/9.' },
  { id: 'otonal', name: 'Otonal hexad', ints: [8, 10, 11, 12, 14], found: 1.4, held: 1.08, hint: 'Harmonics eight to fourteen, skipping the ninth and thirteenth.' },
  { id: 'tridecimal', name: 'Tridecimal sixth', ints: [8, 10, 12, 13], found: 1.25, held: 1.05, hint: 'A major triad with the thirteenth harmonic above.' },
  { id: 'series', name: 'The harmonic series', ints: [8, 9, 10, 11, 12, 13, 14, 15, 16], found: 2, held: 1.15, hint: 'Every harmonic from eight to sixteen: one octave of the overtone series.' },
];

export const CHORD_BY_ID: Record<string, ChordDef> = Object.fromEntries(CHORDS.map((c) => [c.id, c]));

/** The ratios a full harmonic-series chord on the fundamental needs (8:9:...:16 over 1/1). */
export const SERIES_ON_ROOT = ['1/1', '9/8', '5/4', '11/8', '3/2', '13/8', '7/4', '15/8', '2/1'];

// ---------------------------------------------------------------------------
// Overtones (prestige 1)

/** gain = floor(base · (log10(runEarned / threshold) + 1)^pow · mult), 0 below threshold. */
export const OVERTONE = {
  threshold: 1.5e10,
  base: 2,
  pow: 1.9,
};

export type UpgradeEffect =
  | { kind: 'mult'; value: number }
  | { kind: 'voiceMult'; movement: Movement; value: number }
  | { kind: 'ratios'; ratios: string[] }
  | { kind: 'modeMult'; add: number }
  | { kind: 'chordAlpha'; add: number }
  | { kind: 'milestoneMult'; value: number }
  | { kind: 'bowFrac'; add: number }
  | { kind: 'arm'; level: number }
  | { kind: 'sustain'; mult: number }
  | { kind: 'auto'; key: AutoKey }
  | { kind: 'offline'; efficiency: number }
  | { kind: 'stations'; add: number }
  | { kind: 'stationSpeed'; mult: number }
  | { kind: 'recordingMult'; mult: number }
  | { kind: 'depthMult'; add: number }
  | { kind: 'overtoneMult'; mult: number }
  | { kind: 'startResonance'; amount: number };

export interface UpgradeDef {
  id: string;
  name: string;
  /** Harmonic number this node sits on (layout: x = log2(harmonic)). */
  harmonic: number;
  /** 0 = the spine (the harmonic itself); ±1, ±2 = branches above/below it. */
  branch: number;
  cost: number;
  requires: string[];
  /** Hidden until this movement. */
  movement: Movement;
  effects: UpgradeEffect[];
  text: string;
}

export const UPGRADES: UpgradeDef[] = [
  // --- the spine: harmonics 2..16 ---
  { id: 'h2', name: 'Second harmonic', harmonic: 2, branch: 0, cost: 1, requires: [], movement: 1,
    effects: [{ kind: 'mult', value: 2 }], text: 'The octave. Everything rings twice as loud.' },
  { id: 'h3', name: 'Third harmonic', harmonic: 3, branch: 0, cost: 4, requires: ['h2'], movement: 1,
    effects: [{ kind: 'mult', value: 1.5 }, { kind: 'modeMult', add: 0.25 }], text: 'The twelfth. Production ×1.5, and each mode multiplies ×2.25 instead of ×2.' },
  { id: 'h4', name: 'Fourth harmonic', harmonic: 4, branch: 0, cost: 10, requires: ['h3'], movement: 1,
    effects: [{ kind: 'mult', value: 3 }], text: 'Two octaves up: an even harmonic reinforces. Production ×3.' },
  { id: 'h5', name: 'Fifth harmonic', harmonic: 5, branch: 0, cost: 20, requires: ['h4'], movement: 1,
    effects: [{ kind: 'ratios', ratios: ['5/4', '6/5', '5/3', '8/5'] }, { kind: 'mult', value: 1.5 }], text: 'The first new colour since the fifth: thirds and sixths (5/4, 6/5, 5/3, 8/5). Production ×1.5.' },
  { id: 'h6', name: 'Sixth harmonic', harmonic: 6, branch: 0, cost: 60, requires: ['h5'], movement: 1,
    effects: [{ kind: 'modeMult', add: 0.25 }, { kind: 'mult', value: 2 }], text: 'A fifth, two octaves up. Modes ×2.5 each; production ×2.' },
  { id: 'h7', name: 'Seventh harmonic', harmonic: 7, branch: 0, cost: 100, requires: ['h6'], movement: 1,
    effects: [{ kind: 'ratios', ratios: ['7/4', '7/6', '7/5', '8/7'] }, { kind: 'mult', value: 1.5 }], text: 'The note no piano has: septimal ratios (7/4, 7/6, 7/5, 8/7). Production ×1.5.' },
  { id: 'h8', name: 'Eighth harmonic', harmonic: 8, branch: 0, cost: 180, requires: ['h7'], movement: 2,
    effects: [{ kind: 'chordAlpha', add: 0.25 }, { kind: 'mult', value: 2 }], text: 'Three octaves up. Chords weigh 50% more; production ×2.' },
  { id: 'h9', name: 'Ninth harmonic', harmonic: 9, branch: 0, cost: 350, requires: ['h8'], movement: 2,
    effects: [{ kind: 'ratios', ratios: ['9/8', '9/5', '16/9', '9/7', '10/9'] }, { kind: 'mult', value: 1.5 }], text: 'Whole tones and sevenths (9/8, 10/9, 9/5, 16/9, 9/7). Production ×1.5.' },
  { id: 'h10', name: 'Tenth harmonic', harmonic: 10, branch: 0, cost: 700, requires: ['h9'], movement: 2,
    effects: [{ kind: 'milestoneMult', value: 2.5 }], text: 'A major third, three octaves up. Voice milestones ×2.5 instead of ×2.' },
  { id: 'h11', name: 'Eleventh harmonic', harmonic: 11, branch: 0, cost: 1400, requires: ['h10'], movement: 2,
    effects: [{ kind: 'ratios', ratios: ['11/8', '11/6', '11/9', '12/11'] }, { kind: 'mult', value: 1.5 }], text: 'Between the cracks of the keyboard: 11/8, 11/9, 11/6, 12/11. Production ×1.5.' },
  { id: 'h12', name: 'Twelfth harmonic', harmonic: 12, branch: 0, cost: 2800, requires: ['h11'], movement: 3,
    effects: [{ kind: 'bowFrac', add: 0.5 }, { kind: 'mult', value: 2 }], text: 'Bowing adds 50% more of your voices; production ×2.' },
  { id: 'h13', name: 'Thirteenth harmonic', harmonic: 13, branch: 0, cost: 5000, requires: ['h12'], movement: 3,
    effects: [{ kind: 'ratios', ratios: ['13/8', '13/10', '16/13'] }, { kind: 'mult', value: 1.5 }], text: 'The thirteenth: 13/8, 13/10, 16/13. Production ×1.5.' },
  { id: 'h14', name: 'Fourteenth harmonic', harmonic: 14, branch: 0, cost: 9000, requires: ['h13'], movement: 3,
    effects: [{ kind: 'depthMult', add: 0.1 }, { kind: 'mult', value: 2 }], text: 'Each octave of descent multiplies a little more; production ×2.' },
  { id: 'h15', name: 'Fifteenth harmonic', harmonic: 15, branch: 0, cost: 16000, requires: ['h14'], movement: 3,
    effects: [{ kind: 'ratios', ratios: ['15/8', '16/15', '45/32'] }, { kind: 'mult', value: 1.5 }], text: 'The leading tone and its neighbours: 15/8, 16/15, 45/32. Production ×1.5.' },
  { id: 'h16', name: 'Sixteenth harmonic', harmonic: 16, branch: 0, cost: 28000, requires: ['h15'], movement: 3,
    effects: [{ kind: 'mult', value: 4 }], text: 'Four octaves above the fundamental, the series closes its first page. Production ×4.' },

  // --- branches: quality of life and specialisations ---
  { id: 'arm1', name: 'Bow arm', harmonic: 2, branch: 1, cost: 2, requires: ['h2'], movement: 1,
    effects: [{ kind: 'arm', level: 0.3 }], text: 'A mechanical arm keeps bowing at 30% pressure. Your own bow still goes to 100%.' },
  { id: 'autoWorkshop', name: 'Workshop hands', harmonic: 3, branch: 1, cost: 4, requires: ['h3'], movement: 1,
    effects: [{ kind: 'auto', key: 'workshop' }], text: 'Automatically buys workshop voices (fork to bell).' },
  { id: 'rosin', name: 'Rosin', harmonic: 3, branch: -1, cost: 6, requires: ['h3'], movement: 1,
    effects: [{ kind: 'sustain', mult: 1.6 }, { kind: 'bowFrac', add: 0.25 }], text: 'Bowing grips better: the plate rings 60% longer and bowing adds 25% more of your voices.' },
  { id: 'autoModes', name: 'Mode finder', harmonic: 4, branch: 1, cost: 18, requires: ['h4'], movement: 1,
    effects: [{ kind: 'auto', key: 'modes' }], text: 'Automatically buys the next mode when you can afford it.' },
  { id: 'sympathetic', name: 'Sympathetic strings', harmonic: 4, branch: -1, cost: 10, requires: ['h4'], movement: 1,
    effects: [{ kind: 'offline', efficiency: 1 }, { kind: 'startResonance', amount: 300 }], text: 'The plate keeps ringing while you are away: offline progress at 100% instead of 50%. Each run starts with 300 Resonance.' },
  { id: 'workshopVoices', name: 'Koenig’s workshop', harmonic: 5, branch: -1, cost: 30, requires: ['h5'], movement: 1,
    effects: [{ kind: 'voiceMult', movement: 1, value: 5 }], text: 'Workshop voices (fork to bell) ×5.' },
  { id: 'autoTune', name: 'Tuning hand', harmonic: 5, branch: 1, cost: 40, requires: ['h5'], movement: 1,
    effects: [{ kind: 'auto', key: 'tune' }], text: 'Retunes your voices to the most consonant chord it can find whenever something changes.' },
  { id: 'arm2', name: 'Steadier arm', harmonic: 6, branch: 1, cost: 80, requires: ['h6', 'arm1'], movement: 1,
    effects: [{ kind: 'arm', level: 0.45 }], text: 'The bow arm holds 45% pressure.' },
  { id: 'resonantOvertones', name: 'Rich overtones', harmonic: 6, branch: -1, cost: 80, requires: ['h6'], movement: 1,
    effects: [{ kind: 'overtoneMult', mult: 1.5 }], text: 'Letting it ring out yields 50% more Overtones.' },
  { id: 'autoEarth', name: 'Field crew', harmonic: 7, branch: 1, cost: 200, requires: ['h7'], movement: 2,
    effects: [{ kind: 'auto', key: 'earth' }], text: 'Automatically buys Earth voices (choir to the hum).' },
  { id: 'array', name: 'Seismic array', harmonic: 7, branch: -1, cost: 150, requires: ['h7'], movement: 2,
    effects: [{ kind: 'auto', key: 'array' }, { kind: 'stationSpeed', mult: 1.5 }], text: 'Stations move themselves to the strongest antinodes whenever the figure changes, and record 50% faster.' },
  { id: 'station3', name: 'Another station', harmonic: 8, branch: -1, cost: 220, requires: ['h8'], movement: 2,
    effects: [{ kind: 'stations', add: 1 }], text: 'One more listening station.' },
  { id: 'archive', name: 'Sound archive', harmonic: 9, branch: -1, cost: 500, requires: ['h9'], movement: 2,
    effects: [{ kind: 'recordingMult', mult: 2 }, { kind: 'stationSpeed', mult: 1.5 }], text: 'Recordings count double; stations record 50% faster.' },
  { id: 'arm3', name: 'Concert arm', harmonic: 10, branch: 1, cost: 900, requires: ['h10', 'arm2'], movement: 2,
    effects: [{ kind: 'arm', level: 0.6 }], text: 'The bow arm holds 60% pressure.' },
  { id: 'earthVoices', name: 'The listening Earth', harmonic: 10, branch: -1, cost: 1000, requires: ['h10'], movement: 2,
    effects: [{ kind: 'voiceMult', movement: 2, value: 5 }], text: 'Earth voices (choir to the hum) ×5.' },
  { id: 'autoSky', name: 'Observatory', harmonic: 11, branch: 1, cost: 2000, requires: ['h11'], movement: 3,
    effects: [{ kind: 'auto', key: 'sky' }], text: 'Automatically buys sky voices (the Sun to the first sound).' },
  { id: 'longSustain', name: 'Long sustain', harmonic: 12, branch: -1, cost: 3200, requires: ['h12'], movement: 3,
    effects: [{ kind: 'sustain', mult: 2 }, { kind: 'overtoneMult', mult: 1.5 }], text: 'The plate rings twice as long after bowing; Overtones +50%.' },
  { id: 'skyVoices', name: 'Helioseismology', harmonic: 13, branch: -1, cost: 6000, requires: ['h13'], movement: 3,
    effects: [{ kind: 'voiceMult', movement: 3, value: 5 }], text: 'Sky voices ×5.' },
];

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

// ---------------------------------------------------------------------------
// Movement transitions ("Rest")

export interface RestRule {
  /** Resonance earned this run required. */
  runEarned: number;
  voice: VoiceId;
  capture?: PhenomenonId;
}

export const REST: Record<1 | 2, RestRule> = {
  1: { runEarned: 1e17, voice: 'bell' },
  2: { runEarned: 3e24, voice: 'earth', capture: 'hum' },
};

/** Permanent production multiplier while in each movement (the rest makes the next phrase louder). */
export const MOVEMENT_MULT: Record<Movement, number> = { 1: 1, 2: 3, 3: 10 };

// ---------------------------------------------------------------------------
// Movement II: listening stations

export interface PhenomenonDef {
  id: PhenomenonId;
  name: string;
  voice: VoiceId;
  /** Seconds of listening at quality 1 per capture. */
  seconds: number;
  /** Recordings per capture. */
  reward: number;
  flavor: string;
  details: string[];
}

export const PHENOMENA: PhenomenonDef[] = [
  { id: 'evensong', name: 'Evensong', voice: 'choir', seconds: 60, reward: 2,
    flavor: 'From the back of a stone church: a choir sings and the room answers.',
    details: ['a Tallis motet', 'plainchant, one line', 'a psalm in four parts', 'a single held amen'] },
  { id: 'impulse', name: 'Impulse response', voice: 'nave', seconds: 300, reward: 4,
    flavor: 'Acousticians fire a starter pistol or burst a balloon and record the decay: a room’s whole reverberation lives in that one sound.',
    details: ['a balloon in the crossing', 'a starter pistol in the nave', 'a clap under the dome'] },
  { id: 'whalesong', name: 'Whale song', voice: 'whale', seconds: 600, reward: 8,
    flavor: 'Navy hydrophone arrays built to follow submarines turned out to hear blue whales across whole ocean basins.',
    details: ['a blue whale, 17 Hz', 'a fin whale pulse, 20 Hz', 'a humpback phrase', 'a call from 1,000 km away'] },
  { id: 'infrasound', name: 'Infrasound', voice: 'storm', seconds: 1000, reward: 14,
    flavor: 'A microbarometer array feels a thunderhead as pressure waves too slow to hear.',
    details: ['a squall line', 'a supercell, 400 km off', 'a bolide over the sea', 'surf on a distant coast'] },
  { id: 'hum', name: 'The hum', voice: 'earth', seconds: 1300, reward: 24,
    flavor: 'Months of quiet seismometer records, stacked: the planet’s free oscillations, never silent.',
    details: ['mode ₀S₂₉ at 3.7 mHz', 'a gravimeter in a mine', 'the hum under a quiet winter'] },
];

export const PHENOMENON_BY_ID: Record<PhenomenonId, PhenomenonDef> = Object.fromEntries(PHENOMENA.map((p) => [p.id, p])) as Record<PhenomenonId, PhenomenonDef>;

export const STATIONS = {
  /** Stations at the start of Movement II. */
  base: 1,
  /** Extra stations at these lifetime recording totals. */
  milestones: [6, 30],
  max: 4,
  /** Quality floor: background noise means a station on a node still hears something. */
  floor: 0.15,
  /** Per-capture boost to the matching voice: ×(1 + perCapture·captures). */
  perCapture: 0.25,
  /** Global ×(1 + recordings/scale)^pow. */
  recScale: 4,
  recPow: 0.75,
};

// ---------------------------------------------------------------------------
// Movement III: descent

export const DESCENT = {
  /** Run resonance needed to reach depth d: threshold · k^d. */
  threshold: 1e23,
  k: 2,
  /** Production ×(mult)^depth. */
  mult: 1.12,
  /** Ring-down lengthens with depth: tau × (1 + depth/sustainDiv). Lower notes ring longer. */
  sustainDiv: 16,
  /** Depth of Perseus: the finale requires it. */
  perseus: 57,
};

/** Middle C, the reference for octave depth. */
export const MIDDLE_C_HZ = 261.63;

// ---------------------------------------------------------------------------
// Offline & automation

export const OFFLINE = {
  capSeconds: 8 * 3600,
  baseEfficiency: 0.5,
};

/** Seconds between automation passes. */
export const AUTO_INTERVAL = 1;

/** Autosave interval recommended to the UI (ms). */
export const AUTOSAVE_MS = 15000;

/** Production bonus after the ending (free play: the universe keeps ringing). */
export const CODA_MULT = 10;
