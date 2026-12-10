// Offline progress: simulate the time away (capped, at the offline efficiency) with the real tick().

import { OFFLINE } from './config';
import { offlineEfficiency } from './economy';
import { tick } from './tick';
import type { GameEvent, GameState, PhenomenonId } from './types';
import { PHENOMENON_IDS } from './types';

export interface OfflineReport {
  /** Real seconds away (as passed in). */
  awaySeconds: number;
  /** Game seconds actually simulated (after cap and efficiency). */
  simulatedSeconds: number;
  capped: boolean;
  capSeconds: number;
  efficiency: number;
  resonanceGained: number;
  recordingsGained: number;
  captures: Partial<Record<PhenomenonId, number>>;
  modesGained: number;
  voicesBought: number;
  /** Notable events that happened while away (reveals, chords, first captures...). */
  events: GameEvent[];
}

const ROUTINE = new Set<GameEvent['type']>(['voiceBought', 'milestone', 'modeReached', 'stationCapture']);

/** Seconds since the save's savedAtMs, given the wall clock now. */
export function offlineSecondsSince(state: GameState, nowMs: number): number {
  if (!(state.savedAtMs > 0) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, (nowMs - state.savedAtMs) / 1000);
}

/** Apply `seconds` of time away. Bowing is released first (nobody holds a bow while away). */
export function applyOffline(state: GameState, seconds: number): OfflineReport {
  const eff = offlineEfficiency(state);
  // Infinity (e.g. a clock jump) counts as "away for longer than the cap".
  const away = seconds === Infinity ? OFFLINE.capSeconds * 2 : Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const capped = away > OFFLINE.capSeconds;
  const sim = Math.min(away, OFFLINE.capSeconds) * eff;
  const before = {
    earned: state.totalEarned,
    rec: state.recordings,
    caps: { ...state.captures },
    mode: state.mode,
    purchases: state.stats.purchases,
    events: state.events.length,
  };
  state.bow.pressure = 0;
  if (sim > 0) tick(state, sim);
  const fresh = state.events.slice(before.events);
  // Keep the queue short: drop routine notices raised while away.
  state.events = state.events.slice(0, before.events).concat(fresh.filter((e) => !ROUTINE.has(e.type) || (e.type === 'stationCapture' && e.firstTime)));
  const captures: Partial<Record<PhenomenonId, number>> = {};
  for (const p of PHENOMENON_IDS) {
    const d = state.captures[p] - before.caps[p];
    if (d > 0) captures[p] = d;
  }
  return {
    awaySeconds: away,
    simulatedSeconds: sim,
    capped,
    capSeconds: OFFLINE.capSeconds,
    efficiency: eff,
    resonanceGained: Math.max(0, state.totalEarned - before.earned),
    recordingsGained: Math.max(0, state.recordings - before.rec),
    captures,
    modesGained: Math.max(0, state.mode - before.mode),
    voicesBought: Math.max(0, state.stats.purchases - before.purchases),
    events: fresh.filter((e) => !ROUTINE.has(e.type) || (e.type === 'stationCapture' && e.firstTime)),
  };
}
