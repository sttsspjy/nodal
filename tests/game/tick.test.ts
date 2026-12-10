import { describe, expect, it } from 'vitest';
import {
  OFFLINE, applyOffline, cloneState, debugJumpTo, newGame, offlineSecondsSince, serialize, setBow, tick, buyVoice,
  type GameState,
} from '../../src/game';
import { ATTENTIVE, autoplay } from '../../src/game/autoplay';
import { badNumbers, relDiff } from './helpers';

const HOUR = 3600;

describe('tick: offline equivalence', () => {
  // One big tick (what offline progress does) against many one-second ticks.
  const points = ['tuning', 'firstRingOut', 'movement2', 'movement3'] as const;
  for (const p of points) {
    it(`one 4-hour tick ≈ 14,400 one-second ticks (${p})`, () => {
      const base = debugJumpTo(p);
      setBow(base, 0);
      const big = cloneState(base);
      const small = cloneState(base);
      tick(big, 4 * HOUR);
      for (let i = 0; i < 4 * HOUR; i++) tick(small, 1);
      expect(relDiff(big.totalEarned, small.totalEarned)).toBeLessThan(0.01);
      expect(big.mode).toBe(small.mode);
      expect(Math.abs(big.recordings - small.recordings)).toBeLessThanOrEqual(Math.max(2, small.recordings * 0.01));
      expect(big.time).toBeCloseTo(small.time, 6);
    });
  }

  it('frame size does not matter for active play (1/60 s vs 0.5 s)', () => {
    const base = debugJumpTo('tuning');
    const a = cloneState(base);
    const b = cloneState(base);
    for (const s of [a, b]) setBow(s, 1);
    for (let i = 0; i < 60 * 120; i++) tick(a, 1 / 60);
    for (let i = 0; i < 2 * 120; i++) tick(b, 0.5);
    expect(relDiff(a.totalEarned, b.totalEarned)).toBeLessThan(0.01);
    expect(a.bow.amp).toBeCloseTo(b.bow.amp, 3);
  });

  it('a 12-hour jump is fast', () => {
    const base = debugJumpTo('movement3');
    setBow(base, 0);
    tick(cloneState(base), 12 * HOUR); // warm up caches and the JIT
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const s = cloneState(base);
      const t0 = performance.now();
      tick(s, 12 * HOUR);
      times.push(performance.now() - t0);
      expect(badNumbers(s)).toEqual([]);
    }
    times.sort((x, y) => x - y);
    // Target is < 50 ms (≈25-50 ms measured alone on a desktop); the bound is loose
    // because vitest runs the other test files in parallel on the same cores.
    expect(times[2]).toBeLessThan(400);
  });

  it('survives absurd dt values', () => {
    const s = debugJumpTo('tuning');
    for (const dt of [0, -5, NaN, Infinity, 1e-12, 1e12]) tick(s, dt);
    expect(badNumbers(s)).toEqual([]);
  });
});

describe('bow dynamics', () => {
  function bowed(): GameState {
    const s = newGame();
    buyVoice(s, 'fork');
    return s;
  }

  it('amplitude rises under the bow and rings down after release', () => {
    const s = bowed();
    setBow(s, 1);
    for (let i = 0; i < 60 * 3; i++) tick(s, 1 / 60);
    expect(s.bow.amp).toBeGreaterThan(0.8);
    expect(s.bow.amp).toBeLessThanOrEqual(1.5);
    const peak = s.bow.amp;
    setBow(s, 0);
    tick(s, 1);
    expect(s.bow.amp).toBeLessThan(peak);
    expect(s.bow.amp).toBeGreaterThan(0);
    tick(s, 600);
    expect(s.bow.amp).toBe(0);
  });

  it('bowing produces resonance even before any voice is bought', () => {
    const s = newGame();
    setBow(s, 1);
    for (let i = 0; i < 60 * 5; i++) tick(s, 1 / 60);
    expect(s.totalEarned).toBeGreaterThan(0);
  });

  it('a huge tick while bowing stays finite', () => {
    const s = bowed();
    setBow(s, 1);
    tick(s, 1e7);
    expect(badNumbers(s)).toEqual([]);
  });
});

describe('applyOffline', () => {
  it('caps the time away and applies the efficiency', () => {
    const s = debugJumpTo('tuning');
    s.bow.pressure = 1;
    const before = s.totalEarned;
    const r = applyOffline(s, 48 * HOUR);
    expect(r.capped).toBe(true);
    expect(r.simulatedSeconds).toBeCloseTo(OFFLINE.capSeconds * r.efficiency, 6);
    expect(r.efficiency).toBeGreaterThan(0);
    expect(r.efficiency).toBeLessThanOrEqual(1);
    expect(r.resonanceGained).toBeCloseTo(s.totalEarned - before, 0);
    expect(s.bow.pressure).toBe(0);
    expect(r.events.every((e) => e.type !== 'voiceBought')).toBe(true);
  });

  it('handles nonsense input', () => {
    const s = newGame();
    for (const sec of [-1, NaN, 0, Infinity]) {
      const r = applyOffline(s, sec);
      expect(r.capped).toBe(sec === Infinity);
      expect(badNumbers(r)).toEqual([]);
    }
    expect(offlineSecondsSince(s, Date.now())).toBe(0); // never saved
    s.savedAtMs = 1000;
    expect(offlineSecondsSince(s, 61_000)).toBe(60);
    expect(offlineSecondsSince(s, 0)).toBe(0);
  });
});

describe('determinism', () => {
  it('the same inputs give the same game', () => {
    const run = () => {
      const s = newGame(1234);
      autoplay(s, ATTENTIVE, 40 * 60, { step: 0.5 });
      return serialize(s, 0);
    };
    expect(run()).toBe(run());
  });

  it('different seeds only change flavour, not the economy rules', () => {
    const a = newGame(1);
    const b = newGame(2);
    expect(a.rng).not.toBe(b.rng);
    a.rng = b.rng;
    expect(serialize(a, 0)).toBe(serialize(b, 0));
  });
});
