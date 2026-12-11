// Plate bridge: the WebGL plate follows the game state.
//
// - figure: whenever (movement, mode) changes, setFigure(currentFigure, 2400 ms): the sand migrates.
//   A new state (load, erase, debug jump) lays the figure down settled instead.
// - drive: production on a log scale (the idle hum). bow: min(1, bow amplitude) at the contact point.
// - kicks on purchases (DESIGN 5.1) and on a voice heard for the first time.
// - palette per movement, crossfaded with the room's tokens.
// - while game.ui.ceremony is set, drive and figure belong to the ceremony; on its end we resync.

import * as G from '../../game';
import { createPlate, PlateUnavailableError, PLATE_PALETTES, sameFigure, type Plate, type PlatePalette } from '../../plate';
import { game } from '../game.svelte';
import { bow } from './input';
import type { Look } from '../motion/look';

/** Fraction of the canvas the plate fills; the rest is room for its shadow and the bow's halo. */
export const PLATE_FIT = 1 / 1.2;

const PALETTE_BY_LOOK: Record<Look, PlatePalette> = {
  '1': PLATE_PALETTES.workshop,
  '2': PLATE_PALETTES.earth,
  '3': PLATE_PALETTES.sky,
  finale: PLATE_PALETTES.finale,
};

function paletteFor(look: Look): Partial<PlatePalette> {
  // The page draws the room (and its lamp pool); the plate draws only itself and its shadow.
  return { ...PALETTE_BY_LOOK[look], background: 'transparent' };
}

let plate: Plate | null = null;
let figureSig = '';
let stateRef: G.GameState | null = null;
let lastDrive = -1;
let lastBow = -1;
let hadCeremony = false;
let lastReduced: boolean | null = null;
let look: Look = '1';
let unsub: (() => void) | null = null;

function figSig(s: G.GameState): string {
  return `${s.movement}:${s.mode}`;
}

/** The quiet idle hum, from production on a log scale. */
function driveFor(total: number): number {
  if (!(total > 0)) return 0.04;
  const x = Math.min(1, Math.log10(1 + total) / 45);
  return 0.24 + 0.22 * Math.pow(x, 0.6);
}

export function attachPlate(canvas: HTMLCanvasElement, initialLook: Look): Plate | null {
  look = initialLook;
  const s = game.s;
  try {
    plate = createPlate(canvas, {
      figure: G.currentFigure(s),
      palette: paletteFor(look),
      drive: 0,
      fit: PLATE_FIT,
      reducedMotion: game.ui.reducedMotion,
      settled: true,
    });
  } catch (e) {
    if (e instanceof PlateUnavailableError) {
      game.ui.plateError = 'This browser cannot draw the plate. Nodal needs WebGL 2; recent Chrome, Edge, Firefox and Safari have it.';
      return null;
    }
    throw e;
  }
  game.plate = plate;
  figureSig = figSig(s);
  stateRef = s;
  lastReduced = game.ui.reducedMotion;
  unsub = game.on(onEvent);
  return plate;
}

export function detachPlate(): void {
  unsub?.();
  unsub = null;
  plate?.destroy();
  plate = null;
  game.plate = null;
}

function onEvent(e: G.GameEvent): void {
  if (!plate || game.catchingUp) return;
  if (game.ui.ceremony && game.ui.ceremony.kind !== 'finale') return;
  switch (e.type) {
    case 'voiceBought':
      if (!e.auto) plate.kick(0.15 + 0.1 * Math.log10(Math.max(1, e.count)));
      break;
    case 'voiceRevealed':
      plate.kick(0.3);
      break;
    case 'milestone':
      plate.kick(0.25);
      break;
    case 'modeReached':
      game.glow(1);
      break;
  }
}

/** Switch the plate's light with the room's (same moment, same length). */
export function setPlateLook(next: Look, ms: number): void {
  if (next === look) return;
  look = next;
  plate?.setPalette(paletteFor(next), { ms });
}

let lastX = 0.18;
let lastY = -0.14;

/** Stop bowing now (the tab is hidden or lost focus; no frame will run to do it). */
export function releasePlateBow(): void {
  if (!plate) return;
  plate.bow(0);
  lastBow = 0;
}

/** Called by the loop every frame, after the tick. */
export function plateFrame(rates: G.Rates): void {
  if (!plate) return;
  const s = game.s;
  const cer = game.ui.ceremony;

  if (game.ui.reducedMotion !== lastReduced) {
    lastReduced = game.ui.reducedMotion;
    plate.setReducedMotion(lastReduced);
  }

  // A new state object (load, erase, import, debug jump): lay the figure down without migrating.
  if (s !== stateRef) {
    stateRef = s;
    if (!cer) {
      figureSig = figSig(s);
      plate.setFigure(G.currentFigure(s), { ms: 900 });
      lastDrive = -1;
    }
  }

  if (cer && cer.kind !== 'finale') {
    hadCeremony = true;
    if (lastBow !== 0) {
      plate.bow(0);
      lastBow = 0;
    }
    return;
  }
  if (hadCeremony && !cer) {
    // The ceremony ends: take the plate back. The figure migrates to where the game now is.
    hadCeremony = false;
    lastDrive = -1;
    const sig = figSig(s);
    if (sig !== figureSig) {
      figureSig = sig;
      const f = G.currentFigure(s);
      // The ceremony may already have swept the plate there; do not lift the sand twice.
      if (!sameFigure(plate.figure, f)) plate.setFigure(f, { ms: 2400 });
    }
  }

  if (!cer) {
    const sig = figSig(s);
    if (sig !== figureSig) {
      figureSig = sig;
      plate.setFigure(G.currentFigure(s), { ms: 2400 });
    }
    const d = driveFor(rates.total);
    if (Math.abs(d - lastDrive) > 0.004) {
      plate.setDrive(d);
      lastDrive = d;
    }
  }

  const amp = Math.min(1, s.bow.amp);
  if (amp > 0.002 || lastBow !== 0) {
    const level = amp > 0.002 ? amp : 0;
    // The contact: the finger while it is down; Space and auto-play play the middle of the
    // plate; after a release it stays where the finger was while the plate rings down.
    if (bow.pointer) {
      lastX = bow.x;
      lastY = bow.y;
    } else if (bow.held || G.bowTarget(s) > 0) {
      lastX = 0.18;
      lastY = -0.14;
    }
    plate.bow(level, lastX, lastY);
    lastBow = level;
  }
}
