// Event queue helpers. state.events is transient (never saved) and drained by the UI.

import type { GameEvent, GameState } from './types';

export const MAX_EVENTS = 400;

type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
export type EventInput = DistributiveOmit<GameEvent, 't'>;

function routine(e: GameEvent): boolean {
  return e.type === 'voiceBought' || e.type === 'milestone' || (e.type === 'modeReached' && !e.firstTime);
}

export function pushEvent(state: GameState, ev: EventInput): void {
  state.events.push({ ...ev, t: state.time } as GameEvent);
  if (state.events.length > MAX_EVENTS) {
    // Compact in one pass (so a long offline tick stays cheap): drop the oldest
    // routine notices first until a quarter of the room is free, then the oldest anything.
    const target = Math.floor(MAX_EVENTS * 0.75);
    let drop = state.events.length - target;
    const kept: GameEvent[] = [];
    for (const e of state.events) {
      if (drop > 0 && routine(e)) drop--;
      else kept.push(e);
    }
    state.events = drop > 0 ? kept.slice(drop) : kept;
  }
}

/** Return and clear all pending events (oldest first). */
export function drainEvents(state: GameState): GameEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}
