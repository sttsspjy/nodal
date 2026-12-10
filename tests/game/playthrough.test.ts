import { describe, expect, it } from 'vitest';
import {
  chordForAudio, depthView, endingView, goals, modeView, multipliers, newGame, prestigeView, production, serialize,
  setBow, stationsView, tick, upgradesView, visibleVoices,
} from '../../src/game';
import { ATTENTIVE, Player } from '../../src/game/autoplay';
import type { GameState } from '../../src/game';
import { badNumbers } from './helpers';

function checkViews(s: GameState): string[] {
  const views = {
    production: production(s),
    multipliers: multipliers(s),
    voices: visibleVoices(s),
    mode: modeView(s),
    audio: chordForAudio(s),
    prestige: prestigeView(s),
    upgrades: upgradesView(s),
    depth: depthView(s),
    ending: endingView(s),
    stations: stationsView(s),
    goals: goals(s),
  };
  const bad = badNumbers(views);
  for (const v of views.audio) {
    if (!(v.level >= 0 && v.level <= 1)) bad.push(`audio level ${v.id}=${v.level}`);
    if (!(v.ratio >= 1 && v.ratio <= 2)) bad.push(`audio ratio ${v.id}=${v.ratio}`);
  }
  return bad;
}

describe('full playthrough', () => {
  it('reaches the ending with no NaN/Infinity anywhere, then free play stays sane', () => {
    const s = newGame();
    const p = new Player({ ...ATTENTIVE, playEnding: true });
    const kinds = new Set<string>();
    let nextCheck = 0;
    while (s.time < 4 * 3600 && !s.ended) {
      if (p.due(s)) p.act(s);
      setBow(s, p.bowPressure(s));
      tick(s, 0.5);
      for (const e of s.events) {
        kinds.add(e.type);
        expect(Number.isFinite(e.t)).toBe(true);
      }
      s.events = [];
      if (s.time >= nextCheck) {
        nextCheck += 120;
        expect(badNumbers(s)).toEqual([]);
        expect(checkViews(s)).toEqual([]);
      }
    }
    expect(s.ended).toBe(true);
    expect(s.movement).toBe(3);
    for (const k of ['voiceRevealed', 'modeReached', 'chordDiscovered', 'upgradeBought', 'prestige', 'movementChanged',
      'stationCapture', 'descended', 'featureUnlocked', 'ending']) expect(kinds, k).toContain(k);

    // free play: keep going, then a month away
    for (let i = 0; i < 1800; i++) {
      if (p.due(s)) p.act(s);
      setBow(s, p.bowPressure(s));
      tick(s, 1);
    }
    tick(s, 30 * 24 * 3600);
    expect(badNumbers(s)).toEqual([]);
    expect(checkViews(s)).toEqual([]);
    expect(() => serialize(s)).not.toThrow();
    expect(s.resonance).toBeLessThanOrEqual(1e300);
    // A whole simulated playthrough: several seconds of CPU, more when files run in parallel.
  }, 60_000);
});
