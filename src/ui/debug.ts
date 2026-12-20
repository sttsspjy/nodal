// Debug hooks for screenshots and testing. Single-player game: they are always present.
//
// URL params
//   ?jump=<point>   start from G.debugJumpTo(point) instead of the save (never autosaves).
//   ?min=<n>        start from the attentive player's state after n minutes (never autosaves).
//                   points: start, tuning, firstRingOut, movement2, movement3, perseus, ending, freePlay
//   ?nosave         load the save but never write it.
//   ?fresh          a new game; the save is neither read nor written (shows the intro).
//   ?speed=N        game time runs N times faster.
//   ?tab=<tab>      open a tab (voices, tuning, overtones, figures, stations, depth) or settings.
//   ?sheet=<kind>   open a sheet: offline (with a fake report), ringOut, erase, rest, descend, ending.
//   ?grant=<n>      add n resonance after loading (e.g. ?grant=1e9).
//   ?nointro        skip the intro on a fresh game.
//
// window.__nodal = { game, G, jump(point), grant(obj | number), speed(n), bow(on), fps(ms) }
//
// Any of these that changes the game (jump, fresh, grant, speed, sheet, and the jump/grant/speed
// hooks) turns saving off for the visit, so a debug link can never write into a real save.
// ?tab and ?nointro only change what is shown.

import * as G from '../game';
import type { Tab, SheetKind } from './game.svelte';

export interface DebugParams {
  jump: G.JumpPoint | null;
  min: number | null;
  nosave: boolean;
  fresh: boolean;
  speed: number;
  tab: Tab | 'settings' | null;
  sheet: SheetKind | null;
  grant: number;
  nointro: boolean;
}

const TABS = ['voices', 'tuning', 'overtones', 'figures', 'stations', 'depth', 'settings'];
const SHEETS = ['offline', 'ringOut', 'rest', 'descend', 'erase', 'ending'];

function parse(): DebugParams {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const jump = q.get('jump');
  const speed = Number(q.get('speed') ?? 1);
  const tab = q.get('tab');
  const sheet = q.get('sheet');
  const sheetNorm = sheet === 'ringout' ? 'ringOut' : sheet;
  return {
    jump: jump && (G.JUMP_POINTS as readonly string[]).includes(jump) ? (jump as G.JumpPoint) : null,
    min: q.has('min') && Number.isFinite(Number(q.get('min'))) ? Math.max(0, Number(q.get('min'))) : null,
    nosave: q.has('nosave'),
    fresh: q.has('fresh'),
    speed: Number.isFinite(speed) && speed > 0 ? Math.min(10000, speed) : 1,
    tab: tab && TABS.includes(tab) ? (tab as Tab | 'settings') : null,
    sheet: sheetNorm && SHEETS.includes(sheetNorm) ? (sheetNorm as SheetKind) : null,
    grant: Math.max(0, Number(q.get('grant') ?? 0) || 0),
    nointro: q.has('nointro'),
  };
}

export const params: DebugParams = parse();

/** Writes are disabled for every parameter that changes the game (see the header). */
export const savingDisabled =
  params.nosave || params.fresh || params.jump !== null || params.min !== null || params.grant > 0 || params.speed !== 1 || params.sheet !== null;

/** Mutable time multiplier (window.__nodal.speed(n) changes it). */
export const clock = { speed: params.speed };

export interface DebugApi {
  jump(point: G.JumpPoint): void;
  grant(g: G.Grant | number): void;
  speed(n: number): number;
  bow(on: boolean): void;
  fps(ms?: number): Promise<{ fps: number; worstMs: number; frames: number }>;
}

/** Measure the real frame rate (requestAnimationFrame callbacks) over `ms`. */
export function measureFps(ms = 2000): Promise<{ fps: number; worstMs: number; frames: number }> {
  return new Promise((resolve) => {
    let frames = 0;
    let worst = 0;
    const t0 = performance.now();
    let last = t0;
    const f = (now: number) => {
      frames++;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - t0 < ms) requestAnimationFrame(f);
      else resolve({ fps: Math.round((frames / (now - t0)) * 10000) / 10, worstMs: Math.round(worst * 10) / 10, frames });
    };
    requestAnimationFrame(f);
  });
}

export function installDebug(api: DebugApi, extra: Record<string, unknown>): void {
  (window as unknown as { __nodal: unknown }).__nodal = { ...extra, ...api, params };
}
