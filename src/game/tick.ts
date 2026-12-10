// The simulation step. tick(state, dt) is deterministic and stable for any dt:
// bow dynamics are integrated analytically, idle stretches use adaptive substeps.

import { AUTO_INTERVAL, BOW, DESCENT } from './config';
import { advanceStations, checkUnlocks, runAutomation } from './core';
import { computeRates, getMods, safe } from './economy';
import type { GameState } from './types';

/** Longest dt one tick() call will simulate (30 days). */
export const MAX_TICK_SECONDS = 30 * 24 * 3600;
/** Substep while the bow amplitude is moving (amp² is integrated inside it, see SIMPSON_N). */
export const ACTIVE_STEP = 0.25;
/** Minimum idle substep, and the most substeps one tick() takes while idle. */
export const IDLE_STEP = 0.25;
export const MAX_IDLE_SUBSTEPS = 3000;

export function bowTarget(state: GameState): number {
  const p = clamp01(state.bow.pressure);
  return Math.max(p, getMods(state).arm);
}

export function ringDownTau(state: GameState): number {
  let tau = BOW.tauRing * getMods(state).sustain;
  if (state.movement === 3) tau *= 1 + state.depth / DESCENT.sustainDiv;
  return tau;
}

function clamp01(x: number): number {
  return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
}

/** Advance (amp, vel) by h seconds toward `target` (spring in contact, exponential ring-down off it). */
export function advanceBow(amp: number, vel: number, target: number, h: number, tau: number): [number, number] {
  if (target > 0) {
    const w = BOW.omega;
    const z = BOW.zeta;
    const sig = z * w;
    const wd = w * Math.sqrt(1 - z * z);
    const y0 = amp - target;
    const e = Math.exp(-sig * h);
    const c = Math.cos(wd * h);
    const s = Math.sin(wd * h);
    const y = e * (y0 * c + ((vel + sig * y0) / wd) * s);
    const v = e * (vel * c - ((sig * vel + w * w * y0) / wd) * s);
    return [Math.max(0, Math.min(BOW.maxAmp, target + y)), v];
  }
  const a = amp * Math.exp(-h / tau);
  return [a < 1e-6 ? 0 : a, a < 1e-6 ? 0 : -a / tau];
}

function bowMoving(state: GameState, target: number): boolean {
  const { amp, vel } = state.bow;
  if (target > 0) return Math.abs(amp - target) > 2e-3 || Math.abs(vel) > 2e-3;
  return amp > 1e-4;
}

/** Sub-intervals for the composite Simpson integral of amp² within one step (even). */
const SIMPSON_N = 8;

function step(state: GameState, h: number): void {
  const target = bowTarget(state);
  const tau = ringDownTau(state);
  let a = state.bow.amp;
  let v = state.bow.vel;
  let meanSq: number;
  if (bowMoving(state, target)) {
    // amp(t) is analytic; integrate amp² with composite Simpson over SIMPSON_N slices.
    const dh = h / SIMPSON_N;
    let sum = a * a;
    for (let i = 1; i <= SIMPSON_N; i++) {
      [a, v] = advanceBow(a, v, target, dh, tau);
      sum += (i === SIMPSON_N ? 1 : i % 2 === 1 ? 4 : 2) * a * a;
    }
    meanSq = sum / (3 * SIMPSON_N);
  } else {
    [a, v] = advanceBow(a, v, target, h, tau);
    meanSq = a * a;
  }
  const a1 = a;
  const v1 = v;

  const rates = computeRates(state);
  const gain = safe((rates.voiceTotal + meanSq * rates.bowFull) * h);
  state.resonance = safe(state.resonance + gain);
  state.runEarned = safe(state.runEarned + gain);
  state.totalEarned = safe(state.totalEarned + gain);

  state.bow.amp = a1;
  state.bow.vel = v1;
  if (state.bow.pressure > 0) state.stats.bowSeconds += h;

  advanceStations(state, h);

  state.time += h;
  state.runTime += h;

  state.autoClock += h;
  if (state.autoClock >= AUTO_INTERVAL) {
    state.autoClock = state.autoClock % AUTO_INTERVAL;
    runAutomation(state);
  }
  checkUnlocks(state);
}

/**
 * Advance the game by dt seconds. Safe for 1/60 s frames and for hours at once
 * (offline): substeps adapt so a 12-hour jump costs a few thousand steps.
 */
export function tick(state: GameState, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  dt = Math.min(dt, MAX_TICK_SECONDS);
  const idle = Math.max(IDLE_STEP, dt / MAX_IDLE_SUBSTEPS);
  let remaining = dt;
  let guard = 0;
  while (remaining > 1e-9 && guard++ < 2_000_000) {
    const moving = bowMoving(state, bowTarget(state));
    const h = Math.min(remaining, moving ? ACTIVE_STEP : idle);
    step(state, h);
    remaining -= h;
  }
}
