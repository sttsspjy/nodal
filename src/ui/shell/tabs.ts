// Which tabs exist right now, their labels and icons, and their "new" dots (from the engine's
// unseen keys). Tab ids keep the engine's names; the labels are what the player reads.

import * as G from '../../game';
import type { GameState } from '../../game';
import type { Tab } from '../game.svelte';
import type { Icon } from '../icons';

export interface TabDef {
  id: Tab;
  label: string;
  icon: Icon;
}

const T: Record<Tab, TabDef> = {
  voices: { id: 'voices', label: 'Shop', icon: 'bag' },
  overtones: { id: 'overtones', label: 'Upgrades', icon: 'upgrades' },
  tuning: { id: 'tuning', label: 'Chords', icon: 'note' },
  figures: { id: 'figures', label: 'Patterns', icon: 'pattern' },
  stations: { id: 'stations', label: 'Mics', icon: 'mic' },
  depth: { id: 'depth', label: 'Depth', icon: 'down' },
};

export const TAB_LABEL = (t: Tab) => T[t].label;

/** Tabs appear as their features unlock; before the first pattern there is only the shop. */
export function visibleTabs(s: GameState): TabDef[] {
  const has = (f: string) => s.features.includes(f as never);
  const out: TabDef[] = [T.voices];
  if (s.movement === 2 && has('stations')) out.push(T.stations);
  if (s.movement === 3 && has('descent')) out.push(T.depth);
  if (s.overtonesEarned > 0 || has('overtones') || G.ringOutGain(s) >= 1) out.push(T.overtones);
  if (has('tuning')) out.push(T.tuning);
  if (has('modes')) out.push(T.figures);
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
