// State shared by the movement components (stations layer and panel, depth panel, ceremonies).
// Plain module-level runes: mutate the fields, never reassign the objects.

import * as G from '../../game';
import { game } from '../game.svelte';

/** The station the eye is on: hovered in the Stations panel or on the plate (DESIGN 13.3). */
export const link = $state({ hot: -1 });

/**
 * "The array stopped so your placement stays." Set when a hand placement switched the Seismic
 * array off; the Stations panel clears it when it unmounts (leaving the tab).
 */
export const arrayNote = $state({ stopped: false });

/**
 * The descent ceremony drives the Depth tab while it plays (DESIGN 13.4): the lamp dot slides
 * down the sounding line, the depth number counts one octave per step.
 */
export const descentShow = $state({
  active: false,
  /** Displayed depth in octaves (fractional while gliding). */
  depth: 0,
  from: 0,
  to: 0,
});

/**
 * The last thing each phenomenon was heard as ("a blue whale, 17 Hz"). The engine does not keep
 * it, so it is remembered here from the capture events (a fresh page falls back to a detail
 * picked from the phenomenon's own list).
 */
const lastDetail: Partial<Record<G.PhenomenonId, string>> = $state({});

let listening = false;

/** Start remembering capture details (idempotent; lives as long as the page). */
export function rememberCaptures(): void {
  if (listening) return;
  listening = true;
  game.on((e) => {
    if (e.type === 'stationCapture') lastDetail[e.phenomenon] = e.detail;
  });
}

export function lastCaptureDetail(id: G.PhenomenonId, captures: number): string | null {
  const d = lastDetail[id];
  if (d) return d;
  if (captures < 1) return null;
  const def = G.PHENOMENA.find((p) => p.id === id);
  if (!def || def.details.length === 0) return null;
  return def.details[(captures - 1) % def.details.length];
}
