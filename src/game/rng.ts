// Seeded RNG (mulberry32). The state lives in GameState.rng so the engine stays deterministic.

import type { GameState } from './types';

export function nextRandom(state: GameState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pick<T>(state: GameState, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(nextRandom(state) * list.length))];
}
