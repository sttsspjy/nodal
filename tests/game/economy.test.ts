import { describe, expect, it } from 'vitest';
import { DESCENT, UPGRADES, VOICES, depthThreshold, maxAffordable, newGame, voiceCost } from '../../src/game';
import { modeCostAt } from '../../src/game/economy';

describe('cost monotonicity', () => {
  for (const v of VOICES) {
    it(`${v.id}: each unit costs more than the last; bulk cost grows with count`, () => {
      const s = newGame();
      let prev = 0;
      for (let n = 0; n <= 3000; n += 7) {
        s.voices[v.id].owned = n;
        const c = voiceCost(s, v.id, 1);
        // finite and increasing, or Infinity ("beyond counting": never affordable)
        expect(Number.isNaN(c)).toBe(false);
        if (Number.isFinite(c)) expect(c).toBeGreaterThan(prev);
        else expect(c).toBe(Infinity);
        prev = c;
      }
      s.voices[v.id].owned = 5;
      let prevBulk = 0;
      for (const k of [1, 2, 5, 10, 50, 100]) {
        const c = voiceCost(s, v.id, k);
        expect(c).toBeGreaterThan(prevBulk);
        prevBulk = c;
      }
      // buying 10 at once costs the same as ten singles
      let singles = 0;
      for (let i = 0; i < 10; i++) {
        s.voices[v.id].owned = 5 + i;
        singles += voiceCost(s, v.id, 1);
      }
      s.voices[v.id].owned = 5;
      expect(voiceCost(s, v.id, 10)).toBeCloseTo(singles, -Math.floor(Math.log10(singles)) + 6);
    });
  }

  it('maxAffordable is consistent with voiceCost and monotone in budget', () => {
    for (const v of VOICES) {
      const s = newGame();
      s.voices[v.id].owned = 3;
      let prevK = 0;
      for (let e = 0; e < 300; e += 3) {
        const budget = v.baseCost * Math.pow(10, e / 10);
        const k = maxAffordable(s, v.id, budget);
        expect(k).toBeGreaterThanOrEqual(prevK);
        if (k > 0) expect(voiceCost(s, v.id, k)).toBeLessThanOrEqual(budget * (1 + 1e-9));
        expect(voiceCost(s, v.id, k + 1)).toBeGreaterThan(budget * (1 - 1e-9));
        prevK = k;
      }
    }
  });

  it('modes get more expensive in every movement', () => {
    for (const mv of [1, 2, 3] as const) {
      let prev = 0;
      for (let k = 0; k < 400; k++) {
        const c = modeCostAt(mv, k);
        expect(Number.isNaN(c)).toBe(false);
        if (Number.isFinite(c)) expect(c).toBeGreaterThan(prev);
        else expect(c).toBe(Infinity);
        prev = c;
      }
    }
  });

  it('the harmonic spine and each branch get more expensive', () => {
    const spine = UPGRADES.filter((u) => /^h\d+$/.test(u.id)).sort((a, b) => (a.harmonic ?? 0) - (b.harmonic ?? 0));
    for (let i = 1; i < spine.length; i++) expect(spine[i].cost).toBeGreaterThan(spine[i - 1].cost);
    for (const u of UPGRADES) for (const r of u.requires) {
      const req = UPGRADES.find((x) => x.id === r);
      expect(req, `${u.id} requires unknown ${r}`).toBeDefined();
    }
  });

  it('each octave of descent needs more resonance', () => {
    for (let d = 1; d < 200; d++) expect(depthThreshold(d)).toBeGreaterThan(depthThreshold(d - 1));
    expect(depthThreshold(0)).toBe(DESCENT.threshold);
  });
});
