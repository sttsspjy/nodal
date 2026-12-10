// Internal state mutations shared by tick() and the public actions.

import {
  CHORD_BY_ID, DESCENT, MODE_UNLOCKS, PHENOMENA, PHENOMENON_BY_ID, REST, SERIES_ON_ROOT, STATIONS,
  UPGRADE_BY_ID, VOICES, VOICE_BY_ID,
} from './config';
import {
  chordAlpha, computeRates, currentChord, evaluateNotes, getMods, hasAuto, maxAffordable, milestoneCount,
  modeCost, modeMultiplier, nextMilestone, reachableDepth, ringOutGain, safe, stationCapacity, voiceCost, voiceUnitBase,
} from './economy';
import { pushEvent } from './events';
import { antinodeSpots, figureFor, figureIntensity, figureKey } from './figures';
import { pick } from './rng';
import type { FeatureId, Figure, GameState, Movement, PhenomenonId, StationState, VoiceId } from './types';
import { PHENOMENON_IDS, VOICE_IDS } from './types';

export function hasFeature(state: GameState, f: FeatureId): boolean {
  return state.features.includes(f);
}

export function addFeature(state: GameState, f: FeatureId): void {
  if (state.features.includes(f)) return;
  state.features.push(f);
  pushEvent(state, { type: 'featureUnlocked', feature: f });
  markUnseen(state, `feature:${f}`);
}

export function clearUnseen(state: GameState, key: string): void {
  const i = state.unseen.indexOf(key);
  if (i >= 0) state.unseen.splice(i, 1);
}

export function markUnseen(state: GameState, key: string): void {
  if (!state.unseen.includes(key)) state.unseen.push(key);
  if (state.unseen.length > 200) state.unseen.splice(0, state.unseen.length - 200);
}

export function unlockRatio(state: GameState, r: string): void {
  if (state.ratios.includes(r)) return;
  state.ratios.push(r);
  pushEvent(state, { type: 'ratioUnlocked', ratio: r });
  markUnseen(state, `ratio:${r}`);
}

/** Add a figure to the figure book. Returns true if it is new. */
export function addFigure(state: GameState, f: Figure): boolean {
  const k = figureKey(f);
  if (state.figures.includes(k)) return false;
  state.figures.push(k);
  return true;
}

// ---------------------------------------------------------------------------
// Purchases

export function buyVoiceInternal(state: GameState, id: VoiceId, count: number, auto: boolean): number {
  if (count < 1) return 0;
  const cost = voiceCost(state, id, count);
  if (!(cost <= state.resonance)) return 0;
  const v = state.voices[id];
  const before = v.owned;
  state.resonance = safe(Math.max(0, state.resonance - cost));
  v.owned += count;
  if (before === 0) clearUnseen(state, `voice:${id}`);
  state.stats.purchases++;
  if (!auto) state.stats.manualPurchases++;
  const mBefore = milestoneCount(before);
  const mAfter = milestoneCount(v.owned);
  if (mAfter > mBefore) {
    pushEvent(state, { type: 'milestone', id, owned: v.owned, mult: Math.pow(getMods(state).milestoneMult, mAfter) });
  }
  pushEvent(state, { type: 'voiceBought', id, count, owned: v.owned, auto });
  return count;
}

export function buyModeInternal(state: GameState, auto: boolean): boolean {
  const cost = modeCost(state);
  if (!(cost <= state.resonance)) return false;
  state.resonance = safe(Math.max(0, state.resonance - cost));
  state.mode++;
  state.stats.purchases++;
  if (!auto) state.stats.manualPurchases++;
  const mvIdx = state.movement - 1;
  state.bestMode[mvIdx] = Math.max(state.bestMode[mvIdx], state.mode);
  const fig = figureFor(state.movement, state.mode);
  const first = addFigure(state, fig);
  pushEvent(state, { type: 'modeReached', mode: state.mode, figure: fig, firstTime: first, auto });
  if (first) markUnseen(state, `figure:${figureKey(fig)}`);
  refreshStations(state);
  return true;
}

// ---------------------------------------------------------------------------
// Resets

export function resetRun(state: GameState): void {
  const mods = getMods(state);
  state.stats.longestRun = Math.max(state.stats.longestRun, state.runTime);
  state.resonance = Math.max(START_RESONANCE, mods.startResonance);
  state.runEarned = 0;
  state.runTime = 0;
  for (const id of VOICE_IDS) state.voices[id].owned = 0;
  state.mode = 0;
  state.bow.amp = 0;
  state.bow.vel = 0;
  for (const k of Object.keys(state.flags)) if (k.startsWith('run:')) delete state.flags[k];
  addFigure(state, figureFor(state.movement, 0));
  refreshStations(state);
}

export function canRest(state: GameState): boolean {
  if (state.movement === 3) return false;
  const rule = REST[state.movement as 1 | 2];
  if (state.runEarned < rule.runEarned) return false;
  if (state.voices[rule.voice].owned < 1) return false;
  if (rule.capture && state.captures[rule.capture] < 1) return false;
  return true;
}

export function endingReady(state: GameState): boolean {
  if (state.ended || state.movement !== 3) return false;
  if (state.depth < DESCENT.perseus) return false;
  const first = state.voices.first;
  if (first.owned < 1 || first.ratio !== '1/1') return false;
  const notes = new Set(currentChord(state).notes);
  return SERIES_ON_ROOT.every((r) => notes.has(r));
}

// ---------------------------------------------------------------------------
// Stations (Movement II)

const qualityCache = new Map<string, number>();

/** Listening quality 0.15..1 of a spot on a figure (memoised: Bessel evaluation is not cheap). */
export function stationQuality(fig: Figure, x: number, y: number): number {
  const key = `${figureKey(fig)}|${x}|${y}`;
  let q = qualityCache.get(key);
  if (q === undefined) {
    q = STATIONS.floor + (1 - STATIONS.floor) * figureIntensity(fig, x, y);
    if (qualityCache.size > 4000) qualityCache.clear();
    qualityCache.set(key, q);
  }
  return q;
}

export function availablePhenomena(state: GameState): PhenomenonId[] {
  if (state.movement < 2) return [];
  const out: PhenomenonId[] = [];
  for (let i = 0; i < PHENOMENA.length; i++) {
    if (i === 0 || state.captures[PHENOMENA[i - 1].id] >= 1) out.push(PHENOMENA[i].id);
    else break;
  }
  return out;
}

function defaultTarget(state: GameState): PhenomenonId {
  const avail = availablePhenomena(state);
  for (const p of avail) if (state.captures[p] < 1) return p;
  return avail[avail.length - 1] ?? 'evensong';
}

export function earthFigure(state: GameState): Figure {
  return figureFor(2, state.movement === 2 ? state.mode : Math.max(0, state.bestMode[1]));
}

/** Recompute station qualities after the Earth figure changed (or auto-place with the array). */
export function refreshStations(state: GameState): void {
  if (state.movement !== 2 || state.stations.length === 0) return;
  const fig = earthFigure(state);
  if (hasAuto(state, 'array')) {
    const spots = antinodeSpots(fig, Math.max(state.stations.length, 4));
    state.stations.forEach((s, i) => {
      const p = spots[i % spots.length];
      s.x = p.x;
      s.y = p.y;
      s.placed = true;
    });
  }
  for (const s of state.stations) s.quality = s.placed ? stationQuality(fig, s.x, s.y) : 0;
}

export function ensureStations(state: GameState): void {
  if (state.movement < 2) return;
  const cap = stationCapacity(state);
  if (state.stations.length >= cap) return;
  const fig = earthFigure(state);
  const spots = antinodeSpots(fig, 8, 0.3);
  let added = 0;
  while (state.stations.length < cap) {
    const free = spots.find((p) => state.stations.every((s) => Math.hypot(s.x - p.x, s.y - p.y) > 0.25)) ?? spots[0];
    const st: StationState = {
      x: free.x,
      y: free.y,
      placed: true,
      target: defaultTarget(state),
      progress: 0,
      quality: state.movement === 2 ? stationQuality(fig, free.x, free.y) : 1,
    };
    state.stations.push(st);
    added++;
  }
  if (added) {
    pushEvent(state, { type: 'stationsAdded', count: state.stations.length });
    markUnseen(state, 'stations');
  }
}

function capture(state: GameState, index: number, times: number): void {
  const s = state.stations[index];
  const ph = PHENOMENON_BY_ID[s.target];
  const first = state.captures[ph.id] === 0;
  state.captures[ph.id] += times;
  const gained = ph.reward * getMods(state).recordingMult * times;
  state.recordings = safe(state.recordings + gained);
  pushEvent(state, {
    type: 'stationCapture', station: index, phenomenon: ph.id, firstTime: first,
    detail: pick(state, ph.details), recordings: gained,
  });
  if (first) {
    markUnseen(state, `phenomenon:${ph.id}`);
    // Stations that were listening for this sound move on to the next unheard one.
    const next = defaultTarget(state);
    for (const o of state.stations) if (o.target === ph.id && next !== ph.id) {
      o.target = next;
      o.progress = 0;
    }
  }
}

export function advanceStations(state: GameState, h: number): void {
  if (state.movement < 2 || state.stations.length === 0) return;
  const speed = getMods(state).stationSpeed;
  for (let i = 0; i < state.stations.length; i++) {
    const s = state.stations[i];
    if (!s.placed) continue;
    const ph = PHENOMENON_BY_ID[s.target];
    if (!ph) continue;
    s.progress += (s.quality * speed * h) / ph.seconds;
    if (s.progress >= 1) {
      const n = Math.floor(s.progress);
      s.progress -= n;
      capture(state, i, n);
    }
    if (!Number.isFinite(s.progress) || s.progress < 0) s.progress = 0;
  }
}

// ---------------------------------------------------------------------------
// Tuning search (auto-tune and the sim)

const bestCache = new Map<string, string[]>();

/** Value the tuner maximises: consonance × held named chords. */
function noteSetValue(notes: string[], alpha: number): number {
  const e = evaluateNotes(notes, alpha);
  return e.consonanceMult * e.heldMult;
}

/** Greedy search for the best set of distinct notes (excluding 1/1) using at most maxNotes voices. */
export function bestNoteSet(palette: string[], maxNotes: number, alpha: number): string[] {
  const pal = palette.filter((r) => r !== '1/1');
  const key = `${pal.join(',')}|${maxNotes}|${alpha}`;
  const hit = bestCache.get(key);
  if (hit) return hit.slice();
  const chosen: string[] = [];
  let cur = noteSetValue(chosen, alpha);
  while (chosen.length < maxNotes) {
    let best = '';
    let bestVal = cur;
    for (const r of pal) {
      if (chosen.includes(r)) continue;
      const v = noteSetValue([...chosen, r], alpha);
      if (v > bestVal * 1.0000001) {
        bestVal = v;
        best = r;
      }
    }
    if (!best) break;
    chosen.push(best);
    cur = bestVal;
  }
  if (bestCache.size > 2000) bestCache.clear();
  bestCache.set(key, chosen.slice());
  return chosen;
}

/** Assign a set of notes to owned voices, keeping voices that already play a wanted note. */
export function applyNoteSet(state: GameState, notes: string[]): void {
  const owned = VOICE_IDS.filter((id) => state.voices[id].owned > 0 && id !== 'first');
  const want = new Set(notes);
  const free: VoiceId[] = [];
  for (const id of owned) {
    const r = state.voices[id].ratio;
    if (want.has(r)) want.delete(r);
    else free.push(id);
  }
  const rest = [...want];
  for (const id of free) state.voices[id].ratio = rest.shift() ?? '1/1';
  if (state.voices.first.owned > 0 || state.voices.first.revealed) state.voices.first.ratio = '1/1';
}

export function ownedVoiceCount(state: GameState): number {
  let n = 0;
  for (const id of VOICE_IDS) if (state.voices[id].owned > 0 && id !== 'first') n++;
  return n;
}

// autoTune() runs every automation pass; skip the search while nothing it depends on changed.
let atState: GameState | null = null;
let atKey = '';
const atRatios: string[] = VOICE_IDS.map(() => '');

const SERIES_ABOVE_ROOT = SERIES_ON_ROOT.filter((r) => r !== '1/1');

/** Endgame: the first sound is owned at Perseus depth and the voices/ratios can form the whole series. */
export function seriesPossible(state: GameState): boolean {
  return state.movement === 3 && !state.ended && state.depth >= DESCENT.perseus && state.voices.first.owned > 0
    && SERIES_ABOVE_ROOT.every((r) => state.ratios.includes(r)) && ownedVoiceCount(state) >= SERIES_ABOVE_ROOT.length;
}

function autoTuneKey(state: GameState): string {
  let mask = 0;
  for (let i = 0; i < VOICE_IDS.length; i++) if (state.voices[VOICE_IDS[i]].owned > 0) mask |= 1 << i;
  return `${mask}|${state.ratios.length}|${chordAlpha(state)}|${seriesPossible(state)}`;
}

/**
 * The Tuning hand: retune owned voices to the most consonant set the tuner finds.
 * In the endgame it tunes the harmonic series over the first sound instead, so the
 * player only has to choose to play it.
 */
export function autoTune(state: GameState): void {
  const key = autoTuneKey(state);
  if (atState === state && atKey === key && VOICE_IDS.every((id, i) => state.voices[id].ratio === atRatios[i])) return;
  const notes = seriesPossible(state) ? SERIES_ABOVE_ROOT : bestNoteSet(state.ratios, ownedVoiceCount(state), chordAlpha(state));
  applyNoteSet(state, notes);
  atState = state;
  atKey = key;
  VOICE_IDS.forEach((id, i) => (atRatios[i] = state.voices[id].ratio));
}

// ---------------------------------------------------------------------------
// Automation

/** Every run starts with enough for one fork, so a player who never bows is never stuck. */
export const START_RESONANCE = 10;
/** Voice units costing under this share of the next mode are always bought (negligible delay). */
export const CHEAP_SHARE = 0.02;

const GROUPS: Record<'workshop' | 'earth' | 'sky', Movement> = { workshop: 1, earth: 2, sky: 3 };
/** Voice ids per autobuyer group, most expensive first. */
const GROUP_IDS: Record<'workshop' | 'earth' | 'sky', VoiceId[]> = {
  workshop: VOICES.filter((v) => v.movement === GROUPS.workshop).map((v) => v.id).reverse(),
  earth: VOICES.filter((v) => v.movement === GROUPS.earth).map((v) => v.id).reverse(),
  sky: VOICES.filter((v) => v.movement === GROUPS.sky).map((v) => v.id).reverse(),
};
const GROUP_KEYS = ['sky', 'earth', 'workshop'] as const;
/** Voice autobuyers hold back when the next mode is this many seconds of income away. */
export const MODE_RESERVE_SECONDS = 30;

/**
 * Voice autobuyers are payback-aware: they buy a unit only while it pays for itself
 * faster than the next mode would (cost / Δrate ≤ mode cost / (rate·(μ−1))), so they
 * never starve the next figure by pouring resonance into ever-pricier voices.
 * Units costing under CHEAP_SHARE of the next mode are bought regardless: they keep
 * small purchases flowing while a mode is being saved for, and milestones (×2 output
 * at 25, 50, 100...) make voices worth more than the payback estimate says.
 */
export function runAutomation(state: GameState): void {
  if (hasAuto(state, 'modes')) {
    let n = 0;
    while (n < 25 && buyModeInternal(state, true)) n++;
  }
  const groupsOn = GROUP_KEYS.filter((k) => hasAuto(state, k));
  if (groupsOn.length) {
    const rates = computeRates(state);
    let reserve = 0;
    let modePayback = Infinity;
    let cheap = 0;
    if (hasFeature(state, 'modes')) {
      const mc = modeCost(state);
      cheap = mc * CHEAP_SHARE;
      const gainMode = rates.total * (modeMultiplier(state) - 1);
      modePayback = gainMode > 0 ? mc / gainMode : Infinity;
      if (mc <= state.resonance + rates.voiceTotal * MODE_RESERVE_SECONDS) reserve = mc;
    }
    const G = rates.global;
    for (const key of groupsOn) {
      for (const id of GROUP_IDS[key]) {
        if (!state.voices[id].revealed) continue;
        const budget = state.resonance - reserve;
        // units that are trivially cheap next to the mode being saved for
        const kCheap = maxAffordable(state, id, Math.min(state.resonance, cheap));
        if (budget <= 0) {
          if (kCheap > 0) buyVoiceInternal(state, id, kCheap, true);
          continue;
        }
        let k = maxAffordable(state, id, budget);
        if (k <= 0) continue;
        const def = VOICE_BY_ID[id];
        const n = state.voices[id].owned;
        const unit = voiceUnitBase(state, id, n) * G;
        if (n > 0 && unit > 0 && Number.isFinite(modePayback)) {
          // units j = 0.. keep payback ≤ modePayback while cost_j/unit ≤ modePayback
          const first = def.baseCost * Math.pow(def.growth, n);
          const jMax = Math.floor(Math.log((modePayback * unit) / first) / Math.log(def.growth)) + 1;
          const nm = nextMilestone(n);
          const reachMilestone = nm !== null && nm - n <= k ? nm - n : 0;
          const kPay = Math.max(jMax, reachMilestone, 0);
          k = Math.min(k, Math.max(kPay, kCheap));
        }
        if (k > 0) buyVoiceInternal(state, id, k, true);
      }
    }
  }
  if (hasAuto(state, 'tune') && hasFeature(state, 'tuning')) autoTune(state);
}

// ---------------------------------------------------------------------------
// Unlock checks (run after every step and action)

function revealVoice(state: GameState, id: VoiceId): void {
  const v = state.voices[id];
  if (v.revealed) return;
  v.revealed = true;
  pushEvent(state, { type: 'voiceRevealed', id });
  markUnseen(state, `voice:${id}`);
}

export function checkUnlocks(state: GameState): void {
  // Features
  if (!hasFeature(state, 'modes') && (state.runEarned >= 25 || state.mode > 0)) addFeature(state, 'modes');
  for (const u of MODE_UNLOCKS) {
    if (state.bestMode[0] >= u.mode) {
      if (u.feature && !hasFeature(state, u.feature)) addFeature(state, u.feature);
      if (u.ratios) for (const r of u.ratios) unlockRatio(state, r);
    }
  }
  // Upgrade ratio grants (idempotent; covers saves made before a ratio list changed)
  for (const id of state.upgrades) {
    const u = UPGRADE_BY_ID[id];
    if (!u) continue;
    for (const e of u.effects) if (e.kind === 'ratios') for (const r of e.ratios) unlockRatio(state, r);
  }
  // Voices
  for (const def of VOICES) {
    if (state.voices[def.id].revealed) continue;
    const u = def.unlock;
    let ok = false;
    switch (u.kind) {
      case 'start': ok = true; break;
      case 'earned': ok = state.movement >= def.movement && state.runEarned >= u.amount; break;
      case 'capture': ok = state.captures[u.phenomenon] >= 1; break;
      case 'depth': ok = state.movement === 3 && state.depth >= u.depth; break;
      case 'final': ok = state.movement === 3 && state.depth >= u.depth && state.voices[u.requires].owned >= 1; break;
    }
    if (ok) revealVoice(state, def.id);
  }
  // Chords
  if (hasFeature(state, 'tuning')) {
    const ch = currentChord(state);
    for (const id of ch.held) {
      if (state.chords.includes(id)) continue;
      state.chords.push(id);
      pushEvent(state, { type: 'chordDiscovered', id, name: CHORD_BY_ID[id]?.name ?? id });
      markUnseen(state, `chord:${id}`);
    }
  }
  // Ready notices
  if (!state.flags['run:ringOut'] && ringOutGain(state) >= 1) {
    state.flags['run:ringOut'] = true;
    addFeature(state, 'ringOut');
    pushEvent(state, { type: 'ringOutReady' });
  }
  if (!state.flags['run:rest'] && canRest(state)) {
    state.flags['run:rest'] = true;
    pushEvent(state, { type: 'restReady' });
  }
  if (state.movement === 3 && !state.flags['run:descent'] && reachableDepth(state) > state.depth) {
    state.flags['run:descent'] = true;
    pushEvent(state, { type: 'descentReady' });
  }
  if (!state.flags['endingReady'] && endingReady(state)) {
    state.flags['endingReady'] = true;
    pushEvent(state, { type: 'endingReady' });
  }
  ensureStations(state);
  if (state.runEarned > state.stats.bestRunEarned) state.stats.bestRunEarned = state.runEarned;
}

export function phenomenonIds(): readonly PhenomenonId[] {
  return PHENOMENON_IDS;
}

export function voiceIdValid(id: unknown): id is VoiceId {
  return typeof id === 'string' && (VOICE_IDS as readonly string[]).includes(id);
}

export function voiceMovement(id: VoiceId): Movement {
  return VOICE_BY_ID[id].movement;
}
