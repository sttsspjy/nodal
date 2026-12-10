// One source of truth for "the chord that is sounding", shared by the plate caption and the
// Tuning panel, so the same chord never gets two names or two multipliers on one screen.
// Multipliers are written with `mult` / `multText` from ./format (DESIGN 7.1) everywhere.

import type { ChordListEntry, ChordView } from '../game';

/**
 * The named chord to show for what is sounding now: of the held chords, the one with the most
 * notes; ties go to the larger held bonus, then the larger found bonus, then the engine's list
 * order (CHORDS order, which runs simple to rich). Null when no named chord is held.
 */
export function headlineChord(c: ChordView): ChordListEntry | null {
  let best: ChordListEntry | null = null;
  for (const e of c.chords) {
    if (!e.held) continue;
    if (
      !best ||
      e.ints.length > best.ints.length ||
      (e.ints.length === best.ints.length &&
        (e.heldBonus > best.heldBonus || (e.heldBonus === best.heldBonus && e.foundBonus > best.foundBonus)))
    ) {
      best = e;
    }
  }
  return best;
}

/** The chord's whole effect on production right now (consonance × held bonuses). */
export function chordMultiplier(c: ChordView): number {
  return c.consonanceMult * c.heldMult;
}
