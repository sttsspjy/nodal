// Scripted players. Used by the pacing simulator (sim/run.ts) and by debugJumpTo().
// They only use the public actions and selectors, like a human would.

import { CHORDS, DESCENT, REST, SERIES_ON_ROOT, UPGRADES, type ChordDef } from './config';
import {
  buyMode, buyUpgrade, buyVoice, descend, placeStation, playFirstSound, rest, ringOut, setBow, setStationTarget, tune,
} from './actions';
import { applyNoteSet, availablePhenomena, bestNoteSet, canRest, earthFigure, endingReady, hasFeature, ownedVoiceCount } from './core';
import {
  bowFraction, chordAlpha, computeRates, getMods, modeCost, modeMultiplier, reachableDepth, ringOutGain, voiceCost, depthThreshold,
} from './economy';
import { antinodeSpots } from './figures';
import { parseRatio, reduce, ratioKey } from './ratio';
import { voiceView } from './selectors';
import { tick } from './tick';
import type { GameState, PhenomenonId, VoiceId } from './types';
import { VOICE_IDS } from './types';

export interface PolicyConfig {
  name: string;
  /** Seconds between decisions: uniform in [min, max] (seeded). */
  actEvery: [number, number];
  bow: 'attentive' | 'casual' | 'never';
  /** Try to discover named chords (needs the player to read hints). */
  exploreChords: boolean;
  /** Ring-out patience: ring out once gain/runTime falls below this fraction of its peak. */
  patience: number;
  /** Sound the first note as soon as possible (default true). */
  playEnding?: boolean;
}

export const ATTENTIVE: PolicyConfig = { name: 'attentive', actEvery: [3, 5], bow: 'attentive', exploreChords: true, patience: 0.6 };
export const CASUAL: PolicyConfig = { name: 'casual', actEvery: [45, 60], bow: 'casual', exploreChords: true, patience: 0.5 };
export const IDLE: PolicyConfig = { name: 'idle', actEvery: [120, 120], bow: 'never', exploreChords: false, patience: 0.5 };

export interface ActLog {
  manualPurchases: number;
  actions: string[];
}

/** Upgrade order a thoughtful player follows (cheap quality of life early, spine otherwise). */
export const UPGRADE_PRIORITY = [
  'h2', 'arm1', 'h3', 'autoWorkshop', 'rosin', 'h4', 'sympathetic', 'autoModes', 'h5', 'workshopVoices', 'autoTune',
  'h6', 'arm2', 'resonantOvertones', 'h7', 'array', 'autoEarth', 'h8', 'station3', 'h9', 'archive', 'h10',
  'earthVoices', 'arm3', 'h11', 'autoSky', 'h12', 'longSustain', 'h13', 'skyVoices', 'h14', 'h15', 'h16',
];

/** A tuning (ratio per voice) that sounds `chord`, using unlocked ratios and owned voices, or null. */
export function chordVoicing(state: GameState, chord: ChordDef): string[] | null {
  const pal = new Set(state.ratios);
  const voices = ownedVoiceCount(state);
  let best: string[] | null = null;
  for (const r of state.ratios) {
    const x = parseRatio(r)!;
    const notes: string[] = [];
    let ok = true;
    for (let j = 0; j < chord.ints.length; j++) {
      const k = ratioKey(reduce(x.n * chord.ints[j], x.d * chord.ints[0]));
      if (!pal.has(k)) { ok = false; break; }
      if (k !== '1/1') notes.push(k);
    }
    if (!ok || notes.length > voices) continue;
    if (!best || notes.length < best.length) best = notes;
  }
  return best;
}

export class Player {
  cfg: PolicyConfig;
  nextActAt = 0;
  bowUntil = -1;
  private rng: number;
  private peakRate = 0;
  private peakDepthRate = 0;
  private runId = -1;
  manualPurchases = 0;

  constructor(cfg: PolicyConfig, seed = 7) {
    this.cfg = cfg;
    this.rng = seed >>> 0;
  }

  private rand(): number {
    let t = (this.rng = (this.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Bow pressure the player applies at this moment. */
  bowPressure(state: GameState): number {
    return state.time < this.bowUntil ? 1 : 0;
  }

  /** Is it time to act? */
  due(state: GameState): boolean {
    return state.time >= this.nextActAt;
  }

  act(state: GameState): ActLog {
    const log: ActLog = { manualPurchases: 0, actions: [] };
    const [a, b] = this.cfg.actEvery;
    const interval = a + (b - a) * this.rand();
    this.nextActAt = state.time + interval;
    const runKey = state.stats.ringOuts * 1000 + state.stats.rests * 100000 + state.stats.descents;
    if (runKey !== this.runId) {
      this.runId = runKey;
      this.peakRate = 0;
      this.peakDepthRate = 0;
    }

    this.ending(state, log);
    if (state.ended) return log;

    if (canRest(state)) {
      if (rest(state).ok) log.actions.push('rest');
    }
    if (state.movement === 3) this.maybeDescend(state, log);
    else this.maybeRingOut(state, log);

    this.buyUpgrades(state, log);
    this.tuneChords(state, log);
    this.manageStations(state);
    this.buyThings(state, log);
    this.decideBow(state, interval);
    this.manualPurchases += log.manualPurchases;
    return log;
  }

  private ending(state: GameState, log: ActLog): void {
    if (state.movement !== 3 || state.depth < DESCENT.perseus || state.voices.first.owned < 1) return;
    if (!endingReady(state)) {
      // Form the harmonic series over the first sound if the palette allows it.
      const need = SERIES_ON_ROOT.filter((r) => r !== '1/1');
      if (need.every((r) => state.ratios.includes(r)) && ownedVoiceCount(state) >= need.length) {
        applyNoteSet(state, need);
        tune(state, 'first', '1/1');
      }
    }
    if (this.cfg.playEnding !== false && endingReady(state) && playFirstSound(state).ok) log.actions.push('ending');
  }

  private maybeRingOut(state: GameState, log: ActLog): void {
    const gain = ringOutGain(state);
    if (gain < 1 || state.runTime < 30) return;
    // Close to finishing the movement? Keep going.
    const rule = REST[state.movement as 1 | 2];
    const rate = computeRates(state).total;
    const restEta = (rule.runEarned - state.runEarned) / Math.max(rate, 1e-9);
    const restNear = restEta < 240 && state.voices[rule.voice].revealed && (!rule.capture || state.captures[rule.capture] > 0);
    if (restNear) return;
    const otRate = gain / (state.runTime + 15);
    if (otRate > this.peakRate) this.peakRate = otRate;
    // A thoughtful player rings out when the gain buys the next couple of upgrades they want,
    // or when the overtones-per-minute of this run has peaked.
    const bundle = this.bundleCost(state, 2);
    const buysBundle = bundle !== null && state.overtones + gain >= bundle;
    const cheapest = this.cheapestWantedUpgrade(state);
    const enough = cheapest === null || state.overtones + gain >= cheapest;
    // ...and never for a trivial amount (less than a quarter of what they have earned so far).
    const meaningful = gain >= Math.max(1, 0.25 * state.overtonesEarned);
    if (meaningful && (buysBundle || (enough && otRate < this.peakRate * this.cfg.patience))) {
      if (ringOut(state).ok) log.actions.push(`ringOut+${gain}`);
    }
  }

  /** Total cost of the next `n` upgrades in priority order that are (or will be) buyable. */
  private bundleCost(state: GameState, n: number): number | null {
    const owned = new Set(state.upgrades);
    let sum = 0;
    let k = 0;
    for (const id of UPGRADE_PRIORITY) {
      if (owned.has(id)) continue;
      const u = UPGRADES.find((x) => x.id === id);
      if (!u || u.movement > state.movement) continue;
      if (!u.requires.every((r) => owned.has(r))) continue;
      owned.add(id);
      sum += u.cost;
      if (++k >= n) break;
    }
    return k === 0 ? null : sum;
  }

  private lastReach = 0;
  private lastReachAt = 0;

  private maybeDescend(state: GameState, log: ActLog): void {
    const to = reachableDepth(state);
    if (to <= state.depth) return;
    if (to !== this.lastReach) {
      this.lastReach = to;
      this.lastReachAt = state.time;
    }
    // final run: once the series can be tuned, stop descending and build up to the first sound
    if (state.depth >= DESCENT.perseus && state.voices.first.revealed && SERIES_ON_ROOT.every((r) => state.ratios.includes(r))) return;
    const landmarks = [16, 38, DESCENT.perseus];
    const crossesLandmark = landmarks.some((d) => state.depth < d && to >= d);
    const rate = (to - state.depth) / (state.runTime + 15);
    if (rate > this.peakDepthRate) this.peakDepthRate = rate;
    // descend at a landmark, when octaves-per-minute has peaked, or when the next octave is slow in coming
    const stalled = state.time - this.lastReachAt > 45;
    const worthIt = to - state.depth >= Math.max(2, Math.ceil(0.15 * state.depth));
    if (crossesLandmark || worthIt || rate < this.peakDepthRate * this.cfg.patience || stalled) {
      if (descend(state).ok) log.actions.push(`descend→${to}`);
    }
  }

  private cheapestWantedUpgrade(state: GameState): number | null {
    let best: number | null = null;
    for (const u of UPGRADES) {
      if (state.upgrades.includes(u.id)) continue;
      if (state.movement < u.movement) continue;
      if (!u.requires.every((r) => state.upgrades.includes(r))) continue;
      if (best === null || u.cost < best) best = u.cost;
    }
    return best;
  }

  private buyUpgrades(state: GameState, log: ActLog): void {
    for (const id of UPGRADE_PRIORITY) {
      if (state.upgrades.includes(id)) continue;
      const r = buyUpgrade(state, id);
      if (r.ok) log.actions.push(`upgrade:${id}`);
    }
  }

  private tuneChords(state: GameState, log: ActLog): void {
    if (!hasFeature(state, 'tuning')) return;
    if (this.cfg.exploreChords) {
      for (const c of CHORDS) {
        if (state.chords.includes(c.id)) continue;
        const v = chordVoicing(state, c);
        if (!v) continue;
        applyNoteSet(state, v);
        // re-run the unlock check through a no-op tune
        tune(state, 'fork', state.voices.fork.ratio);
        if (state.chords.includes(c.id)) log.actions.push(`chord:${c.id}`);
      }
    }
    if (!(getMods(state).autos.has('tune') && state.auto.tune)) {
      applyNoteSet(state, bestNoteSet(state.ratios, ownedVoiceCount(state), chordAlpha(state)));
      tune(state, 'fork', state.voices.fork.ratio);
    }
  }

  private manageStations(state: GameState): void {
    if (state.movement !== 2 || state.stations.length === 0) return;
    if (!(getMods(state).autos.has('array') && state.auto.array)) {
      const spots = antinodeSpots(earthFigure(state), state.stations.length);
      state.stations.forEach((s, i) => {
        const p = spots[i % spots.length];
        if (s.quality < 0.97 * (0.15 + 0.85 * p.intensity)) placeStation(state, i, p.x, p.y);
      });
    }
    const avail = availablePhenomena(state);
    const unheard = avail.find((p) => state.captures[p] < 1);
    // boost the Earth voice that sings loudest
    const rates = computeRates(state);
    const map: Record<string, PhenomenonId> = { choir: 'evensong', nave: 'impulse', whale: 'whalesong', storm: 'infrasound', earth: 'hum' };
    let loud: VoiceId | null = null;
    for (const id of ['choir', 'nave', 'whale', 'storm', 'earth'] as VoiceId[]) if (rates.voices[id] > 0 && (!loud || rates.voices[id] > rates.voices[loud])) loud = id;
    let boost: PhenomenonId = loud ? map[loud] : avail[0];
    if (!avail.includes(boost)) boost = avail[0];
    // the best-placed station hunts the next unheard sound; the others record for the boost
    const order = state.stations.map((s, i) => ({ i, q: s.quality })).sort((a, b) => b.q - a.q);
    order.forEach(({ i }, k) => {
      const target = unheard && k === 0 ? unheard : unheard && state.stations.length === 1 ? unheard : boost;
      if (state.stations[i].target !== target) setStationTarget(state, i, target);
    });
  }

  /** Greedy by payback time: (cost / Δrate) + time to afford. */
  private buyThings(state: GameState, log: ActLog): void {
    for (let guard = 0; guard < 400; guard++) {
      const rates = computeRates(state);
      const total = Math.max(rates.total, 1e-9);
      let bestScore = Infinity;
      let best: { kind: 'voice'; id: VoiceId } | { kind: 'mode' } | null = null;
      let bestCost = 0;
      for (const id of VOICE_IDS) {
        const v = state.voices[id];
        if (!v.revealed) continue;
        const cost = voiceCost(state, id, 1);
        const vv = voiceView(state, id, rates);
        let gain = vv.unitRate * (1 + bowShare(state));
        if (v.owned === 0) gain *= 1.5; // a new note for the chord
        if (gain <= 0) continue;
        const score = cost / gain + Math.max(0, cost - state.resonance) / total;
        if (score < bestScore) { bestScore = score; best = { kind: 'voice', id }; bestCost = cost; }
      }
      if (hasFeature(state, 'modes')) {
        const cost = modeCost(state);
        const gain = rates.total * (modeMultiplier(state) - 1);
        const score = cost / Math.max(gain, 1e-12) + Math.max(0, cost - state.resonance) / total;
        if (score < bestScore) { bestScore = score; best = { kind: 'mode' }; bestCost = cost; }
      }
      if (!best) return;
      if (bestCost > state.resonance) {
        // saving up: still buy voices that cost under 2% of the thing being saved for
        let bought = false;
        for (const id of VOICE_IDS) {
          if (!state.voices[id].revealed) continue;
          const c = voiceCost(state, id, 1);
          if (c <= bestCost * 0.02 && c <= state.resonance && buyVoice(state, id, 1).ok) {
            log.manualPurchases++;
            bought = true;
          }
        }
        if (!bought) return;
        continue;
      }
      const r = best.kind === 'mode' ? buyMode(state) : buyVoice(state, best.id, 1);
      if (!r.ok) return;
      log.manualPurchases++;
    }
  }

  private decideBow(state: GameState, interval: number): void {
    const rates = computeRates(state);
    const arm = getMods(state).arm;
    const manualGain = (1 - arm * arm) * rates.bowFull;
    const share = manualGain / Math.max(rates.voiceTotal + arm * arm * rates.bowFull, 1e-9);
    if (this.cfg.bow === 'never') return;
    if (this.cfg.bow === 'casual') {
      if (share > 0.6 && state.time < 900) this.bowUntil = state.time + 5;
      return;
    }
    // attentive: holds the bow most of the time while it dominates (the opening minutes),
    // otherwise bows in short bursts, roughly a third of the time.
    const duty = share > 1 ? 0.8 : 0.35 * Math.min(1, share / 0.4);
    if (duty > 0.02) this.bowUntil = state.time + Math.max(1, duty * interval);
  }
}

function bowShare(state: GameState): number {
  // voices also feed the bow arm's output
  const arm = getMods(state).arm;
  return bowFraction(state) * arm * arm;
}

/** Run a policy headlessly for `seconds` (or until the ending). Returns the player. */
export function autoplay(state: GameState, cfg: PolicyConfig, seconds: number, opts: { step?: number; stopWhen?: (s: GameState) => boolean; player?: Player } = {}): Player {
  const p = opts.player ?? new Player(cfg);
  const stepDt = opts.step ?? 1;
  const end = state.time + seconds;
  while (state.time < end) {
    if (p.due(state)) p.act(state);
    setBow(state, p.bowPressure(state));
    tick(state, stepDt);
    state.events.length = 0;
    if (opts.stopWhen?.(state) || state.ended) break;
  }
  return p;
}

export { depthThreshold };
