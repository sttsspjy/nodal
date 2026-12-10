// Which tabs exist right now, their labels, and their "new" dots (from the engine's unseen keys).
// DESIGN 13.7: I = Voices, Tuning, Overtones, Figures; II = Voices, Stations, Tuning, Overtones,
// Figures; III and free play = Voices, Depth, Tuning, Overtones, Figures.

import type { GameState } from '../../game';
import type { Tab } from '../game.svelte';

export interface TabDef {
  id: Tab;
  label: string;
}

const T: Record<Tab, TabDef> = {
  voices: { id: 'voices', label: 'Voices' },
  tuning: { id: 'tuning', label: 'Tuning' },
  overtones: { id: 'overtones', label: 'Overtones' },
  figures: { id: 'figures', label: 'Figures' },
  stations: { id: 'stations', label: 'Stations' },
  depth: { id: 'depth', label: 'Depth' },
};

/**
 * The score tabs appear together once the plate has found its first mode (about half a minute
 * in): before that there is one voice and nothing to switch to.
 */
export function visibleTabs(s: GameState): TabDef[] {
  const has = (f: string) => s.features.includes(f as never);
  if (!has('modes') && s.movement === 1 && s.overtonesEarned === 0) return [];
  const out: TabDef[] = [T.voices];
  if (s.movement === 2 && has('stations')) out.push(T.stations);
  if (s.movement === 3 && has('descent')) out.push(T.depth);
  out.push(T.tuning, T.overtones, T.figures);
  return out;
}

/** Unseen keys that light a tab's dot. Feature keys are cleared when the tab is opened. */
export function tabHasNew(s: GameState, tab: Tab): boolean {
  const u = s.unseen;
  if (!u.length) return false;
  for (const k of u) {
    switch (tab) {
      case 'voices':
        if (k.startsWith('voice:')) return true;
        break;
      case 'tuning':
        if (k.startsWith('ratio:') || k.startsWith('chord:') || k === 'feature:tuning') return true;
        break;
      case 'overtones':
        if (k === 'feature:overtones') return true;
        break;
      case 'figures':
        if (k.startsWith('figure:')) return true;
        break;
      case 'stations':
        if (k === 'stations' || k.startsWith('phenomenon:') || k === 'feature:stations') return true;
        break;
      case 'depth':
        if (k === 'feature:descent') return true;
        break;
    }
  }
  return false;
}

/** The feature keys a tab acknowledges when opened. */
export const TAB_FEATURE_KEYS: Partial<Record<Tab, string[]>> = {
  tuning: ['feature:tuning'],
  overtones: ['feature:overtones'],
  stations: ['feature:stations', 'stations'],
  depth: ['feature:descent'],
};
