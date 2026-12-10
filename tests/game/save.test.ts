import { describe, expect, it } from 'vitest';
import {
  SAVE_VERSION, debugJumpTo, deserialize, exportSave, importSave, migrate, newGame, serialize, tick, type GameState,
} from '../../src/game';
import { badNumbers } from './helpers';

function roundTrip(s: GameState): GameState {
  const r = deserialize(serialize(s));
  expect(r.error).toBeNull();
  return r.state;
}

describe('save round-trip', () => {
  const points = ['start', 'tuning', 'firstRingOut', 'movement2', 'movement3'] as const;
  for (const p of points) {
    it(`restores an identical state (${p})`, () => {
      const s = debugJumpTo(p);
      const text = serialize(s, 1_700_000_000_000);
      const back = deserialize(text);
      expect(back.error).toBeNull();
      expect(back.migratedFrom).toBeNull();
      expect(serialize(back.state, 1_700_000_000_000)).toBe(text);
      expect(back.state.savedAtMs).toBe(1_700_000_000_000);
    });
  }

  it('a loaded game continues exactly like the original', () => {
    const a = debugJumpTo('tuning');
    const b = roundTrip(a);
    for (let i = 0; i < 600; i++) {
      tick(a, 0.5);
      tick(b, 0.5);
    }
    a.events = [];
    b.events = [];
    expect(serialize(b, 0)).toBe(serialize(a, 0));
  });

  it('export/import (base64) round-trips', () => {
    const s = debugJumpTo('tuning');
    const code = exportSave(s, 123);
    expect(code.startsWith('NODAL1:')).toBe(true);
    const back = importSave(code);
    expect(back.error).toBeNull();
    expect(serialize(back.state, 123)).toBe(serialize(s, 123));
    // whitespace from copy-paste is tolerated
    const spaced = code.slice(0, 20) + '\n  ' + code.slice(20);
    expect(importSave(spaced).error).toBeNull();
  });

  it('does not save the event queue', () => {
    const s = newGame();
    s.events.push({ type: 'ending', t: 0 });
    expect(JSON.parse(serialize(s)).state.events).toBeUndefined();
  });

  it('migrates unversioned (v0) saves', () => {
    const s = debugJumpTo('tuning');
    const env = JSON.parse(serialize(s));
    env.version = 0;
    const back = deserialize(JSON.stringify(env));
    expect(back.error).toBeNull();
    expect(back.migratedFrom).toBe(0);
    expect(back.state.mode).toBe(s.mode);
    expect(migrate({ a: 1 }, 0)).toEqual({ a: 1 });
  });
});

describe('garbage saves', () => {
  const good = serialize(debugJumpTo('tuning'));
  const garbage: unknown[] = [
    '', '   ', 'null', '42', '"text"', '[]', '{}', '{"format":"nodal"}', '{"format":"other","state":{}}',
    'NODAL1:', 'NODAL1:!!!!', 'NODAL1:' + btoa('not json'), 'not a save at all', '{"format":"nodal",',
    good.slice(0, Math.floor(good.length / 2)), good.replace(/[0-9]/g, 'x'),
    `{"format":"nodal","version":${SAVE_VERSION + 1},"state":{}}`,
    undefined, null, 17, {},
  ];
  for (const [i, g] of garbage.entries()) {
    it(`never throws and returns a fresh game (#${i})`, () => {
      const r = deserialize(g as string);
      expect(r.error).not.toBeNull();
      expect(r.state.movement).toBe(1);
      expect(r.state.mode).toBe(0);
      expect(badNumbers(r.state)).toEqual([]);
    });
  }

  it('sanitises wrong field types inside a valid envelope', () => {
    const env = {
      format: 'nodal',
      version: SAVE_VERSION,
      savedAtMs: 'yesterday',
      state: {
        resonance: 'lots', runEarned: -5, totalEarned: 1e400, time: null, movement: 9, mode: -3,
        voices: { fork: { owned: 1e99, ratio: '99/1' }, glass: 'x', nope: { owned: 3 } },
        ratios: ['3/2', 'banana', '0/0', '5/1', 7, '3/2'],
        stations: [{ x: 1e9, y: -1e9, target: 'nothing', progress: 5, quality: 'q' }, 'junk'],
        upgrades: ['h2', 'h2', 'fake'], chords: ['major', 'fake'], features: ['bow', 'cheat'],
        bow: { amp: 99, pressure: 1 }, stats: 'no', flags: { ok: true, bad: 3 }, depth: 1e9, rng: 'x',
      },
    };
    const r = deserialize(JSON.stringify(env));
    expect(r.error).toBeNull();
    const s = r.state;
    expect(badNumbers(s)).toEqual([]);
    expect(s.movement).toBe(3);
    expect(s.resonance).toBe(0);
    expect(s.runEarned).toBe(0);
    expect(s.voices.fork.owned).toBeLessThanOrEqual(1e7);
    expect(s.voices.fork.ratio).toBe('1/1');
    expect(s.ratios).toEqual(['1/1', '3/2']);
    expect(s.upgrades).toEqual(['h2']);
    expect(s.chords).toEqual(['major']);
    expect(s.features).not.toContain('cheat');
    expect(s.bow.amp).toBeLessThanOrEqual(1.5);
    expect(s.bow.pressure).toBe(0);
    expect(s.stations).toHaveLength(1);
    expect(Math.hypot(s.stations[0].x, s.stations[0].y)).toBeLessThanOrEqual(0.98 + 1e-9);
    expect(s.stations[0].target).toBe('evensong');
    expect(s.flags).toEqual({ ok: true });
    // and it plays on without producing NaN
    tick(s, 3600);
    expect(badNumbers(s)).toEqual([]);
  });
});
