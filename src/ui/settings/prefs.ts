// Player preferences (sound, volume, reduce motion). Stored apart from the save, so erasing
// a save or pasting a save code never changes how the game sounds or moves.

import { game } from '../game.svelte';
import { setReduced } from '../motion/reduced';

export const PREFS_KEY = 'nodal.prefs';

interface Prefs {
  soundOn: boolean;
  volume: number;
  reducedMotion: 'system' | 'on' | 'off';
}

function read(): Partial<Prefs> {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Prefs> = {};
    if (typeof p.soundOn === 'boolean') out.soundOn = p.soundOn;
    if (typeof p.volume === 'number' && Number.isFinite(p.volume)) out.volume = Math.max(0, Math.min(1, p.volume));
    if (p.reducedMotion === 'system' || p.reducedMotion === 'on' || p.reducedMotion === 'off') out.reducedMotion = p.reducedMotion;
    return out;
  } catch {
    return {};
  }
}

function writePrefs(): void {
  clearTimeout(prefsTimer);
  prefsTimer = 0;
  try {
    const p: Prefs = { soundOn: game.ui.soundOn, volume: game.ui.volume, reducedMotion: game.ui.reducedMotionSetting };
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* preferences are a nicety; the save path reports storage trouble */
  }
}

let prefsTimer = 0;
let flushOnHide = false;

/** Store the preferences. Debounced (a volume drag calls this per pointermove); flushed on pagehide. */
export function savePrefs(): void {
  if (typeof window === 'undefined') return writePrefs();
  if (!flushOnHide) {
    flushOnHide = true;
    window.addEventListener('pagehide', () => {
      if (prefsTimer) writePrefs();
    });
  }
  clearTimeout(prefsTimer);
  prefsTimer = window.setTimeout(writePrefs, 250);
}

const media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Recompute the effective reduced-motion flag from the setting and the system preference. */
export function applyReducedMotion(): void {
  const s = game.ui.reducedMotionSetting;
  const on = s === 'on' || (s === 'system' && !!media?.matches);
  game.ui.reducedMotion = on;
  setReduced(on);
  const root = document.documentElement;
  if (s === 'system') delete root.dataset.reduceMotion;
  else root.dataset.reduceMotion = s;
}

export function loadPrefs(): void {
  const p = read();
  if (p.soundOn !== undefined) game.ui.soundOn = p.soundOn;
  if (p.volume !== undefined) game.ui.volume = p.volume;
  if (p.reducedMotion !== undefined) game.ui.reducedMotionSetting = p.reducedMotion;
  applyReducedMotion();
  media?.addEventListener('change', applyReducedMotion);
}

export function setReducedMotionSetting(v: 'system' | 'on' | 'off'): void {
  game.ui.reducedMotionSetting = v;
  applyReducedMotion();
  savePrefs();
}
