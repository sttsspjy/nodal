import { describe, expect, it } from 'vitest';
import {
  antinodeSpots, circleRadial, figureFor, figureIntensity, figureKey, figureList, parseFigureKey,
} from '../../src/game';

describe('figures', () => {
  it('each movement starts on its own shape, in PLATE_API conventions', () => {
    expect(figureFor(1, 0)).toEqual({ shape: 'square', m: 1, n: 2, variant: 0 });
    const c = figureFor(2, 0);
    expect(c.shape).toBe('circle');
    expect(c.m).toBeGreaterThanOrEqual(1); // nodal circles counting the rim
    const s = figureFor(3, 0);
    expect(s.shape).toBe('sphere');
    expect(s.n).toBe(s.l);
  });

  it('lists are long enough and never repeat', () => {
    for (const shape of ['square', 'circle', 'sphere'] as const) {
      const keys = figureList(shape).map(figureKey);
      expect(keys.length).toBeGreaterThan(60);
      expect(new Set(keys).size).toBe(keys.length);
      for (const k of keys) expect(figureKey(parseFigureKey(k)!)).toBe(k);
    }
    for (const f of figureList('square')) expect(f.m).toBeLessThan(f.n);
    for (const f of figureList('circle')) expect(f.m).toBeGreaterThanOrEqual(1);
  });

  it('circle radial profile is clamped at the rim and has m nodal circles', () => {
    for (const f of figureList('circle').slice(0, 30)) {
      expect(Math.abs(circleRadial(f.n, f.m, 1))).toBeLessThan(1e-3);
      let crossings = 0;
      let prev = circleRadial(f.n, f.m, 0.001);
      for (let i = 2; i <= 1000; i++) {
        const v = circleRadial(f.n, f.m, i / 1000 - 1e-6);
        if (Math.sign(v) !== Math.sign(prev) && Math.abs(v) > 1e-9) crossings++;
        prev = v;
      }
      expect(crossings + 1).toBe(f.m); // interior circles + the rim
    }
  });

  it('antinode spots are strong and sorted', () => {
    const f = figureFor(2, 5);
    const spots = antinodeSpots(f, 6);
    expect(spots.length).toBe(6);
    for (let i = 1; i < spots.length; i++) expect(spots[i].intensity).toBeLessThanOrEqual(spots[i - 1].intensity);
    expect(spots[0].intensity).toBeGreaterThan(0.9);
    for (const p of spots) expect(figureIntensity(f, p.x, p.y)).toBeCloseTo(p.intensity, 9);
  });

  it('garbage figure keys are rejected', () => {
    for (const k of ['', 'circle', 'circle:a:b', 'hexagon:1:2', 'square:1:2']) expect(parseFigureKey(k)).toBeNull();
  });
});
