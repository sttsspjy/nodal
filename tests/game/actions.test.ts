import { describe, expect, it } from 'vitest';
import {
  buyMode, buyUpgrade, buyVoice, debugGrant, debugJumpTo, descend, newGame, placeStation, playFirstSound, rest,
  ringOut, setAuto, setStationTarget, tune, applyAutoTune, drainEvents, type ActionResult, type VoiceId,
} from '../../src/game';

function failed(r: ActionResult, reason: string) {
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.reason).toBe(reason);
    expect(typeof r.message).toBe('string');
    expect(r.message.length).toBeGreaterThan(0);
  }
}

describe('action failure reasons', () => {
  it('buyVoice', () => {
    const s = newGame();
    failed(buyVoice(s, 'nonsense' as VoiceId), 'unknown-id');
    failed(buyVoice(s, 'glass'), 'locked');
    s.resonance = 0;
    failed(buyVoice(s, 'fork'), 'cannot-afford');
    failed(buyVoice(s, 'fork', 'max'), 'cannot-afford');
    failed(buyVoice(s, 'fork', 3 as never), 'invalid-argument');
    s.resonance = 10;
    expect(buyVoice(s, 'fork').ok).toBe(true);
    expect(s.voices.fork.owned).toBe(1);
    failed(buyVoice(s, 'fork', 10), 'cannot-afford'); // all-or-nothing
    s.resonance = 1e6;
    const r = buyVoice(s, 'fork', 'max');
    expect(r.ok).toBe(true);
    expect(s.voices.fork.owned).toBeGreaterThan(10);
  });

  it('buyMode', () => {
    const s = newGame();
    failed(buyMode(s), 'locked');
    debugGrant(s, { resonance: 30 });
    expect(s.features).toContain('modes');
    s.resonance = 0;
    failed(buyMode(s), 'cannot-afford');
    s.resonance = 1e9;
    expect(buyMode(s).ok).toBe(true);
    expect(s.mode).toBe(1);
    expect(drainEvents(s).some((e) => e.type === 'modeReached' && e.firstTime && !e.auto)).toBe(true);
  });

  it('tune / applyAutoTune', () => {
    const s = newGame();
    failed(tune(s, 'fork', '1/1'), 'locked'); // tuning not unlocked yet
    const t = debugJumpTo('tuning');
    failed(tune(t, 'nope' as VoiceId, '1/1'), 'unknown-id');
    failed(tune(t, 'fork', '7/4'), 'locked'); // ratio not unlocked
    failed(tune(t, 'perseus', '1/1'), 'locked'); // voice not revealed
    expect(tune(t, 'fork', '2/1').ok).toBe(true);
    expect(t.voices.fork.ratio).toBe('2/1');
    failed(applyAutoTune(s), 'locked');
  });

  it('buyUpgrade', () => {
    const s = newGame();
    failed(buyUpgrade(s, 'nope'), 'unknown-id');
    failed(buyUpgrade(s, 'h2'), 'cannot-afford');
    failed(buyUpgrade(s, 'h3'), 'requirements');
    failed(buyUpgrade(s, 'array'), 'locked'); // a Movement II upgrade
    s.overtones = 1e6;
    expect(buyUpgrade(s, 'h2').ok).toBe(true);
    failed(buyUpgrade(s, 'h2'), 'already-owned');
    expect(drainEvents(s).some((e) => e.type === 'upgradeBought' && e.id === 'h2')).toBe(true);
  });

  it('ringOut / rest / descend', () => {
    const s = newGame();
    failed(ringOut(s), 'not-available');
    failed(rest(s), 'requirements');
    failed(descend(s), 'locked');
    debugGrant(s, { resonance: 1e12 });
    const r = ringOut(s);
    expect(r.ok).toBe(true);
    expect(s.overtones).toBeGreaterThan(0);
    expect(s.runEarned).toBe(0);
    const m3 = debugJumpTo('movement3');
    failed(rest(m3), 'not-available');
    m3.runEarned = 0;
    failed(descend(m3), 'not-available');
    debugGrant(m3, { resonance: 1e30 });
    const d = descend(m3);
    expect(d.ok).toBe(true);
    expect(m3.depth).toBeGreaterThan(0);
  });

  it('playFirstSound', () => {
    const s = debugJumpTo('movement3');
    failed(playFirstSound(s), 'requirements');
    const e = debugJumpTo('ending');
    expect(playFirstSound(e).ok).toBe(true);
    expect(e.ended).toBe(true);
    expect(drainEvents(e).some((x) => x.type === 'ending')).toBe(true);
    failed(playFirstSound(e), 'ended');
  });

  it('stations', () => {
    const s = newGame();
    failed(placeStation(s, 0, 0, 0), 'locked');
    failed(setStationTarget(s, 0, 'evensong'), 'locked');
    const m2 = debugJumpTo('movement2');
    failed(placeStation(m2, 99, 0, 0), 'invalid-argument');
    failed(placeStation(m2, 0, 2, 2), 'invalid-argument');
    failed(placeStation(m2, 0, NaN, 0), 'invalid-argument');
    expect(placeStation(m2, 0, 0.3, 0.2).ok).toBe(true);
    failed(setStationTarget(m2, 0, 'nothing' as never), 'unknown-id');
    failed(setStationTarget(m2, 0, 'hum'), 'locked');
    expect(setStationTarget(m2, 0, 'evensong').ok).toBe(true);
    const m3 = debugJumpTo('movement3');
    failed(placeStation(m3, 0, 0, 0), 'locked');
  });

  it('setAuto', () => {
    const s = newGame();
    failed(setAuto(s, 'nope' as never, true), 'unknown-id');
    failed(setAuto(s, 'modes', false), 'locked');
    const t = debugJumpTo('movement2');
    expect(setAuto(t, 'modes', false).ok).toBe(true);
    expect(t.auto.modes).toBe(false);
  });

  it('a failed action never changes the state', () => {
    const s = debugJumpTo('tuning');
    const before = JSON.stringify(s);
    s.resonance = 0;
    const snapshot = JSON.stringify(s);
    buyVoice(s, 'bell');
    buyMode(s);
    buyUpgrade(s, 'h16');
    ringOut(s);
    descend(s);
    playFirstSound(s);
    expect(JSON.stringify(s)).toBe(snapshot);
    expect(before).not.toBe(snapshot);
  });
});
