// What the two goal cards and the "next" bar show, worked out from the game state.

import * as G from '../../game';
import { INSTRUMENTS, NOTES, SOUNDS, STAGES, instrumentName, short, shortWords } from '../copy';
import type { Icon } from '../icons';

export interface NextGoal {
  icon: Icon;
  color: string;
  ink: string;
  title: string;
  sub: string;
  progress: number;
}

/** The next thing to unlock: an instrument, else the next stage, else the final chord. */
export function nextGoal(s: G.GameState): NextGoal | null {
  const teaser = G.VOICES.find((v) => v.movement === s.movement && !s.voices[v.id].revealed);
  if (teaser) {
    const ic = INSTRUMENTS[teaser.id];
    const u = teaser.unlock;
    const title = `Next instrument: ${ic.name}`;
    if (u.kind === 'earned') {
      return { icon: ic.icon, color: ic.color, ink: ic.ink, title, sub: `${short(Math.floor(Math.min(s.runEarned, u.amount)))} / ${short(u.amount)} ${NOTES}${roundWord(s)}`, progress: Math.min(1, s.runEarned / u.amount) };
    }
    if (u.kind === 'capture') {
      const st = s.stations.filter((x) => x.target === u.phenomenon);
      const best = st.reduce((m, x) => Math.max(m, x.progress), 0);
      return { icon: ic.icon, color: ic.color, ink: ic.ink, title, sub: `Record ${SOUNDS[u.phenomenon].name.toLowerCase()} with a mic`, progress: best };
    }
    if (u.kind === 'depth' || u.kind === 'final') {
      const extra = u.kind === 'final' ? ` and own a ${instrumentName(u.requires).toLowerCase()}` : '';
      return { icon: ic.icon, color: ic.color, ink: ic.ink, title, sub: `Reach depth ${u.depth}${extra} (now ${s.depth})`, progress: Math.min(1, s.depth / u.depth) };
    }
  }
  if (s.movement !== 3 && !s.ended) {
    const pv = G.prestigeView(s);
    const r = pv.rest;
    if (r) {
      const next = STAGES[r.nextMovement as 1 | 2 | 3];
      const left: string[] = [];
      if (r.capture && s.captures[r.capture] < 1) left.push(`record ${SOUNDS[r.capture].name.toLowerCase()}`);
      if (s.voices[r.voice].owned < 1) left.push(`own a ${instrumentName(r.voice).toLowerCase()}`);
      if (s.runEarned < r.runEarned) left.push(`earn ${shortWords(r.runEarned)} ${NOTES} in one round`);
      return {
        icon: 'star',
        color: 'rgb(242 196 109 / 0.15)',
        ink: '#f2c46d',
        title: `Next stage: ${next.name}`,
        sub: left.length ? capital(left.join(', ')) : 'Ready',
        progress: G.logProgress(s.runEarned, r.runEarned),
      };
    }
  }
  if (s.movement === 3 && !s.ended && s.depth >= G.DESCENT.perseus) {
    const e = G.endingView(s);
    const done = e.checks.filter((c) => c.done).length;
    return {
      icon: 'trophy',
      color: 'rgb(242 196 109 / 0.15)',
      ink: '#f2c46d',
      title: 'Final chord',
      sub: e.ready ? 'Ready to play' : `Own a ${instrumentName('first').toLowerCase()} and play Full harmony`,
      progress: done / e.checks.length,
    };
  }
  return null;
}

/** " this round" once the player has started over at least once; nothing before. */
export function roundWord(s: G.GameState): string {
  return s.stats.ringOuts + s.stats.rests + s.stats.descents > 0 ? " this round" : "";
}

function capital(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export interface BonusCard {
  kind: 'ringOut' | 'rest' | 'descend' | 'ending' | 'preview' | 'previewDepth';
  title: string;
  /** The title on a phone. */
  short: string;
  sub: string;
  /** The sub-line on a phone. */
  subShort: string;
  button: string;
  progress: number;
  sheet: 'ringOut' | 'rest' | 'descend' | 'ending' | null;
}

function card(c: Omit<BonusCard, 'short' | 'subShort'> & Partial<Pick<BonusCard, 'short' | 'subShort'>>): BonusCard {
  return { ...c, short: c.short ?? c.title, subShort: c.subShort ?? c.sub };
}

/** The "start over with a bonus" card, or what replaces it when something bigger is ready. */
export function bonusCard(s: G.GameState): BonusCard {
  const pv = G.prestigeView(s);
  const gems = (n: number) => `+${short(n)} gem${n === 1 ? '' : 's'}`;
  const ringOut = () =>
    card({ kind: 'ringOut', title: 'Start over with a bonus', short: 'Start over', sub: gems(pv.ringOutGain), button: 'Start over', progress: 1, sheet: 'ringOut' });
  const descend = (d: G.DepthView) =>
    card({ kind: 'descend', title: 'Go deeper', sub: `Depth ${d.depth} → ${d.reachable}, ${gems(pv.ringOutGain)}`, subShort: `Depth ${d.reachable}`, button: 'Go deeper', progress: 1, sheet: 'descend' });
  if (s.ended) {
    if (s.movement === 3) {
      const d = G.depthView(s);
      if (d.canDescend) return descend(d);
    }
    if (pv.canRingOut) return ringOut();
    return card({ kind: 'preview', title: 'Start over with a bonus', short: 'Start over', sub: 'Keep playing to earn gems', subShort: 'Keep playing', button: '', progress: 0, sheet: null });
  }
  if (G.endingReady(s)) return card({ kind: 'ending', title: 'Play the final chord', short: 'Final chord', sub: 'Finish the game', button: 'Play', progress: 1, sheet: 'ending' });
  if (s.movement !== 3 && pv.canRest && pv.rest) {
    const next = STAGES[pv.rest.nextMovement as 1 | 2 | 3];
    return card({
      kind: 'rest',
      title: `Go to Stage ${next.n}: ${next.name}`,
      short: `Go to ${next.name}`,
      sub: `${gems(pv.ringOutGain)}, all notes ×${pv.rest.nextMovementMult}`,
      subShort: `Notes ×${pv.rest.nextMovementMult}`,
      button: 'Go',
      progress: 1,
      sheet: 'rest',
    });
  }
  if (s.movement === 3) {
    const d = G.depthView(s);
    if (d.canDescend) return descend(d);
    return card({
      kind: 'previewDepth',
      title: 'Go deeper',
      // No " this round" here: with spelled-out numbers it no longer fits; the Depth tab says it.
      sub: `Depth ${d.depth + 1} at ${shortWords(d.nextThreshold)} ${NOTES}`,
      subShort: `Depth ${d.depth + 1} at ${short(d.nextThreshold)}`,
      button: '',
      progress: d.progress,
      sheet: null,
    });
  }
  if (pv.canRingOut) return ringOut();
  return card({
    kind: 'preview',
    title: 'Start over with a bonus',
    short: 'Start over',
    sub: `Unlocks at ${shortWords(pv.threshold)} ${NOTES}${roundWord(s)}`,
    subShort: `Gems at ${short(pv.threshold)} notes`,
    button: '',
    progress: G.logProgress(s.runEarned, pv.threshold),
    sheet: null,
  });
}
