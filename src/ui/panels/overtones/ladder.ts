// The overtone ladder's model (DESIGN.md 13.1): the harmonic spine h2…h16 with at most one
// "hands" node (+1: plays for you) and one "craft" node (−1: makes you better) per rung, so one
// rung is one horizontal band.
import type { AutoKey, UpgradeView } from '../../../game';
import { countText, numberWord, sentence } from '../shared/format';

export type Col = 0 | 1 | 2;

export interface LadderNode {
  u: UpgradeView;
  col: Col;
  /** The automation this node switches, if any (Workshop hands → 'workshop', ...). */
  auto: AutoKey | null;
}

export interface Band {
  n: number;
  nodes: [LadderNode | null, LadderNode | null, LadderNode | null];
  /** Every visible node owned: the band collapses to one line. */
  done: boolean;
}

export interface Ladder {
  /** Top to bottom: the highest visible harmonic first, h2 last (the ladder climbs upward). */
  bands: Band[];
  /** One line per later movement whose harmonics are still hidden. */
  hidden: string[];
  /** Lowest band with something left to buy. */
  frontier: number | null;
}

export const AUTO_DOING: Record<AutoKey, string> = {
  workshop: 'Buying workshop voices',
  modes: 'Finding modes',
  tune: 'Tuning',
  earth: 'Buying Earth voices',
  sky: 'Buying sky voices',
  array: 'Placing stations',
};

export function autoKeyOf(u: UpgradeView): AutoKey | null {
  for (const e of u.effects) if (e.kind === 'auto') return e.key;
  return null;
}

export function buildLadder(view: UpgradeView[]): Ladder {
  const at = (n: number, b: number) => view.find((u) => u.harmonic === n && u.branch === b);
  const node = (u: UpgradeView | undefined, col: Col): LadderNode | null =>
    u && u.status !== 'hidden' ? { u, col, auto: autoKeyOf(u) } : null;
  const bands: Band[] = [];
  const hiddenCount = new Map<number, number>();
  for (let n = 16; n >= 2; n--) {
    const spine = at(n, 0);
    if (!spine) continue;
    if (spine.status === 'hidden') {
      hiddenCount.set(spine.movement, (hiddenCount.get(spine.movement) ?? 0) + 1);
      continue;
    }
    const nodes: Band['nodes'] = [node(spine, 0), node(at(n, 1), 1), node(at(n, -1), 2)];
    const done = nodes.every((x) => !x || x.u.status === 'owned');
    bands.push({ n, nodes, done });
  }
  let frontier: number | null = null;
  for (let i = bands.length - 1; i >= 0; i--) if (!bands[i].done) { frontier = bands[i].n; break; }

  const hidden: string[] = [];
  // nearest movement first, in full; the later one short (DESIGN 13.1)
  const later = [...hiddenCount.entries()].sort((a, b) => a[0] - b[0]);
  later.forEach(([mv, c], i) => {
    const where = mv === 2 ? 'on Earth' : 'in the sky';
    const one = c === 1;
    const verb = one ? 'opens' : 'open';
    hidden.push(i === 0
      ? `${sentence(numberWord(c))} more ${one ? 'harmonic' : 'harmonics'}, and what hangs from ${one ? 'it' : 'them'}, ${verb} ${where}.`
      : `${sentence(numberWord(c))} more ${verb} ${where}.`);
  });
  return { bands, hidden, frontier };
}

export function kindOf(u: UpgradeView): string {
  return u.branch === 0 ? `Harmonic ${u.harmonic}` : u.branch > 0 ? 'Hands' : 'Craft';
}

/** "the sixth harmonic" for spine rungs, the node's own name for leaves. */
export function refName(u: UpgradeView): string {
  return u.branch === 0 ? `the ${u.name.toLowerCase()}` : u.name;
}

function joinAnd(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** The inspector's reason on a locked node: "Needs the sixth harmonic". */
export function lockedReason(u: UpgradeView, byId: Record<string, UpgradeView>): string {
  const missing = u.requires.map((id) => byId[id]).filter((r) => r && r.status !== 'owned');
  return missing.length ? `Needs ${joinAnd(missing.map(refName))}` : '';
}

/**
 * The state line of a locked node in the ladder. The ladder's shape already says that a leaf
 * needs its own rung and a rung needs the one below, so those reasons would repeat on every
 * line; the node shows its (shaded) cost instead, which is the number worth saving toward.
 * A requirement the shape does not show (Steadier arm needs Bow arm) is named.
 */
export function lockedLine(u: UpgradeView, byId: Record<string, UpgradeView>): string {
  const missing = u.requires.map((id) => byId[id]).filter((r) => r && r.status !== 'owned');
  const hidden = missing.filter((r) => !(r.branch === 0 && (r.harmonic === u.harmonic || r.harmonic === u.harmonic - 1)));
  if (hidden.length) return `Needs ${joinAnd(hidden.map((r) => (r.branch === 0 ? `the ${r.name.toLowerCase().replace(' harmonic', '')}` : r.name)))}`;
  return costText(u.cost);
}

/** The inspector's requirement line. */
export function requirementLine(u: UpgradeView, byId: Record<string, UpgradeView>): string {
  if (u.status === 'owned') return '';
  const reqs = u.requires.map((id) => byId[id]).filter(Boolean);
  if (!reqs.length) return 'Nothing to unlock first.';
  const all = joinAnd(reqs.map(refName));
  if (reqs.every((r) => r.status === 'owned')) return `Needs ${all}. You have ${reqs.length > 1 ? 'both' : 'it'}.`;
  return `${lockedReason(u, byId)}.`;
}

export function costText(n: number): string {
  return `${countText(n)} ${n === 1 ? 'overtone' : 'overtones'}`;
}

/** Initial / next selection: the cheapest affordable node, else the next spine rung. */
export function pickSelection(view: UpgradeView[], ladder: Ladder): string {
  const affordable = view.filter((u) => u.affordable).sort((a, b) => a.cost - b.cost);
  if (affordable.length) return affordable[0].id;
  for (let i = ladder.bands.length - 1; i >= 0; i--) {
    const s = ladder.bands[i].nodes[0];
    if (s && s.u.status !== 'owned') return s.u.id;
  }
  return ladder.bands[0]?.nodes[0]?.u.id ?? '';
}
