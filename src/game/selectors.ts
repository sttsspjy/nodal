// Read-only views for the UI. None of these mutate the state.

import {
  CHORDS, CHORD_BY_ID, DESCENT, MIDDLE_C_HZ, MILESTONES, MOVEMENT_MULT, OVERTONE, PHENOMENA, PHENOMENON_BY_ID,
  RATIO_NAMES, REST, SERIES_ON_ROOT, STATIONS, UPGRADES, VOICES, VOICE_BY_ID, type ChordDef, type UpgradeDef,
} from './config';
import { availablePhenomena, canRest, earthFigure, endingReady, hasFeature } from './core';
import {
  computeRates, currentChord, depthMultiplierPerOctave, depthThreshold, foundChordMult, getMods, maxAffordable,
  milestoneCount, modeCost, modeMultiplier, multBreakdown, nextMilestone, nextOvertoneAt, reachableDepth,
  recordingMultiplier, ringOutGain, stationCapacity, voiceCost, voiceUnitBase, type MultBreakdown, type Rates,
} from './economy';
import { antinodeSpots, figureFor, figureIntensity, figureKey, figureList, parseFigureKey } from './figures';
import { parseRatio } from './ratio';
import { bowTarget, ringDownTau } from './tick';
import { upgradeStatus } from './actions';
import type { Figure, GameState, Movement, PhenomenonId, Shape, VoiceId } from './types';
import { VOICE_IDS } from './types';

// ---------------------------------------------------------------------------
// Production

/** Resonance per second: total, per voice, bowing. */
export function production(state: GameState): Rates {
  return computeRates(state);
}

/** Where the global multiplier comes from. */
export function multipliers(state: GameState): MultBreakdown {
  return multBreakdown(state);
}

// ---------------------------------------------------------------------------
// Voices

export interface VoiceView {
  id: VoiceId;
  name: string;
  movement: Movement;
  revealed: boolean;
  owned: number;
  ratio: string;
  cost1: number;
  cost10: number;
  /** How many the current Resonance buys, and what that costs. */
  maxCount: number;
  costMax: number;
  canBuy1: boolean;
  canBuy10: boolean;
  /** Resonance/s from one more unit (including global multipliers). */
  unitRate: number;
  /** Resonance/s from all owned units. */
  rate: number;
  /** Share of voice production, 0..1. */
  share: number;
  nextMilestone: number | null;
  /** Current milestone multiplier for this voice (milestoneStep ^ milestones reached). */
  milestoneMult: number;
  /** What each milestone multiplies by (×2, ×2.5 after the 10th harmonic). */
  milestoneStep: number;
  /** Audio level 0..1 derived smoothly from owned. */
  level: number;
  flavor: string;
  hz: number;
  hzLabel: string;
  /** For unrevealed voices: what reveals it. */
  unlockHint: string;
  isNew: boolean;
}

/** What each voice milestone multiplies by right now (×2, or ×2.5 after the 10th harmonic). */
export function milestoneMultiplier(state: GameState): number {
  return getMods(state).milestoneMult;
}

/** Permanent production multiplier of a movement (×1, ×3, ×10): what a Rest raises it to. */
export function movementMultiplier(movement: Movement): number {
  return MOVEMENT_MULT[movement];
}

export function voiceLevel(owned: number): number {
  if (owned <= 0) return 0;
  return Math.min(1, 0.12 + 0.88 * (1 - Math.exp(-owned / 20)));
}

function unlockHint(state: GameState, id: VoiceId): string {
  const u = VOICE_BY_ID[id].unlock;
  switch (u.kind) {
    case 'start': return '';
    case 'earned': return `Earn ${fmt(u.amount)} Resonance in one run`;
    case 'capture': return `Record ${PHENOMENON_BY_ID[u.phenomenon].name.toLowerCase()} with a listening station`;
    case 'depth': return `Descend ${u.depth} octaves below middle C`;
    case 'final': return `Descend ${u.depth} octaves and own ${VOICE_BY_ID[u.requires].name}`;
  }
}

function fmt(x: number): string {
  // local tiny formatter to avoid a cycle with format.ts in hints
  if (x < 1e4) return String(Math.round(x));
  const e = Math.floor(Math.log10(x));
  return `${(x / Math.pow(10, e)).toFixed(1)}e${e}`;
}

export function voiceView(state: GameState, id: VoiceId, rates: Rates = computeRates(state)): VoiceView {
  const def = VOICE_BY_ID[id];
  const v = state.voices[id];
  const maxCount = maxAffordable(state, id);
  const unitNow = voiceUnitBase(state, id) * rates.global;
  const next = nextMilestone(v.owned);
  // value of one more: includes a milestone doubling when the next unit reaches it
  const unitRate = v.owned + 1 === next
    ? (v.owned + 1) * voiceUnitBase(state, id, v.owned + 1) * rates.global - v.owned * unitNow
    : unitNow;
  return {
    id,
    name: def.name,
    movement: def.movement,
    revealed: v.revealed,
    owned: v.owned,
    ratio: v.ratio,
    cost1: voiceCost(state, id, 1),
    cost10: voiceCost(state, id, 10),
    maxCount,
    costMax: maxCount > 0 ? voiceCost(state, id, maxCount) : voiceCost(state, id, 1),
    canBuy1: v.revealed && voiceCost(state, id, 1) <= state.resonance,
    canBuy10: v.revealed && voiceCost(state, id, 10) <= state.resonance,
    unitRate,
    rate: rates.voices[id],
    share: rates.voiceTotal > 0 ? rates.voices[id] / rates.voiceTotal : 0,
    nextMilestone: next,
    milestoneMult: Math.pow(getMods(state).milestoneMult, milestoneCount(v.owned)),
    milestoneStep: getMods(state).milestoneMult,
    level: voiceLevel(v.owned),
    flavor: def.flavor,
    hz: def.hz,
    hzLabel: def.hzLabel,
    unlockHint: unlockHint(state, id),
    isNew: state.unseen.includes(`voice:${id}`),
  };
}

/**
 * Voices to show: every revealed voice of movements reached so far, plus the
 * next unrevealed voice of the current movement as a teaser (revealed: false).
 */
export function visibleVoices(state: GameState): VoiceView[] {
  const rates = computeRates(state);
  const out: VoiceView[] = [];
  let teaser = false;
  for (const def of VOICES) {
    if (def.movement > state.movement) break;
    const v = state.voices[def.id];
    if (v.revealed) out.push(voiceView(state, def.id, rates));
    else if (!teaser && def.movement === state.movement) {
      out.push(voiceView(state, def.id, rates));
      teaser = true;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Modes and figures

export function currentFigure(state: GameState): Figure {
  return figureFor(state.movement, state.mode);
}

export interface ModeView {
  mode: number;
  figure: Figure;
  nextFigure: Figure;
  nextCost: number;
  canBuy: boolean;
  /** Production multiplier per mode, and in total from modes this run. */
  perMode: number;
  total: number;
  unlocked: boolean;
}

export function modeView(state: GameState): ModeView {
  const per = modeMultiplier(state);
  const cost = modeCost(state);
  return {
    mode: state.mode,
    figure: currentFigure(state),
    nextFigure: figureFor(state.movement, state.mode + 1),
    nextCost: cost,
    canBuy: hasFeature(state, 'modes') && cost <= state.resonance,
    perMode: per,
    total: Math.pow(per, state.mode),
    unlocked: hasFeature(state, 'modes'),
  };
}

export interface FigureBookEntry {
  key: string;
  figure: Figure;
  seen: boolean;
}

/** The figure book: for each shape, the first `perShape` figures with seen flags. */
export function figureBook(state: GameState, perShape = 24): Record<Shape, FigureBookEntry[]> {
  const seen = new Set(state.figures);
  const out = {} as Record<Shape, FigureBookEntry[]>;
  for (const shape of ['square', 'circle', 'sphere'] as Shape[]) {
    const list = figureList(shape);
    let maxSeen = -1;
    list.forEach((f, i) => { if (seen.has(figureKey(f))) maxSeen = i; });
    const n = Math.max(perShape, maxSeen + 1);
    out[shape] = list.slice(0, n).map((f) => ({ key: figureKey(f), figure: { ...f }, seen: seen.has(figureKey(f)) }));
  }
  return out;
}

export function seenFigures(state: GameState): Figure[] {
  return state.figures.map(parseFigureKey).filter((f): f is Figure => !!f);
}

// ---------------------------------------------------------------------------
// Tuning, chords, audio

export interface AudioVoice {
  id: VoiceId;
  ratio: number;
  level: number;
}

/** The chord to play: one entry per owned voice, ratio as a number, level 0..1. */
export function chordForAudio(state: GameState): AudioVoice[] {
  const out: AudioVoice[] = [];
  for (const id of VOICE_IDS) {
    const v = state.voices[id];
    if (v.owned <= 0) continue;
    const q = parseRatio(v.ratio);
    out.push({ id, ratio: q ? q.n / q.d : 1, level: voiceLevel(v.owned) });
  }
  return out;
}

export interface RatioView {
  id: string;
  name: string;
  value: number;
  /** Cents above the fundamental. */
  cents: number;
  isNew: boolean;
}

export function palette(state: GameState): RatioView[] {
  return state.ratios
    .map((id) => {
      const q = parseRatio(id) ?? { n: 1, d: 1 };
      const value = q.n / q.d;
      return { id, name: RATIO_NAMES[id] ?? id, value, cents: 1200 * Math.log2(value), isNew: state.unseen.includes(`ratio:${id}`) };
    })
    .sort((a, b) => a.value - b.value);
}

export interface ChordListEntry {
  id: string;
  name: string;
  ints: number[];
  /** "4:5:6" */
  label: string;
  found: boolean;
  held: boolean;
  foundBonus: number;
  heldBonus: number;
  hint: string;
  /** Can it be formed with the unlocked ratios at all? */
  formable: boolean;
  isNew: boolean;
}

function chordFormable(state: GameState, c: ChordDef): boolean {
  const pal = new Set(state.ratios);
  for (const r of state.ratios) {
    const x = parseRatio(r)!;
    let ok = true;
    for (let j = 1; j < c.ints.length; j++) {
      const n = x.n * c.ints[j];
      const d = x.d * c.ints[0];
      const g = gcd(n, d);
      if (!pal.has(`${n / g}/${d / g}`)) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

export interface ChordView {
  /** Distinct notes sounding, low to high (always includes 1/1). */
  notes: string[];
  /** The chord as partial numbers, e.g. [4,5,6]. */
  integers: number[];
  /** "4:5:6" */
  label: string;
  harmonicity: number;
  consonanceMult: number;
  heldMult: number;
  foundMult: number;
  held: string[];
  chords: ChordListEntry[];
}

export function chordView(state: GameState): ChordView {
  const ch = currentChord(state);
  const heldSet = new Set(ch.held);
  return {
    notes: ch.notes,
    integers: ch.integers,
    label: ch.integers.join(':'),
    harmonicity: ch.harmonicity,
    consonanceMult: ch.consonanceMult,
    heldMult: ch.heldMult,
    foundMult: foundChordMult(state),
    held: ch.held,
    chords: CHORDS.map((c) => ({
      id: c.id,
      name: c.name,
      ints: c.ints.slice(),
      label: c.ints.join(':'),
      found: state.chords.includes(c.id),
      held: heldSet.has(c.id),
      foundBonus: c.found,
      heldBonus: c.held,
      hint: c.hint,
      formable: chordFormable(state, c),
      isNew: state.unseen.includes(`chord:${c.id}`),
    })),
  };
}

// ---------------------------------------------------------------------------
// Overtone tree

export interface UpgradeView extends UpgradeDef {
  status: 'owned' | 'available' | 'locked' | 'hidden';
  affordable: boolean;
}

export function upgradesView(state: GameState): UpgradeView[] {
  return UPGRADES.map((u) => {
    const status = upgradeStatus(state, u.id) as UpgradeView['status'];
    return { ...u, status, affordable: status === 'available' && state.overtones >= u.cost };
  });
}

// ---------------------------------------------------------------------------
// Prestige, rest, descent, ending

export interface PrestigeView {
  ringOutGain: number;
  canRingOut: boolean;
  /** Run resonance at which the gain goes up by one. */
  nextOvertoneAt: number;
  threshold: number;
  overtones: number;
  canRest: boolean;
  rest: null | {
    runEarned: number; voice: VoiceId; capture?: PhenomenonId; progress: number; checks: { label: string; done: boolean }[];
    /** The movement the Rest leads to, and its permanent production multiplier (×3, ×10). */
    nextMovement: Movement; nextMovementMult: number;
  };
  /** Permanent production multiplier of the current movement. */
  movementMult: number;
}

export function prestigeView(state: GameState): PrestigeView {
  const gain = ringOutGain(state);
  let restInfo: PrestigeView['rest'] = null;
  if (state.movement !== 3) {
    const rule = REST[state.movement as 1 | 2];
    const checks = [
      { label: `Own ${VOICE_BY_ID[rule.voice].name}`, done: state.voices[rule.voice].owned >= 1 },
      { label: `Earn ${fmt(rule.runEarned)} Resonance in one run`, done: state.runEarned >= rule.runEarned },
    ];
    if (rule.capture) checks.unshift({ label: `Record ${PHENOMENON_BY_ID[rule.capture].name.toLowerCase()}`, done: state.captures[rule.capture] >= 1 });
    const nextMovement = (state.movement + 1) as Movement;
    restInfo = { ...rule, progress: logProgress(state.runEarned, rule.runEarned), checks, nextMovement, nextMovementMult: MOVEMENT_MULT[nextMovement] };
  }
  return {
    ringOutGain: gain,
    canRingOut: gain >= 1,
    nextOvertoneAt: nextOvertoneAt(state),
    threshold: OVERTONE.threshold,
    overtones: state.overtones,
    canRest: canRest(state),
    rest: restInfo,
    movementMult: MOVEMENT_MULT[state.movement],
  };
}

/** Fundamental in Hz for display: middle C halved once per octave of depth (Perseus ≈ 1.8e-15 Hz). */
export function fundamentalHz(state: GameState): number {
  return MIDDLE_C_HZ / Math.pow(2, state.depth);
}

/**
 * Root for audio.setFundamental(): the audio engine's home root (110 Hz, see
 * AUDIO_API.md) lowered one octave per octave of depth. The audio engine folds
 * voices into their registers and conveys the depth itself.
 */
export function audioRootHz(state: GameState, homeHz = 110): number {
  return homeHz / Math.pow(2, state.depth);
}

export interface DepthView {
  depth: number;
  maxDepth: number;
  /** Depth a descent right now would reach. */
  reachable: number;
  canDescend: boolean;
  /** Run resonance needed for the next octave below `reachable`. */
  nextThreshold: number;
  /** 0..1 (log scale) toward the next octave. */
  progress: number;
  perOctave: number;
  fundamentalHz: number;
  /** Depth landmarks: voices unlocked by depth, and the finale. */
  landmarks: { depth: number; id: VoiceId; reached: boolean }[];
}

export function depthView(state: GameState): DepthView {
  const reach = reachableDepth(state);
  const next = depthThreshold(reach + 1);
  const prev = reach === 0 ? 0 : depthThreshold(reach);
  const lm = VOICES.filter((v) => v.unlock.kind === 'depth' || v.unlock.kind === 'final').map((v) => {
    const d = (v.unlock as { depth: number }).depth;
    return { depth: d, id: v.id, reached: state.depth >= d };
  });
  let progress = 0;
  if (state.runEarned > prev && next > prev) progress = Math.max(0, Math.min(1, Math.log(state.runEarned / Math.max(prev, DESCENT.threshold / DESCENT.k)) / Math.log(next / Math.max(prev, DESCENT.threshold / DESCENT.k))));
  return {
    depth: state.depth,
    maxDepth: state.maxDepth,
    reachable: reach,
    canDescend: state.movement === 3 && reach > state.depth,
    nextThreshold: next,
    progress,
    perOctave: depthMultiplierPerOctave(state),
    fundamentalHz: fundamentalHz(state),
    landmarks: lm,
  };
}

export function octaveDepth(state: GameState): number {
  return state.depth;
}

export interface EndingView {
  ready: boolean;
  ended: boolean;
  checks: { label: string; done: boolean }[];
  /** Series ratios still missing from the chord. */
  missing: string[];
}

export function endingView(state: GameState): EndingView {
  const notes = new Set(currentChord(state).notes);
  const missing = SERIES_ON_ROOT.filter((r) => !notes.has(r));
  return {
    ready: endingReady(state),
    ended: state.ended,
    checks: [
      { label: `Descend ${DESCENT.perseus} octaves below middle C`, done: state.depth >= DESCENT.perseus },
      { label: 'Own the first sound', done: state.voices.first.owned >= 1 },
      { label: 'Tune the first sound to 1/1', done: state.voices.first.ratio === '1/1' },
      { label: 'Sound 8:9:10:11:12:13:14:15:16 above it', done: missing.length === 0 },
    ],
    missing,
  };
}

// ---------------------------------------------------------------------------
// Stations

export interface StationView {
  index: number;
  x: number;
  y: number;
  placed: boolean;
  quality: number;
  target: PhenomenonId;
  targetName: string;
  progress: number;
  /** Seconds per capture at this placement. */
  secondsPerCapture: number;
  /** Seconds until the next capture. */
  eta: number;
}

export interface StationsView {
  active: boolean;
  /** True while placement matters (Movement II). */
  placeable: boolean;
  capacity: number;
  stations: StationView[];
  recordings: number;
  recordingMult: number;
  /** Next lifetime-recordings total that adds a station, or null. */
  nextStationAt: number | null;
  phenomena: { id: PhenomenonId; name: string; voice: VoiceId; available: boolean; captures: number; seconds: number; reward: number; flavor: string; boost: number }[];
  /** Suggested antinode spots for the current Earth figure. */
  spots: { x: number; y: number; intensity: number }[];
}

export function stationsView(state: GameState): StationsView {
  const speed = getMods(state).stationSpeed;
  const avail = new Set(availablePhenomena(state));
  const stations = state.stations.map((s, index) => {
    const ph = PHENOMENON_BY_ID[s.target];
    const spc = s.quality > 0 ? ph.seconds / (s.quality * speed) : Infinity;
    return {
      index, x: s.x, y: s.y, placed: s.placed, quality: s.quality, target: s.target, targetName: ph.name,
      progress: s.progress, secondsPerCapture: spc, eta: (1 - s.progress) * spc,
    };
  });
  const nextAt = STATIONS.milestones.find((m) => state.recordings < m) ?? null;
  return {
    active: state.movement >= 2,
    placeable: state.movement === 2,
    capacity: stationCapacity(state),
    stations,
    recordings: state.recordings,
    recordingMult: recordingMultiplier(state),
    nextStationAt: nextAt,
    phenomena: PHENOMENA.map((p) => ({
      id: p.id, name: p.name, voice: p.voice, available: avail.has(p.id), captures: state.captures[p.id],
      seconds: p.seconds, reward: p.reward, flavor: p.flavor, boost: 1 + STATIONS.perCapture * state.captures[p.id],
    })),
    spots: state.movement === 2 ? antinodeSpots(earthFigure(state), 6) : [],
  };
}

/** Placement quality (0..1) a station would have at (x, y) on the current Earth figure. */
export function stationQualityAt(state: GameState, x: number, y: number): number {
  if (Math.hypot(x, y) > 1) return 0;
  return STATIONS.floor + (1 - STATIONS.floor) * figureIntensity(earthFigure(state), x, y);
}

// ---------------------------------------------------------------------------
// Bow

export interface BowView {
  pressure: number;
  /** Effective target (max of manual pressure and the bow arm). */
  target: number;
  amp: number;
  arm: number;
  /** Resonance/s from bowing at full amplitude and right now. */
  full: number;
  now: number;
  ringDownSeconds: number;
}

export function bowView(state: GameState): BowView {
  const r = computeRates(state);
  return {
    pressure: state.bow.pressure,
    target: bowTarget(state),
    amp: state.bow.amp,
    arm: getMods(state).arm,
    full: r.bowFull,
    now: r.bowNow,
    ringDownSeconds: ringDownTau(state),
  };
}

// ---------------------------------------------------------------------------
// Goals

export interface Goal {
  id: string;
  label: string;
  /** 0..1 */
  progress: number;
  /** Seconds at the current rate, if meaningful. */
  eta: number | null;
}

export function logProgress(cur: number, target: number): number {
  if (!(target > 1)) return cur >= target ? 1 : 0;
  return Math.max(0, Math.min(1, Math.log10(1 + Math.max(0, cur)) / Math.log10(1 + target)));
}

/** Upcoming goals, most important first. goals(state)[0] is "the next goal". */
export function goals(state: GameState): Goal[] {
  const out: Goal[] = [];
  const rate = computeRates(state).total;
  const etaTo = (target: number, cur: number) => {
    if (cur >= target) return 0;
    const t = rate > 0 ? (target - cur) / rate : NaN;
    return Number.isFinite(t) ? t : null;
  };
  if (state.ended) out.push({ id: 'freePlay', label: 'Free play: keep descending, collect every figure', progress: 1, eta: null });
  if (endingReady(state)) out.push({ id: 'ending', label: 'Sound the first note', progress: 1, eta: 0 });
  if (state.movement === 3 && !state.ended) {
    if (state.depth >= DESCENT.perseus) {
      const e = endingView(state);
      const done = e.checks.filter((c) => c.done).length;
      out.push({ id: 'ending', label: e.checks.find((c) => !c.done)?.label ?? 'Sound the first note', progress: done / e.checks.length, eta: null });
    }
    const d = depthView(state);
    out.push({ id: 'descent', label: d.canDescend ? `Descend to ${d.reachable} octaves` : `Reach ${d.depth + 1} octaves deep`, progress: d.canDescend ? 1 : d.progress, eta: etaTo(depthThreshold(state.depth + 1), state.runEarned) });
  }
  if (state.movement !== 3 && canRest(state)) out.push({ id: 'rest', label: state.movement === 1 ? 'Rest, then begin the Earth' : 'Rest, then begin the sky', progress: 1, eta: 0 });
  // next voice
  const teaser = VOICES.find((v) => v.movement === state.movement && !state.voices[v.id].revealed);
  if (teaser) {
    const u = teaser.unlock;
    if (u.kind === 'earned') out.push({ id: `voice:${teaser.id}`, label: `Hear a new voice`, progress: logProgress(state.runEarned, u.amount), eta: etaTo(u.amount, state.runEarned) });
    else if (u.kind === 'capture') {
      const st = state.stations.filter((s) => s.target === u.phenomenon);
      const best = st.reduce((m, s) => Math.max(m, s.progress), 0);
      out.push({ id: `voice:${teaser.id}`, label: `Record ${PHENOMENON_BY_ID[u.phenomenon].name.toLowerCase()}`, progress: best, eta: null });
    } else if (u.kind === 'depth' || u.kind === 'final') {
      out.push({ id: `voice:${teaser.id}`, label: `Descend ${u.depth} octaves`, progress: Math.min(1, state.depth / u.depth), eta: null });
    }
  }
  if (state.movement !== 3) {
    const rule = REST[state.movement as 1 | 2];
    if (!canRest(state)) out.push({ id: 'movement', label: state.movement === 1 ? 'Finish the workshop' : 'Finish the Earth', progress: logProgress(state.runEarned, rule.runEarned), eta: null });
  }
  if (state.overtonesEarned === 0 && ringOutGain(state) < 1) out.push({ id: 'ringOut', label: 'Let it ring out', progress: logProgress(state.runEarned, OVERTONE.threshold), eta: etaTo(OVERTONE.threshold, state.runEarned) });
  if (hasFeature(state, 'modes')) {
    const c = modeCost(state);
    out.push({ id: 'mode', label: 'Next mode', progress: Math.min(1, state.resonance / c), eta: etaTo(c, state.resonance) });
  }
  return out;
}

export function nextGoal(state: GameState): Goal | null {
  return goals(state)[0] ?? null;
}

// ---------------------------------------------------------------------------
// Misc

export function isNew(state: GameState, key: string): boolean {
  return state.unseen.includes(key);
}

export function chordName(id: string): string {
  return CHORD_BY_ID[id]?.name ?? id;
}

export function ratioName(id: string): string {
  return RATIO_NAMES[id] ?? id;
}

export { MILESTONES, PHENOMENA };
