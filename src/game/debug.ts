// Debug helpers for UI screenshots and testing. Never used by normal play.

import { ATTENTIVE, autoplay } from './autoplay';
import { checkUnlocks, endingReady } from './core';
import { safe } from './economy';
import { newGame } from './state';
import type { GameState } from './types';

export interface Grant {
  resonance?: number;
  overtones?: number;
  recordings?: number;
  depth?: number;
}

/** Add resources (mutates). Depth only applies in Movement III. */
export function debugGrant(state: GameState, g: Grant): void {
  if (g.resonance) {
    state.resonance = safe(state.resonance + g.resonance);
    state.runEarned = safe(state.runEarned + g.resonance);
    state.totalEarned = safe(state.totalEarned + g.resonance);
  }
  if (g.overtones) {
    state.overtones = safe(state.overtones + g.overtones);
    state.overtonesEarned = safe(state.overtonesEarned + g.overtones);
  }
  if (g.recordings) state.recordings = safe(state.recordings + g.recordings);
  if (g.depth && state.movement === 3) {
    state.depth = Math.max(0, Math.floor(state.depth + g.depth));
    state.maxDepth = Math.max(state.maxDepth, state.depth);
  }
  checkUnlocks(state);
}

/** "New" badges kept by debugJumpTo (the most recent unlocks). */
export const UNSEEN_KEPT_AFTER_JUMP = 3;

export const JUMP_POINTS = ['start', 'tuning', 'firstRingOut', 'movement2', 'movement3', 'perseus', 'ending', 'freePlay'] as const;
export type JumpPoint = (typeof JUMP_POINTS)[number];

/**
 * A plausible state at a point in the game, produced by fast-simulating the
 * attentive player from a new game (deterministic). Returns a new state; events are cleared.
 * Cost: up to ~1-2 s of CPU for the late points.
 */
export function debugJumpTo(point: JumpPoint, seed = 0x5eed1): GameState {
  const s = newGame(seed);
  const limit = 5 * 3600;
  const stop: Record<JumpPoint, (g: GameState) => boolean> = {
    start: () => true,
    tuning: (g) => g.features.includes('tuning'),
    firstRingOut: (g) => g.stats.ringOuts >= 1,
    movement2: (g) => g.movement >= 2,
    movement3: (g) => g.movement >= 3,
    perseus: (g) => g.depth >= 57,
    ending: (g) => endingReady(g),
    freePlay: (g) => g.ended,
  };
  if (point !== 'start') {
    autoplay(s, { ...ATTENTIVE, playEnding: point === 'freePlay' }, limit, { step: 1, stopWhen: stop[point] });
  }
  s.bow.pressure = 0;
  s.events = [];
  // The bot never looks at badges; keep only its three most recent unlocks as "new".
  s.unseen = s.unseen.slice(-UNSEEN_KEPT_AFTER_JUMP);
  return s;
}

/**
 * The attentive player's state after `minutes` of play from a new game (deterministic).
 * For screenshots of the progression at 5 min, 45 min, 2 h. Cost: ~1-2 s for 2 h.
 */
export function debugJumpMinutes(minutes: number, seed = 0x5eed1): GameState {
  const s = newGame(seed);
  const secs = Math.max(0, Math.min(6 * 3600, minutes * 60));
  if (secs > 0) autoplay(s, { ...ATTENTIVE }, secs, { step: 1 });
  s.bow.pressure = 0;
  s.events = [];
  s.unseen = s.unseen.slice(-UNSEEN_KEPT_AFTER_JUMP);
  return s;
}
