// GameState construction.

import { SAVE_VERSION } from './config';
import { figureFor, figureKey } from './figures';
import type { GameState, PhenomenonId, VoiceId, VoiceState } from './types';
import { AUTO_KEYS, PHENOMENON_IDS, VOICE_IDS } from './types';

export function newGame(seed = 0x5eed1): GameState {
  const voices = {} as Record<VoiceId, VoiceState>;
  for (const id of VOICE_IDS) voices[id] = { owned: 0, revealed: id === 'fork', ratio: '1/1' };
  const captures = {} as Record<PhenomenonId, number>;
  for (const p of PHENOMENON_IDS) captures[p] = 0;
  const auto = {} as GameState['auto'];
  for (const k of AUTO_KEYS) auto[k] = true;
  return {
    version: SAVE_VERSION,
    rng: seed >>> 0,
    time: 0,
    runTime: 0,
    movement: 1,
    resonance: 10,
    runEarned: 0,
    totalEarned: 0,
    voices,
    mode: 0,
    bestMode: [0, -1, -1],
    figures: [figureKey(figureFor(1, 0))],
    features: ['bow'],
    ratios: ['1/1'],
    chords: [],
    overtones: 0,
    overtonesEarned: 0,
    upgrades: [],
    bow: { pressure: 0, amp: 0, vel: 0 },
    auto,
    autoClock: 0,
    stations: [],
    recordings: 0,
    captures,
    depth: 0,
    maxDepth: 0,
    ended: false,
    endedAt: -1,
    flags: {},
    unseen: [],
    stats: {
      ringOuts: 0,
      rests: 0,
      descents: 0,
      purchases: 0,
      manualPurchases: 0,
      bowSeconds: 0,
      movementAt: [0, -1, -1],
      firstRingOutAt: -1,
      bestRunEarned: 0,
      longestRun: 0,
    },
    events: [],
    savedAtMs: 0,
  };
}

/** Deep copy (events included). */
export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}
