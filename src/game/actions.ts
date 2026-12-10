// Player actions. Each validates, mutates the given state on success, and
// returns { ok: true } or { ok: false, reason, message }. Never throws.

import { DESCENT, OVERTONE, PHENOMENON_BY_ID, UPGRADE_BY_ID, VOICE_BY_ID } from './config';
import {
  addFeature, autoTune, availablePhenomena, buyModeInternal, buyVoiceInternal, canRest, checkUnlocks,
  endingReady, hasFeature, refreshStations, resetRun, stationQuality, earthFigure, unlockRatio, voiceIdValid,
} from './core';
import {
  getMods, maxAffordable, modeCost, reachableDepth, ringOutGain, safe, voiceCost, depthThreshold,
} from './economy';
import { pushEvent } from './events';
import { format } from './format';
import type { ActionResult, AutoKey, FailReason, GameState, Movement, PhenomenonId, VoiceId } from './types';
import { AUTO_KEYS } from './types';

function fail(reason: FailReason, message: string): ActionResult {
  return { ok: false, reason, message };
}

function need(cost: number, what = 'Resonance'): string {
  return Number.isFinite(cost) ? `Need ${format(cost)} ${what}.` : 'That costs more than can be counted.';
}
const OK: ActionResult = { ok: true };

export type BuyAmount = 1 | 10 | 'max';

/** Buy 1, 10 (all-or-nothing) or as many as affordable of a voice. */
export function buyVoice(state: GameState, id: VoiceId, amount: BuyAmount = 1): ActionResult {
  if (!voiceIdValid(id)) return fail('unknown-id', `No voice called "${String(id)}".`);
  const v = state.voices[id];
  if (!v.revealed) return fail('locked', `${VOICE_BY_ID[id].name} has not been heard yet.`);
  let count: number;
  if (amount === 'max') {
    count = maxAffordable(state, id);
    if (count < 1) return fail('cannot-afford', need(voiceCost(state, id)));
  } else if (amount === 1 || amount === 10) {
    count = amount;
    const cost = voiceCost(state, id, count);
    if (!(cost <= state.resonance)) return fail('cannot-afford', need(cost));
  } else {
    return fail('invalid-argument', 'Amount must be 1, 10 or "max".');
  }
  const got = buyVoiceInternal(state, id, count, false);
  if (got < 1) return fail('cannot-afford', need(voiceCost(state, id, count)));
  checkUnlocks(state);
  return { ok: true, detail: `${got}` };
}

/** Buy the next mode of vibration (a new figure, ×production). */
export function buyMode(state: GameState): ActionResult {
  if (!hasFeature(state, 'modes')) return fail('locked', 'The plate has not found its first mode yet.');
  const cost = modeCost(state);
  if (!(cost <= state.resonance)) return fail('cannot-afford', need(cost));
  if (!buyModeInternal(state, false)) return fail('cannot-afford', need(cost));
  checkUnlocks(state);
  return OK;
}

/**
 * Tune a voice to an unlocked just-intonation ratio. A manual change switches the
 * Tuning hand (auto-tune) off, so it does not undo the player's choice a second later;
 * setAuto(state, 'tune', true) turns it back on.
 */
export function tune(state: GameState, id: VoiceId, ratio: string): ActionResult {
  if (!voiceIdValid(id)) return fail('unknown-id', `No voice called "${String(id)}".`);
  if (!hasFeature(state, 'tuning')) return fail('locked', 'Tuning is not available yet.');
  if (!state.voices[id].revealed) return fail('locked', `${VOICE_BY_ID[id].name} has not been heard yet.`);
  if (!state.ratios.includes(ratio)) return fail('locked', `The ratio ${String(ratio)} is not unlocked.`);
  if (state.voices[id].ratio !== ratio && state.auto.tune && getMods(state).autos.has('tune')) state.auto.tune = false;
  state.voices[id].ratio = ratio;
  checkUnlocks(state);
  return OK;
}

/** One-shot: retune every owned voice to the best chord found by the tuner (needs the Tuning hand upgrade). */
export function applyAutoTune(state: GameState): ActionResult {
  if (!getMods(state).autos.has('tune')) return fail('locked', 'Requires the Tuning hand.');
  autoTune(state);
  checkUnlocks(state);
  return OK;
}

/** Can this overtone upgrade be seen / bought right now? */
export function upgradeStatus(state: GameState, id: string): 'owned' | 'available' | 'locked' | 'hidden' | 'unknown' {
  const u = UPGRADE_BY_ID[id];
  if (!u) return 'unknown';
  if (state.upgrades.includes(id)) return 'owned';
  if (state.movement < u.movement && !(state.ended)) return 'hidden';
  if (!u.requires.every((r) => state.upgrades.includes(r))) return 'locked';
  return 'available';
}

export function buyUpgrade(state: GameState, id: string): ActionResult {
  const u = UPGRADE_BY_ID[id];
  if (!u) return fail('unknown-id', `No upgrade called "${String(id)}".`);
  const st = upgradeStatus(state, id);
  if (st === 'owned') return fail('already-owned', `${u.name} is already yours.`);
  if (st === 'hidden') return fail('locked', `${u.name} belongs to a later movement.`);
  if (st === 'locked') return fail('requirements', `Requires ${u.requires.map((r) => UPGRADE_BY_ID[r]?.name ?? r).join(', ')}.`);
  if (state.overtones < u.cost) return fail('cannot-afford', `Need ${format(u.cost)} Overtones.`);
  state.overtones -= u.cost;
  state.upgrades = [...state.upgrades, id];
  for (const e of u.effects) {
    if (e.kind === 'ratios') for (const r of e.ratios) unlockRatio(state, r);
    if (e.kind === 'auto') state.auto[e.key] = true;
  }
  pushEvent(state, { type: 'upgradeBought', id, name: u.name });
  refreshStations(state);
  checkUnlocks(state);
  return OK;
}

function grantOvertones(state: GameState, n: number): void {
  state.overtones = safe(state.overtones + n);
  state.overtonesEarned = safe(state.overtonesEarned + n);
  if (n > 0) addFeature(state, 'overtones');
}

/** Prestige 1: reset the run for Overtones. */
export function ringOut(state: GameState): ActionResult {
  const gain = ringOutGain(state);
  if (gain < 1) return fail('not-available', `Earn ${format(OVERTONE.threshold)} Resonance in one run to let it ring out.`);
  const runTime = state.runTime;
  grantOvertones(state, gain);
  state.stats.ringOuts++;
  if (state.stats.firstRingOutAt < 0) state.stats.firstRingOutAt = state.time;
  resetRun(state);
  pushEvent(state, { type: 'prestige', kind: 'ringOut', overtones: gain, runTime });
  checkUnlocks(state);
  return { ok: true, detail: `${gain}` };
}

/** Movement transition: the rest between movements. Grants the ring-out Overtones too. */
export function rest(state: GameState): ActionResult {
  if (state.movement === 3) return fail('not-available', 'There is no movement after the sky.');
  if (!canRest(state)) return fail('requirements', 'The movement is not finished yet.');
  const gain = ringOutGain(state);
  const runTime = state.runTime;
  grantOvertones(state, gain);
  state.stats.rests++;
  state.movement = (state.movement + 1) as Movement;
  state.stats.movementAt[state.movement - 1] = state.time;
  state.bestMode[state.movement - 1] = Math.max(0, state.bestMode[state.movement - 1]);
  if (state.movement === 2) addFeature(state, 'stations');
  if (state.movement === 3) {
    addFeature(state, 'descent');
    for (const s of state.stations) s.quality = 1;
  }
  resetRun(state);
  pushEvent(state, { type: 'prestige', kind: 'rest', overtones: gain, runTime });
  pushEvent(state, { type: 'movementChanged', movement: state.movement });
  checkUnlocks(state);
  return { ok: true, detail: `${gain}` };
}

/** Movement III: descend as many octaves as this run's resonance sustains. Grants ring-out Overtones. */
export function descend(state: GameState): ActionResult {
  if (state.movement !== 3) return fail('locked', 'Descent belongs to the third movement.');
  const to = reachableDepth(state);
  if (to <= state.depth) return fail('not-available', `Earn ${format(depthThreshold(state.depth + 1))} Resonance in one run to descend an octave.`);
  const from = state.depth;
  const gain = ringOutGain(state);
  const runTime = state.runTime;
  grantOvertones(state, gain);
  state.depth = to;
  state.maxDepth = Math.max(state.maxDepth, to);
  state.stats.descents++;
  resetRun(state);
  pushEvent(state, { type: 'descended', from, to });
  pushEvent(state, { type: 'prestige', kind: 'descend', overtones: gain, runTime });
  checkUnlocks(state);
  return { ok: true, detail: `${to - from}` };
}

/** The finale: sound the first note once the harmonic series is tuned on the first sound. */
export function playFirstSound(state: GameState): ActionResult {
  if (state.ended) return fail('ended', 'The first sound already rang.');
  if (!endingReady(state)) {
    if (state.depth < DESCENT.perseus) return fail('requirements', `Descend to ${DESCENT.perseus} octaves below middle C first.`);
    if (state.voices.first.owned < 1) return fail('requirements', 'You need the first sound itself.');
    if (state.voices.first.ratio !== '1/1') return fail('requirements', 'The first sound must be the fundamental (1/1).');
    return fail('requirements', 'Tune the whole harmonic series, 8:9:10:11:12:13:14:15:16, above the first sound.');
  }
  state.ended = true;
  state.endedAt = state.time;
  addFeature(state, 'freePlay');
  pushEvent(state, { type: 'ending' });
  checkUnlocks(state);
  return OK;
}

/** Move a listening station to a point on the Earth plate (x, y in -1..1, inside the circle). */
export function placeStation(state: GameState, index: number, x: number, y: number): ActionResult {
  if (state.movement < 2) return fail('locked', 'Listening stations belong to the Earth.');
  if (state.movement > 2) return fail('locked', 'The stations are listening on their own now.');
  if (!Number.isInteger(index) || index < 0 || index >= state.stations.length) return fail('invalid-argument', 'No such station.');
  if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('invalid-argument', 'Bad position.');
  const r = Math.hypot(x, y);
  if (r > 1.0001) return fail('invalid-argument', 'Stations must sit on the plate.');
  if (r > 0.98) {
    x *= 0.98 / r;
    y *= 0.98 / r;
  }
  const s = state.stations[index];
  s.x = x;
  s.y = y;
  s.placed = true;
  s.quality = stationQuality(earthFigure(state), x, y);
  return OK;
}

/** Choose which phenomenon a station listens for. */
export function setStationTarget(state: GameState, index: number, phenomenon: PhenomenonId): ActionResult {
  if (state.movement < 2) return fail('locked', 'Listening stations belong to the Earth.');
  if (!Number.isInteger(index) || index < 0 || index >= state.stations.length) return fail('invalid-argument', 'No such station.');
  if (!PHENOMENON_BY_ID[phenomenon]) return fail('unknown-id', `No phenomenon called "${String(phenomenon)}".`);
  if (!availablePhenomena(state).includes(phenomenon)) return fail('locked', 'Record the previous sound first.');
  const s = state.stations[index];
  if (s.target !== phenomenon) {
    s.target = phenomenon;
    s.progress = 0;
  }
  return OK;
}

/** Manual bow pressure, 0..1 (0 = released). Amplitude follows in tick(). */
export function setBow(state: GameState, pressure: number): void {
  state.bow.pressure = Number.isFinite(pressure) ? Math.max(0, Math.min(1, pressure)) : 0;
}

/** Turn an owned automation on or off. */
export function setAuto(state: GameState, key: AutoKey, on: boolean): ActionResult {
  if (!(AUTO_KEYS as readonly string[]).includes(key)) return fail('unknown-id', `No automation "${String(key)}".`);
  if (!getMods(state).autos.has(key)) return fail('locked', 'Not unlocked yet.');
  state.auto[key] = !!on;
  if (key === 'array' && on) refreshStations(state);
  return OK;
}

/** Acknowledge a "new" badge (keys come from state.unseen, e.g. 'voice:glass'). Pass '*' to clear all. */
export function markSeen(state: GameState, key: string): void {
  if (key === '*') state.unseen = [];
  else state.unseen = state.unseen.filter((k) => k !== key);
}

export { voiceCost, maxAffordable };
