// Headless pacing variants (engine only): how sensitive is the pacing to a less-than-perfect player?
import { ATTENTIVE, CASUAL, Player, type PolicyConfig } from '../../src/game/autoplay';
import { newGame } from '../../src/game/state';
import { setBow } from '../../src/game/actions';
import { tick } from '../../src/game/tick';
import { drainEvents } from '../../src/game/events';
import { formatClock } from '../../src/game/format';

function run(cfg: PolicyConfig, limit = 6 * 3600) {
  const s = newGame(0x5eed1);
  const p = new Player(cfg, 7);
  const marks: string[] = [];
  let ro = 0;
  const ringTimes: number[] = [];
  let next = 0;
  for (let t = 0; t < limit && !s.ended; t += 1) {
    if (s.time >= next) { p.act(s); next = (p as any).nextActAt ?? s.time + 5; }
    setBow(s, p.bowPressure(s));
    tick(s, 1);
    for (const e of drainEvents(s)) {
      if (e.type === 'prestige') { if (e.kind === 'ringOut') { ro++; ringTimes.push(s.time); if (ro <= 4) marks.push(`ringOut#${ro} ${formatClock(s.time)} +${e.overtones}`); } else marks.push(`${e.kind} ${formatClock(s.time)} +${e.overtones}`); }
      if (e.type === 'featureUnlocked' && e.feature === 'tuning') marks.push(`tuning ${formatClock(s.time)}`);
      if (e.type === 'ending') marks.push(`ENDING ${formatClock(s.time)}`);
    }
  }
  return `${cfg.name}: ${marks.filter(m => !m.startsWith('descend')).join(' | ')} | ringOuts ${ro} | end ${s.ended ? formatClock(s.time) : 'not by ' + formatClock(limit)}`;
}
const variants: PolicyConfig[] = [
  ATTENTIVE,
  { ...ATTENTIVE, name: 'attentive-noChordHunt', exploreChords: false },
  { ...ATTENTIVE, name: 'human-ish (acts 8-15s, no chord hunt)', actEvery: [8, 15], exploreChords: false },
  { ...ATTENTIVE, name: 'human-ish casual bow (acts 8-15s, casual bow, no hunt)', actEvery: [8, 15], bow: 'casual', exploreChords: false },
  CASUAL,
];
for (const v of variants) console.log(run(v));
