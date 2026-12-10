// Shared helpers for the engine tests.

import type { GameState } from '../../src/game';

/** Every number reachable inside the state (deep), with its path. */
export function numbersIn(x: unknown, path = 'state', out: [string, number][] = []): [string, number][] {
  if (typeof x === 'number') out.push([path, x]);
  else if (Array.isArray(x)) x.forEach((v, i) => numbersIn(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) numbersIn(v, `${path}.${k}`, out);
  return out;
}

/** Paths of numbers that are NaN, infinite or beyond ±1e300. */
export function badNumbers(state: GameState | unknown): string[] {
  return numbersIn(state)
    .filter(([, v]) => !Number.isFinite(v) || Math.abs(v) > 1e300)
    .map(([p, v]) => `${p}=${v}`);
}

export function relDiff(a: number, b: number): number {
  if (a === b) return 0;
  return Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b));
}
