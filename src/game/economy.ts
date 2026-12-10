// Derived numbers: upgrade modifiers, chord evaluation, multipliers, costs, production.
// Everything here is a pure function of the state (memoised where hot).

import {
  BOW, CHORDS, CHORD_ALPHA, CODA_MULT, CONSONANCE_EPS, DESCENT, MAX_NUMBER, MILESTONES, MILESTONE_MULT,
  MODE_CURVE, MODE_MULT, MOVEMENT_MULT, OFFLINE, OVERTONE, PHENOMENA, STATIONS, UPGRADE_BY_ID, VOICES,
  VOICE_BY_ID, type ChordDef,
} from './config';
import { findChord, interval, intervalConsonance, parseRatio, ratioKey, type Q } from './ratio';
import type { AutoKey, GameState, Movement, PhenomenonId, VoiceId } from './types';
import { VOICE_IDS } from './types';

export function safe(x: number): number {
  if (Number.isNaN(x)) return 0;
  if (x > MAX_NUMBER) return MAX_NUMBER;
  if (x < -MAX_NUMBER) return -MAX_NUMBER;
  return x;
}

// ---------------------------------------------------------------------------
// Upgrade modifiers

export interface Mods {
  mult: number;
  voiceMult: Record<Movement, number>;
  modeAdd: number;
  chordAlphaAdd: number;
  milestoneMult: number;
  bowFracAdd: number;
  arm: number;
  sustain: number;
  autos: Set<AutoKey>;
  offlineEfficiency: number;
  stationsAdd: number;
  stationSpeed: number;
  recordingMult: number;
  depthAdd: number;
  overtoneMult: number;
  startResonance: number;
}

let modsCache: { ref: string[] | null; len: number; mods: Mods | null } = { ref: null, len: -1, mods: null };

export function getMods(state: GameState): Mods {
  if (modsCache.ref === state.upgrades && modsCache.len === state.upgrades.length && modsCache.mods) return modsCache.mods;
  const m: Mods = {
    mult: 1,
    voiceMult: { 1: 1, 2: 1, 3: 1 },
    modeAdd: 0,
    chordAlphaAdd: 0,
    milestoneMult: MILESTONE_MULT,
    bowFracAdd: 0,
    arm: 0,
    sustain: 1,
    autos: new Set(),
    offlineEfficiency: OFFLINE.baseEfficiency,
    stationsAdd: 0,
    stationSpeed: 1,
    recordingMult: 1,
    depthAdd: 0,
    overtoneMult: 1,
    startResonance: 0,
  };
  for (const id of state.upgrades) {
    const u = UPGRADE_BY_ID[id];
    if (!u) continue;
    for (const e of u.effects) {
      switch (e.kind) {
        case 'mult': m.mult *= e.value; break;
        case 'voiceMult': m.voiceMult[e.movement] *= e.value; break;
        case 'ratios': break;
        case 'modeMult': m.modeAdd += e.add; break;
        case 'chordAlpha': m.chordAlphaAdd += e.add; break;
        case 'milestoneMult': m.milestoneMult = Math.max(m.milestoneMult, e.value); break;
        case 'bowFrac': m.bowFracAdd += e.add; break;
        case 'arm': m.arm = Math.max(m.arm, e.level); break;
        case 'sustain': m.sustain *= e.mult; break;
        case 'auto': m.autos.add(e.key); break;
        case 'offline': m.offlineEfficiency = Math.max(m.offlineEfficiency, e.efficiency); break;
        case 'stations': m.stationsAdd += e.add; break;
        case 'stationSpeed': m.stationSpeed *= e.mult; break;
        case 'recordingMult': m.recordingMult *= e.mult; break;
        case 'depthMult': m.depthAdd += e.add; break;
        case 'overtoneMult': m.overtoneMult *= e.mult; break;
        case 'startResonance': m.startResonance = Math.max(m.startResonance, e.amount); break;
      }
    }
  }
  modsCache = { ref: state.upgrades, len: state.upgrades.length, mods: m };
  return m;
}

export function hasAuto(state: GameState, key: AutoKey): boolean {
  return getMods(state).autos.has(key) && state.auto[key] !== false;
}

// ---------------------------------------------------------------------------
// Chords

export interface ChordEval {
  /** Distinct note keys sounding (always includes '1/1'). */
  notes: string[];
  /** Mean pair consonance 0..1 (1 when only the fundamental sounds). */
  harmonicity: number;
  /** 1 + alpha·(notes−1)·harmonicity */
  consonanceMult: number;
  /** Named chords currently sounding. */
  held: string[];
  heldMult: number;
  /** The chord as integers, e.g. [4,5,6] (partials of a common fundamental). */
  integers: number[];
}

const chordCache = new Map<string, ChordEval>();
const pairCache = new Map<string, number>();

function pairCons(a: Q, b: Q): number {
  const k = `${a.n}/${a.d}|${b.n}/${b.d}`;
  let v = pairCache.get(k);
  if (v === undefined) {
    v = intervalConsonance(interval(a, b), CONSONANCE_EPS);
    if (pairCache.size < 20000) pairCache.set(k, v);
  }
  return v;
}

/** Evaluate an arbitrary set of note keys (the fundamental 1/1 is added). */
const rawChordCache = new Map<string, ChordEval>();

export function evaluateNotes(noteKeys: Iterable<string>, alpha: number): ChordEval {
  // Fast path: the same note list in the same order (the per-step case).
  const input = [...noteKeys];
  const rawKey = `${input.join(',')}@${alpha}`;
  const rawHit = rawChordCache.get(rawKey);
  if (rawHit) return rawHit;
  const ev = evaluateNotesUncached(input, alpha);
  if (rawChordCache.size > 5000) rawChordCache.clear();
  rawChordCache.set(rawKey, ev);
  return ev;
}

function evaluateNotesUncached(noteKeys: string[], alpha: number): ChordEval {
  const set = new Set<string>(['1/1']);
  for (const k of noteKeys) {
    const q = parseRatio(k);
    if (q) set.add(ratioKey(q));
  }
  const keys = [...set].sort((a, b) => (parseRatio(a)!.n / parseRatio(a)!.d) - (parseRatio(b)!.n / parseRatio(b)!.d));
  const memoKey = `${keys.join(',')}@${alpha}`;
  const hit = chordCache.get(memoKey);
  if (hit) return hit;
  const qs = keys.map((k) => parseRatio(k)!);
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < qs.length; i++)
    for (let j = i + 1; j < qs.length; j++) {
      sum += pairCons(qs[i], qs[j]);
      pairs++;
    }
  const harmonicity = pairs ? sum / pairs : 1;
  const consonanceMult = 1 + alpha * (qs.length - 1) * harmonicity;
  const keySet = new Set(keys);
  const held: string[] = [];
  let heldMult = 1;
  for (const c of CHORDS) {
    if (c.ints.length > qs.length) continue;
    if (findChord(keySet, qs, c.ints)) {
      held.push(c.id);
      heldMult *= c.held;
    }
  }
  // integers
  let L = 1;
  for (const q of qs) L = lcmSafe(L, q.d);
  let ints = qs.map((q) => (q.n * L) / q.d);
  let g = 0;
  for (const v of ints) g = gcdSafe(g, v);
  ints = ints.map((v) => v / (g || 1));
  const ev: ChordEval = { notes: keys, harmonicity, consonanceMult, held, heldMult, integers: ints };
  if (chordCache.size > 5000) chordCache.clear();
  chordCache.set(memoKey, ev);
  return ev;
}

function gcdSafe(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return Math.abs(a) || 1;
}
function lcmSafe(a: number, b: number): number {
  return (a / gcdSafe(a, b)) * b;
}

export function chordAlpha(state: GameState): number {
  return CHORD_ALPHA + getMods(state).chordAlphaAdd;
}

/** Note keys of voices that currently sound (owned ≥ 1). */
export function soundingNotes(state: GameState): string[] {
  const out: string[] = [];
  for (const id of VOICE_IDS) {
    const v = state.voices[id];
    if (v.owned > 0) out.push(v.ratio);
  }
  return out;
}

// currentChord() runs several times per step; remember the last answer per state and
// reuse it while the sounding voices, their ratios and alpha are unchanged.
let ccState: GameState | null = null;
let ccAlpha = NaN;
let ccValue: ChordEval | null = null;
const ccNotes: (string | null)[] = VOICE_IDS.map(() => null);

export function currentChord(state: GameState): ChordEval {
  const alpha = chordAlpha(state);
  let same = ccState === state && ccAlpha === alpha && ccValue !== null;
  for (let i = 0; i < VOICE_IDS.length; i++) {
    const v = state.voices[VOICE_IDS[i]];
    const note = v.owned > 0 ? v.ratio : null;
    if (ccNotes[i] !== note) {
      same = false;
      ccNotes[i] = note;
    }
  }
  if (same) return ccValue!;
  ccState = state;
  ccAlpha = alpha;
  ccValue = evaluateNotes(soundingNotes(state), alpha);
  return ccValue;
}

let foundCache: { ref: string[] | null; len: number; v: number } = { ref: null, len: -1, v: 1 };
export function foundChordMult(state: GameState): number {
  if (foundCache.ref === state.chords && foundCache.len === state.chords.length) return foundCache.v;
  let v = 1;
  for (const id of state.chords) {
    const c: ChordDef | undefined = CHORDS.find((x) => x.id === id);
    if (c) v *= c.found;
  }
  foundCache = { ref: state.chords, len: state.chords.length, v };
  return v;
}

// ---------------------------------------------------------------------------
// Multipliers and production

export function modeMultiplier(state: GameState): number {
  return MODE_MULT + getMods(state).modeAdd;
}

export function recordingMultiplier(state: GameState): number {
  return Math.pow(1 + state.recordings / STATIONS.recScale, STATIONS.recPow);
}

export function depthMultiplierPerOctave(state: GameState): number {
  return DESCENT.mult + getMods(state).depthAdd;
}

export interface MultBreakdown {
  upgrades: number;
  modes: number;
  consonance: number;
  heldChords: number;
  foundChords: number;
  movement: number;
  recordings: number;
  depth: number;
  coda: number;
  total: number;
}

export function multBreakdown(state: GameState): MultBreakdown {
  const mods = getMods(state);
  const chord = currentChord(state);
  const b = {
    upgrades: mods.mult,
    modes: Math.pow(modeMultiplier(state), state.mode),
    consonance: chord.consonanceMult,
    heldChords: chord.heldMult,
    foundChords: foundChordMult(state),
    movement: MOVEMENT_MULT[state.movement],
    recordings: recordingMultiplier(state),
    depth: Math.pow(depthMultiplierPerOctave(state), state.depth),
    coda: state.ended ? CODA_MULT : 1,
    total: 1,
  };
  b.total = safe(b.upgrades * b.modes * b.consonance * b.heldChords * b.foundChords * b.movement * b.recordings * b.depth * b.coda);
  return b;
}

export function globalMultiplier(state: GameState): number {
  return multBreakdown(state).total;
}

export function milestoneCount(owned: number): number {
  let c = 0;
  for (const m of MILESTONES) if (owned >= m) c++;
  return c;
}

export function nextMilestone(owned: number): number | null {
  for (const m of MILESTONES) if (owned < m) return m;
  return null;
}

const PHEN_BY_VOICE: Partial<Record<VoiceId, PhenomenonId>> = Object.fromEntries(PHENOMENA.map((p) => [p.voice, p.id]));

/** Output of one unit of a voice, before the global multiplier. */
export function voiceUnitBase(state: GameState, id: VoiceId, owned = state.voices[id].owned): number {
  const def = VOICE_BY_ID[id];
  const mods = getMods(state);
  let v = def.baseOutput * Math.pow(mods.milestoneMult, milestoneCount(owned)) * mods.voiceMult[def.movement];
  const ph = PHEN_BY_VOICE[id];
  if (ph) v *= 1 + STATIONS.perCapture * state.captures[ph];
  return v;
}

export interface Rates {
  global: number;
  /** Per voice, resonance/s including the global multiplier. */
  voices: Record<VoiceId, number>;
  voiceTotal: number;
  /** Bow output at amplitude 1. */
  bowFull: number;
  /** Bow output at the current amplitude. */
  bowNow: number;
  total: number;
}

export function bowFraction(state: GameState): number {
  return BOW.frac + getMods(state).bowFracAdd;
}

export function computeRates(state: GameState): Rates {
  const G = globalMultiplier(state);
  const voices = {} as Record<VoiceId, number>;
  let voiceTotal = 0;
  for (const id of VOICE_IDS) {
    const n = state.voices[id].owned;
    const r = n > 0 ? safe(n * voiceUnitBase(state, id) * G) : 0;
    voices[id] = r;
    voiceTotal += r;
  }
  voiceTotal = safe(voiceTotal);
  const bowFull = safe(BOW.flat * G + bowFraction(state) * voiceTotal);
  const a = state.bow.amp;
  const bowNow = safe(a * a * bowFull);
  return { global: G, voices, voiceTotal, bowFull, bowNow, total: safe(voiceTotal + bowNow) };
}

// ---------------------------------------------------------------------------
// Costs

/**
 * A price. Prices at or beyond MAX_NUMBER are Infinity ("unaffordable"), never clamped:
 * a clamped price would equal a clamped balance and become buyable.
 */
export function price(x: number): number {
  return x < MAX_NUMBER ? Math.max(0, x) : Infinity;
}

/** Cost of the next `count` units; Infinity when beyond MAX_NUMBER (unaffordable). */
export function voiceCost(state: GameState, id: VoiceId, count = 1): number {
  const def = VOICE_BY_ID[id];
  const owned = state.voices[id].owned;
  const first = def.baseCost * Math.pow(def.growth, owned);
  if (count <= 1) return price(first);
  return price((first * (Math.pow(def.growth, count) - 1)) / (def.growth - 1));
}

/** How many of a voice the given budget buys (geometric series inverted). */
export function maxAffordable(state: GameState, id: VoiceId, budget = state.resonance): number {
  const def = VOICE_BY_ID[id];
  const first = def.baseCost * Math.pow(def.growth, state.voices[id].owned);
  if (!(budget >= first) || !(first < MAX_NUMBER)) return 0;
  const g = def.growth;
  let k = Math.floor(Math.log1p((budget * (g - 1)) / first) / Math.log(g));
  if (!Number.isFinite(k) || k < 0) k = 0;
  k = Math.min(k, 100000);
  // guard float error
  while (k > 0 && !(price((first * (Math.pow(g, k) - 1)) / (g - 1)) <= budget)) k--;
  return k;
}

/** Cost of mode k+1 from mode k; Infinity when beyond MAX_NUMBER (unaffordable). */
export function modeCostAt(mv: Movement, k: number): number {
  const c = MODE_CURVE[mv];
  return price(c.base * Math.pow(c.a, k) * Math.pow(c.b, (k * (k - 1)) / 2));
}

/** Cost of the next mode (from the current one). */
export function modeCost(state: GameState): number {
  return modeCostAt(state.movement, state.mode);
}

// ---------------------------------------------------------------------------
// Prestige quantities

export function ringOutGain(state: GameState): number {
  const R = state.runEarned;
  if (!(R >= OVERTONE.threshold)) return 0;
  const L = Math.log10(R / OVERTONE.threshold) + 1;
  return Math.floor(safe(OVERTONE.base * Math.pow(L, OVERTONE.pow) * getMods(state).overtoneMult));
}

/** Run resonance needed for the next overtone. */
export function nextOvertoneAt(state: GameState): number {
  const g = ringOutGain(state);
  const target = (g + 1) / (OVERTONE.base * getMods(state).overtoneMult);
  const L = Math.pow(target, 1 / OVERTONE.pow);
  return safe(OVERTONE.threshold * Math.pow(10, L - 1));
}

export function depthThreshold(d: number): number {
  return safe(DESCENT.threshold * Math.pow(DESCENT.k, d));
}

/** Deepest octave this run's resonance can sustain (≥ current depth). */
export function reachableDepth(state: GameState): number {
  if (state.movement !== 3) return state.depth;
  const R = state.runEarned;
  if (!(R >= DESCENT.threshold)) return state.depth;
  const d = Math.floor(Math.log(R / DESCENT.threshold) / Math.log(DESCENT.k) + 1e-9);
  return Math.max(state.depth, Math.min(d, 2000));
}

export function offlineEfficiency(state: GameState): number {
  return getMods(state).offlineEfficiency;
}

export function stationCapacity(state: GameState): number {
  if (state.movement < 2) return 0;
  let n = STATIONS.base + getMods(state).stationsAdd;
  for (const m of STATIONS.milestones) if (state.recordings >= m) n++;
  return Math.min(STATIONS.max, n);
}

export function voiceDef(id: VoiceId) {
  return VOICE_BY_ID[id];
}

export const ALL_VOICES = VOICES;
