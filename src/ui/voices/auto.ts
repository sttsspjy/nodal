// Automation as the UI sees it (DESIGN 13.1): a switch appears only once its harmonic is owned.

import * as G from '../../game';

const OWNER = new Map<G.AutoKey, string[]>();
for (const u of G.UPGRADES) {
  for (const e of u.effects as { kind: string; key?: G.AutoKey }[]) {
    if (e.kind === 'auto' && e.key) OWNER.set(e.key, [...(OWNER.get(e.key) ?? []), u.id]);
  }
}

export function ownsAuto(s: G.GameState, key: G.AutoKey): boolean {
  const ids = OWNER.get(key);
  return !!ids && ids.some((id) => s.upgrades.includes(id));
}

export function autoOn(s: G.GameState, key: G.AutoKey): boolean {
  return ownsAuto(s, key) && s.auto[key] !== false;
}

/** The voice-buying hands for each movement, with their names. */
export const HANDS: Record<1 | 2 | 3, { key: G.AutoKey; name: string }> = {
  1: { key: 'workshop', name: 'Workshop hands' },
  2: { key: 'earth', name: 'Field crew' },
  3: { key: 'sky', name: 'Observatory' },
};
