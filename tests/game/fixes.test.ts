import { describe, expect, it } from 'vitest';
import {
  MAX_NUMBER, MOVEMENT_MULT, buyMode, buyVoice, debugJumpTo, isNew, maxAffordable, milestoneMultiplier, modeCost,
  modeView, movementMultiplier, newGame, prestigeView, tick, visibleVoices, voiceCost, voiceView, debugGrant,
} from '../../src/game';
import { badNumbers } from './helpers';

describe('prices beyond the number ceiling (review m10)', () => {
  it('are Infinity, never affordable, even with a clamped balance', () => {
    const s = newGame();
    s.resonance = MAX_NUMBER;
    s.voices.fork.owned = 1e7;
    expect(voiceCost(s, 'fork')).toBe(Infinity);
    expect(maxAffordable(s, 'fork')).toBe(0);
    const r = buyVoice(s, 'fork', 'max');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('cannot-afford');
    expect(buyVoice(s, 'fork', 1).ok).toBe(false);
    s.features.push('modes');
    s.mode = 3000;
    expect(modeCost(s)).toBe(Infinity);
    expect(buyMode(s).ok).toBe(false);
    expect(modeView(s).canBuy).toBe(false);
    expect(voiceView(s, 'fork').canBuy1).toBe(false);
  });

  it('the autobuyers cannot run away at the clamp', () => {
    const s = newGame();
    s.upgrades = ['h2', 'h3', 'autoWorkshop', 'h4', 'autoModes'];
    s.features.push('modes');
    s.voices.fork.owned = 1e7;
    s.mode = 3000;
    s.resonance = MAX_NUMBER;
    const owned = s.voices.fork.owned;
    for (let i = 0; i < 20; i++) tick(s, 1);
    tick(s, 30 * 24 * 3600);
    expect(s.mode).toBe(3000);
    expect(s.voices.fork.owned).toBe(owned);
    expect(badNumbers(s)).toEqual([]);
  });

  it('bulk purchases stop below the ceiling', () => {
    const s = newGame();
    s.voices.bell.revealed = true;
    s.voices.bell.owned = 3000; // unit cost ~1e267
    s.resonance = MAX_NUMBER;
    const k = maxAffordable(s, 'bell');
    expect(Number.isFinite(voiceCost(s, 'bell', k))).toBe(true);
    expect(voiceCost(s, 'bell', k + 1)).toBeGreaterThan(s.resonance);
    expect(buyVoice(s, 'bell', 'max').ok).toBe(k > 0);
    expect(badNumbers(s)).toEqual([]);
  });
});

describe('"new" badges', () => {
  it('a voice stops being new once owned, even when an autobuyer bought it', () => {
    const s = newGame();
    s.upgrades = ['h2', 'h3', 'autoWorkshop'];
    debugGrant(s, { resonance: 1000 });
    expect(isNew(s, 'voice:glass')).toBe(true);
    tick(s, 2);
    expect(s.voices.glass.owned).toBeGreaterThan(0);
    expect(isNew(s, 'voice:glass')).toBe(false);
    expect(visibleVoices(s).find((v) => v.id === 'glass')!.isNew).toBe(false);
  });

  it('a manual purchase clears it too', () => {
    const s = newGame();
    debugGrant(s, { resonance: 1000 });
    expect(buyVoice(s, 'glass').ok).toBe(true);
    expect(isNew(s, 'voice:glass')).toBe(false);
  });

  it('debug jumps keep only a few recent badges', () => {
    for (const p of ['tuning', 'movement2'] as const) {
      const s = debugJumpTo(p);
      expect(s.unseen.length).toBeLessThanOrEqual(3);
    }
  });
});

describe('multipliers exposed for the UI', () => {
  it('milestone and movement multipliers come from the source', () => {
    const s = newGame();
    expect(milestoneMultiplier(s)).toBe(2);
    expect(voiceView(s, 'fork').milestoneStep).toBe(2);
    s.upgrades = ['h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10'];
    expect(milestoneMultiplier(s)).toBe(2.5);
    expect(movementMultiplier(2)).toBe(MOVEMENT_MULT[2]);
    const p = prestigeView(newGame());
    expect(p.movementMult).toBe(1);
    expect(p.rest?.nextMovement).toBe(2);
    expect(p.rest?.nextMovementMult).toBe(3);
    const m2 = debugJumpTo('movement2');
    expect(prestigeView(m2).rest?.nextMovementMult).toBe(10);
    expect(prestigeView(m2).movementMult).toBe(3);
  });
});
