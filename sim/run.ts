// Nodal pacing simulator. Plays the real engine headlessly with scripted players.
//   npx tsx sim/run.ts              (attentive, casual, idle)
//   npx tsx sim/run.ts attentive    (one policy, full timeline)
// Writes the output to sim/last-run.txt.

import { writeFileSync } from 'node:fs';
import { ATTENTIVE, CASUAL, IDLE, Player, type PolicyConfig } from '../src/game/autoplay';
import { CHORD_BY_ID, PHENOMENON_BY_ID, UPGRADE_BY_ID, VOICE_BY_ID } from '../src/game/config';
import { computeRates } from '../src/game/economy';
import { drainEvents } from '../src/game/events';
import { figureKey } from '../src/game/figures';
import { formatClock, format } from '../src/game/format';
import { newGame } from '../src/game/state';
import { setBow } from '../src/game/actions';
import { tick } from '../src/game/tick';
import type { GameEvent, GameState } from '../src/game/types';

interface Mark {
  t: number;
  text: string;
}

interface RunResult {
  name: string;
  state: GameState;
  timeline: Mark[];
  ended: boolean;
  endAt: number;
  movementAt: [number, number, number];
  firstRingOutAt: number;
  ringOuts: number;
  rests: number;
  descents: number;
  gapAnyPurchase: [number, number];
  gapManualPurchase: [number, number];
  gapNewThing: [number, number];
  gapFirstTime: [number, number];
  bowShare: number;
  cpuMs: number;
  checkpoints: string[];
}

function longestGap(times: number[], end: number): [number, number] {
  const ts = [0, ...times.filter((t) => t <= end).sort((a, b) => a - b), end];
  let best = 0;
  let at = 0;
  for (let i = 1; i < ts.length; i++) {
    const g = ts[i] - ts[i - 1];
    if (g > best) {
      best = g;
      at = ts[i - 1];
    }
  }
  return [best, at];
}

function simulate(cfg: PolicyConfig, limit = 6 * 3600, seed = 0x5eed1): RunResult {
  const t0 = performance.now();
  const s = newGame(seed);
  const p = new Player(cfg, 7);
  const timeline: Mark[] = [];
  const anyPurchase: number[] = [];
  const manualPurchase: number[] = [];
  const newThing: number[] = [];
  const firstTime: number[] = [];
  const checkpoints: string[] = [];
  let figuresFirst = 0;
  let maxDepthSeen = 0;
  let nextCheckpoint = 600;
  const add = (t: number, text: string) => timeline.push({ t, text });

  while (s.time < limit && !s.ended) {
    if (p.due(s)) {
      const log = p.act(s);
      if (log.manualPurchases > 0) manualPurchase.push(s.time);
      handle(drainEvents(s));
      if (s.ended) break;
    }
    setBow(s, p.bowPressure(s));
    tick(s, 0.5);
    handle(drainEvents(s));
    if (s.time >= nextCheckpoint) {
      const r = computeRates(s);
      checkpoints.push(
        `${formatClock(s.time)}  mv${s.movement} mode ${s.mode}  R ${format(s.resonance)}  run ${format(s.runEarned)}  ${format(r.total)}/s  ` +
          `OT ${format(s.overtones)}/${format(s.overtonesEarned)}  upg ${s.upgrades.length}  chords ${s.chords.length}  rec ${format(s.recordings)}  depth ${s.depth}`,
      );
      nextCheckpoint += 600;
    }
  }

  function handle(evs: GameEvent[]): void {
    for (const e of evs) {
      const t = e.t;
      switch (e.type) {
        case 'voiceBought':
          anyPurchase.push(t);
          break;
        case 'voiceRevealed':
          newThing.push(t); firstTime.push(t);
          add(t, `voice revealed: ${VOICE_BY_ID[e.id].name}`);
          break;
        case 'modeReached':
          anyPurchase.push(t);
          newThing.push(t);
          if (e.firstTime) {
            firstTime.push(t);
            figuresFirst++;
            add(t, `new figure #${figuresFirst}: ${figureKey(e.figure)} (mode ${e.mode})`);
          }
          break;
        case 'chordDiscovered':
          newThing.push(t); firstTime.push(t);
          add(t, `chord discovered: ${CHORD_BY_ID[e.id]?.name ?? e.id}`);
          break;
        case 'ratioUnlocked':
          newThing.push(t); firstTime.push(t);
          add(t, `ratio unlocked: ${e.ratio}`);
          break;
        case 'upgradeBought':
          anyPurchase.push(t); newThing.push(t); firstTime.push(t);
          add(t, `upgrade: ${UPGRADE_BY_ID[e.id]?.name ?? e.id} (${e.id})`);
          break;
        case 'prestige':
          newThing.push(t);
          if (e.kind === 'ringOut') add(t, `RING OUT #${s.stats.ringOuts}: +${e.overtones} overtones after a ${formatClock(e.runTime)} run`);
          if (e.kind === 'rest') { firstTime.push(t); add(t, `REST: +${e.overtones} overtones`); }
          if (e.kind === 'descend') add(t, `  (+${e.overtones} overtones, run ${formatClock(e.runTime)})`);
          break;
        case 'movementChanged':
          newThing.push(t); firstTime.push(t);
          add(t, `=== MOVEMENT ${['', 'I', 'II', 'III'][e.movement]} ===`);
          break;
        case 'stationCapture':
          newThing.push(t);
          if (e.firstTime) {
            firstTime.push(t);
            add(t, `first recording: ${PHENOMENON_BY_ID[e.phenomenon].name}`);
          }
          break;
        case 'stationsAdded':
          newThing.push(t); firstTime.push(t);
          add(t, `stations: ${e.count}`);
          break;
        case 'descended':
          newThing.push(t);
          if (e.to > maxDepthSeen) { firstTime.push(t); maxDepthSeen = e.to; }
          add(t, `DESCEND ${e.from} → ${e.to} octaves`);
          break;
        case 'featureUnlocked':
          newThing.push(t); firstTime.push(t);
          add(t, `feature: ${e.feature}`);
          break;
        case 'ringOutReady':
          if (s.stats.ringOuts === 0) add(t, 'ring out available');
          break;
        case 'restReady':
          add(t, 'rest available');
          break;
        case 'endingReady':
          add(t, 'ending ready');
          break;
        case 'ending':
          newThing.push(t); firstTime.push(t);
          add(t, '*** THE FIRST SOUND ***');
          break;
        default:
          break;
      }
    }
  }

  const end = s.ended ? s.endedAt : s.time;
  return {
    name: cfg.name,
    state: s,
    timeline,
    ended: s.ended,
    endAt: end,
    movementAt: s.stats.movementAt,
    firstRingOutAt: s.stats.firstRingOutAt,
    ringOuts: s.stats.ringOuts,
    rests: s.stats.rests,
    descents: s.stats.descents,
    gapAnyPurchase: longestGap(anyPurchase, end),
    gapManualPurchase: longestGap(manualPurchase, end),
    gapNewThing: longestGap(newThing, end),
    gapFirstTime: longestGap(firstTime, end),
    bowShare: s.stats.bowSeconds / Math.max(1, end),
    cpuMs: performance.now() - t0,
    checkpoints,
  };
}

function fmtGap(g: [number, number]): string {
  return `${formatClock(g[0])} (from ${formatClock(g[1])})`;
}

function report(r: RunResult, full: boolean): string[] {
  const L: string[] = [];
  L.push(`== ${r.name} ==`);
  if (full) {
    L.push('timeline:');
    for (const m of r.timeline) L.push(`  ${formatClock(m.t).padStart(8)}  ${m.text}`);
    L.push('checkpoints (every 10 min):');
    for (const c of r.checkpoints) L.push(`  ${c}`);
  }
  L.push('summary:');
  L.push(`  first ring out      ${formatClock(r.firstRingOutAt)}`);
  L.push(`  Movement II         ${formatClock(r.movementAt[1])}`);
  L.push(`  Movement III        ${formatClock(r.movementAt[2])}`);
  L.push(`  ending              ${r.ended ? formatClock(r.endAt) : `not reached (stopped at ${formatClock(r.endAt)})`}`);
  L.push(`  prestiges           ${r.ringOuts} ring-outs, ${r.rests} rests, ${r.descents} descents`);
  L.push(`  bowing              ${(r.bowShare * 100).toFixed(0)}% of play time`);
  L.push(`  longest gap, any purchase (incl. autobuyers)   ${fmtGap(r.gapAnyPurchase)}`);
  L.push(`  longest gap, player's own purchase             ${fmtGap(r.gapManualPurchase)}`);
  L.push(`  longest gap, new thing (incl. every mode)      ${fmtGap(r.gapNewThing)}`);
  L.push(`  longest gap, first-time thing only             ${fmtGap(r.gapFirstTime)}`);
  L.push(`  figures seen ${r.state.figures.length}, chords ${r.state.chords.length}, upgrades ${r.state.upgrades.length}, overtones earned ${format(r.state.overtonesEarned)}`);
  L.push(`  cpu ${r.cpuMs.toFixed(0)} ms`);
  return L;
}

function check(label: string, ok: boolean, detail: string): string {
  return `  [${ok ? 'ok' : '!!'}] ${label}: ${detail}`;
}

function main(): void {
  const arg = process.argv[2];
  const policies = arg === 'attentive' ? [ATTENTIVE] : arg === 'casual' ? [CASUAL] : arg === 'idle' ? [IDLE] : [ATTENTIVE, CASUAL, IDLE];
  const out: string[] = ['Nodal pacing simulation (deterministic; seed 0x5eed1)', ''];
  const results: RunResult[] = [];
  for (const cfg of policies) {
    const r = simulate(cfg, cfg.name === 'idle' ? 10 * 3600 : 6 * 3600);
    results.push(r);
    out.push(...report(r, cfg.name !== 'idle' || policies.length === 1), '');
  }
  const a = results.find((r) => r.name === 'attentive');
  const c = results.find((r) => r.name === 'casual');
  const i = results.find((r) => r.name === 'idle');
  out.push('targets:');
  const m = (x: number) => x / 60;
  if (a) {
    out.push(check('attentive ending 2h15-2h45', a.ended && m(a.endAt) >= 135 && m(a.endAt) <= 165, formatClock(a.endAt)));
    out.push(check('first ring out 15-25 min', m(a.firstRingOutAt) >= 15 && m(a.firstRingOutAt) <= 25, formatClock(a.firstRingOutAt)));
    out.push(check('Movement II 50-70 min', m(a.movementAt[1]) >= 50 && m(a.movementAt[1]) <= 70, formatClock(a.movementAt[1])));
    out.push(check('Movement III 1h35-1h55', m(a.movementAt[2]) >= 95 && m(a.movementAt[2]) <= 115, formatClock(a.movementAt[2])));
    out.push(check('gap without purchase <= 2 min', a.gapAnyPurchase[0] <= 120, fmtGap(a.gapAnyPurchase)));
    out.push(check('gap without a new thing <= 5 min', a.gapNewThing[0] <= 300, fmtGap(a.gapNewThing)));
  }
  if (c) out.push(check('casual ending 3-4 h', c.ended && m(c.endAt) >= 180 && m(c.endAt) <= 240, c.ended ? formatClock(c.endAt) : 'not reached'));
  if (i) out.push(check('idle player finishes (not stuck)', i.ended, i.ended ? formatClock(i.endAt) : `stopped at ${formatClock(i.endAt)} (mv ${i.state.movement}, depth ${i.state.depth})`));
  const text = out.join('\n');
  console.log(text);
  writeFileSync('sim/last-run.txt', text + '\n', 'utf8');
}

main();
