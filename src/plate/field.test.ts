import { describe, expect, it } from 'vitest';
import {
  besselJ,
  besselZero,
  DEFAULT_SPHERE_VIEW,
  FigureField,
  figureKey,
  legendreBar,
  nodalSegments,
  normalizeFigure,
  sameFigure,
  sphereRotation,
} from './field';
import { parseColor, resolvePalette, srgbToLinear, DEFAULT_PALETTE } from './palette';

describe('Bessel functions', () => {
  it('matches tabulated values of J_n', () => {
    expect(besselJ(0, 1)).toBeCloseTo(0.7651976866, 9);
    expect(besselJ(1, 1)).toBeCloseTo(0.4400505857, 9);
    expect(besselJ(2, 5)).toBeCloseTo(0.04656511628, 9);
    expect(besselJ(0, 0)).toBe(1);
    expect(besselJ(3, 0)).toBe(0);
  });

  it('finds the zeros j_{n,m}', () => {
    expect(besselZero(0, 1)).toBeCloseTo(2.404825558, 7);
    expect(besselZero(0, 2)).toBeCloseTo(5.520078110, 7);
    expect(besselZero(1, 1)).toBeCloseTo(3.831705970, 7);
    expect(besselZero(1, 2)).toBeCloseTo(7.015586670, 7);
    expect(besselZero(2, 1)).toBeCloseTo(5.135622302, 7);
    expect(besselZero(3, 1)).toBeCloseTo(6.380161896, 7);
  });

  it('zeros are increasing and are roots', () => {
    for (const n of [0, 4, 11, 20]) {
      let prev = 0;
      for (let m = 1; m <= 10; m++) {
        const z = besselZero(n, m);
        expect(z).toBeGreaterThan(prev);
        expect(Math.abs(besselJ(n, z))).toBeLessThan(1e-9);
        prev = z;
      }
    }
  });
});

describe('Legendre functions', () => {
  it('are orthonormal over the sphere (∫ P̄² dΩ = 1)', () => {
    for (const [l, m] of [[1, 0], [4, 2], [12, 7], [30, 30]] as const) {
      const N = 4000;
      let s = 0;
      for (let i = 0; i < N; i++) {
        const th = ((i + 0.5) / N) * Math.PI;
        const p = legendreBar(l, m, Math.cos(th));
        s += p * p * Math.sin(th) * (Math.PI / N);
      }
      // P̄ is normalised for the complex harmonic: ∫|e^{imφ}|² dφ = 2π
      expect(s * 2 * Math.PI).toBeCloseTo(1, 3);
    }
  });
});

describe('figures', () => {
  it('normalises degenerate and out-of-range figures', () => {
    expect(normalizeFigure({ shape: 'square', m: 3, n: 3, variant: 0 })).toEqual({ shape: 'square', m: 3, n: 3, variant: 1 });
    expect(normalizeFigure({ shape: 'square', m: 0, n: 0 })).toEqual({ shape: 'square', m: 0, n: 1, variant: 0 });
    expect(normalizeFigure({ shape: 'square', m: 99, n: -2.4 })).toEqual({ shape: 'square', m: 16, n: 2, variant: 0 });
    expect(normalizeFigure({ shape: 'circle', m: 0, n: 0, variant: 1 })).toEqual({ shape: 'circle', m: 1, n: 0, variant: 0 });
    expect(normalizeFigure({ shape: 'sphere', m: 9, n: 4 })).toEqual({ shape: 'sphere', m: 4, n: 4, variant: 0 });
    expect(normalizeFigure({ shape: 'sphere', m: 0, n: 0, variant: 1 })).toEqual({ shape: 'sphere', m: 0, n: 1, variant: 0 });
    expect(figureKey({ shape: 'square', m: 2, n: 5 })).toBe('square:2:5:0');
    expect(sameFigure({ shape: 'square', m: 4, n: 4 }, { shape: 'square', m: 4, n: 4, variant: 1 })).toBe(true);
  });

  it('square fields are normalised to max |f| = 1', () => {
    const F = new FigureField({ shape: 'square', m: 2, n: 5 });
    let mx = 0;
    for (let j = 0; j <= 200; j++) for (let i = 0; i <= 200; i++) mx = Math.max(mx, Math.abs(F.flat(-1 + i / 100, -1 + j / 100)));
    expect(mx).toBeGreaterThan(0.98);
    expect(mx).toBeLessThan(1.02);
  });

  it('square variant 0 is antisymmetric across the diagonal, variant 1 symmetric', () => {
    const a = new FigureField({ shape: 'square', m: 2, n: 5, variant: 0 });
    const b = new FigureField({ shape: 'square', m: 2, n: 5, variant: 1 });
    for (const [x, y] of [[0.3, -0.7], [0.91, 0.12], [-0.4, 0.55]]) {
      expect(a.flat(x, y)).toBeCloseTo(-a.flat(y, x), 9);
      expect(b.flat(x, y)).toBeCloseTo(b.flat(y, x), 9);
      expect(a.flat(x, x)).toBeCloseTo(0, 9); // the diagonal is a nodal line
    }
  });

  it('circle fields vanish on the rim and peak at 1 inside', () => {
    for (const fig of [{ m: 1, n: 0 }, { m: 3, n: 2 }, { m: 5, n: 7 }]) {
      const F = new FigureField({ shape: 'circle', ...fig });
      for (let k = 0; k < 16; k++) {
        const t = (k / 16) * 2 * Math.PI + 0.1;
        expect(Math.abs(F.flat(Math.cos(t), Math.sin(t)))).toBeLessThan(2e-3);
      }
      let mx = 0;
      for (let i = 0; i <= 400; i++) for (let k = 0; k < 8; k++) {
        const r = i / 400, t = (k / 8) * Math.PI / Math.max(1, fig.n);
        mx = Math.max(mx, Math.abs(F.flat(r * Math.cos(t), r * Math.sin(t))));
      }
      expect(mx).toBeGreaterThan(0.97);
      expect(mx).toBeLessThan(1.001);
    }
  });

  it('circle m counts nodal circles including the rim', () => {
    const F = new FigureField({ shape: 'circle', m: 3, n: 0 });
    let changes = 0;
    let prev = F.flat(0, 0);
    for (let i = 1; i <= 2000; i++) {
      const v = F.flat(i / 2000 * 0.999, 0);
      if (v * prev < 0) changes++;
      prev = v;
    }
    expect(changes).toBe(2); // two inside, the third is the rim itself
  });

  it('a zonal sphere harmonic (m = 0) changes sign l times along a meridian', () => {
    for (const l of [1, 4, 9]) {
      const F = new FigureField({ shape: 'sphere', m: 0, n: l });
      let changes = 0;
      let prev = F.sphere(0, 1, 0);
      for (let i = 1; i <= 3000; i++) {
        const th = (i / 3000) * Math.PI;
        const v = F.sphere(Math.sin(th), Math.cos(th), 0);
        if (v * prev < 0) changes++;
        if (v !== 0) prev = v; // a sample landing exactly on a node must not hide the sign change
      }
      expect(changes).toBe(l);
    }
  });

  it('sphere rotation is orthonormal', () => {
    const R = sphereRotation(DEFAULT_SPHERE_VIEW);
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) {
        let d = 0;
        for (let k = 0; k < 3; k++) d += R[a * 3 + k] * R[b * 3 + k];
        expect(d).toBeCloseTo(a === b ? 1 : 0, 6);
      }
    }
  });

  it('nodal segments exist for every shape and lie on the zero set', () => {
    for (const f of [
      { shape: 'square', m: 2, n: 5 },
      { shape: 'circle', m: 2, n: 3 },
      { shape: 'sphere', m: 3, n: 6 },
    ] as const) {
      const segs = nodalSegments(f, 96);
      expect(segs.length).toBeGreaterThan(40);
      expect(segs.length % 4).toBe(0);
      const F = new FigureField(f);
      const rot = sphereRotation(DEFAULT_SPHERE_VIEW);
      for (let i = 0; i < segs.length; i += 4 * 7) {
        const v = F.plateValue(segs[i], segs[i + 1], rot);
        if (Number.isFinite(v)) expect(Math.abs(v)).toBeLessThan(0.08);
      }
    }
  });

  it('measures a positive line gradient', () => {
    expect(new FigureField({ shape: 'square', m: 2, n: 5 }).lineGrad).toBeGreaterThan(1);
    expect(new FigureField({ shape: 'circle', m: 3, n: 2 }).lineGrad).toBeGreaterThan(1);
    expect(new FigureField({ shape: 'sphere', m: 3, n: 6 }).lineGrad).toBeGreaterThan(1);
  });
});

describe('palette', () => {
  it('parses colours and converts to linear', () => {
    expect(parseColor('#ff0000')).toEqual([1, 0, 0, 1]);
    expect(parseColor('#fff')).toEqual([1, 1, 1, 1]);
    expect(parseColor('transparent')?.[3]).toBe(0);
    expect(parseColor('not a colour')).toBeNull();
    expect(srgbToLinear(0.5)).toBeCloseTo(0.2140, 3);
    const out = resolvePalette(DEFAULT_PALETTE);
    expect(out.length).toBe(32);
    for (const v of out) expect(Number.isFinite(v)).toBe(true);
  });
});
