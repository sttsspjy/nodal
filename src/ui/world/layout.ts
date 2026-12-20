// Where things are in the world. Pure functions of the game state, so they can be tested and
// so the camera knows what to frame.
//
// Stage 1 is a workshop seen from above, in centimetres, the plate at the origin on a bench.
// Each instrument has an area; an area opens when its instrument is revealed, and the camera
// frames every open area, so a new instrument pulls the camera back. Forks and glasses start on
// the bench and spill onto racks along the side walls when their trays are full.
// Stage 2 is the Earth (radius 300 units) and stage 3 the Sun (radius 160 units); their sizes
// in the frame are set by what orbits them.

import type { GameState, VoiceId } from '../../game';

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export type View = 'room' | 'earth' | 'sky';

export function viewFor(s: Pick<GameState, 'movement'>): View {
  return s.movement === 1 ? 'room' : s.movement === 2 ? 'earth' : 'sky';
}

// ---------------------------------------------------------------- the workshop (cm)
//
// A compact room: the bench in the middle of a 3 x 3 grid of corners, so the whole room still
// frames the plate at ~140 px on a desktop window.
//
//   [ harp ] [ organ ] [ bell ]
//   [ forks] [ BENCH ] [glass ]
//   [ bowl ] [ (hold)] [ door ]

export const ROOM: Rect = { x0: -320, x1: 320, y0: -166, y1: 166 };
export const BENCH: Rect = { x0: -116, x1: 116, y0: -62, y1: 62 };
/** The plate on the bench: centre and side length. */
export const PLATE = { x: 0, y: 0, size: 96 };
export const FORK_TRAY = { x0: -110, x1: -54, y0: -52, y1: 52, cols: 6, rows: 4 };
export const GLASS_TRAY = { x0: 54, x1: 110, y0: -52, y1: 52, cols: 5, rows: 7 };
export const FORKS_ON_BENCH = FORK_TRAY.cols * FORK_TRAY.rows; // 24
export const GLASSES_ON_BENCH = GLASS_TRAY.cols * GLASS_TRAY.rows; // 35

type AreaKey = 'forkWall' | 'glassWall' | 'harp' | 'organ' | 'bell' | 'bowl' | 'door';

export const AREAS: Record<AreaKey, Rect> = {
  harp: { x0: -304, x1: -128, y0: -152, y1: -74 },
  organ: { x0: -108, x1: 108, y0: -152, y1: -74 },
  bell: { x0: 128, x1: 304, y0: -152, y1: -74 },
  forkWall: { x0: -304, x1: -128, y0: -56, y1: 56 },
  glassWall: { x0: 128, x1: 304, y0: -56, y1: 56 },
  bowl: { x0: -304, x1: -128, y0: 74, y1: 152 },
  door: { x0: 128, x1: 304, y0: 74, y1: 152 },
};

/** Which area holds each workshop instrument (forks and glasses: the walls, past the bench). */
export const AREA_OF: Partial<Record<VoiceId, AreaKey>> = {
  fork: 'forkWall',
  glass: 'glassWall',
  string: 'harp',
  pipe: 'organ',
  bell: 'bell',
  bowl: 'bowl',
};

/**
 * Where each area's objects start (0..1 across, 0..1 down): the corner nearest the bench, so a
 * collection grows outward from the plate. The organ starts at the bottom (its console faces
 * the bench).
 */
const ANCHOR: Record<AreaKey, [number, number]> = {
  harp: [1, 1],
  organ: [0.5, 1],
  bell: [0, 1],
  forkWall: [1, 0.5],
  glassWall: [0, 0.5],
  bowl: [1, 0],
  door: [0.5, 0.5],
};

/** Base cell (cm) of one object in its area: width, height. */
export const CELL: Partial<Record<VoiceId, [number, number]>> = {
  fork: [5.2, 19],
  glass: [10, 10],
  string: [17, 29],
  bowl: [20, 15],
  bell: [24, 27],
  pipe: [6.4, 31],
};

/** The organ's console sits under its pipes; this much of the area is the console's. */
export const ORGAN_CONSOLE_H = 17;

/** Most objects drawn in one area; past this they are counted, not drawn. */
export const AREA_CAP = 1600;

export const WORKSHOP: readonly VoiceId[] = ['fork', 'glass', 'string', 'bowl', 'pipe', 'bell'];
export const EARTH_VOICES: readonly VoiceId[] = ['choir', 'nave', 'whale', 'storm', 'earth'];
export const SKY_VOICES: readonly VoiceId[] = ['sun', 'pulsar', 'perseus', 'first'];

export function owned(s: GameState, id: VoiceId): number {
  return Math.max(0, Math.floor(s.voices[id]?.owned ?? 0));
}

export function revealed(s: GameState, id: VoiceId): boolean {
  return !!s.voices[id]?.revealed;
}

function union(a: Rect, b: Rect): Rect {
  return { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) };
}

/** Is a wall rack in use (its bench tray overflowed)? */
export function wallInUse(s: GameState, id: 'fork' | 'glass'): boolean {
  return id === 'fork' ? owned(s, 'fork') > FORKS_ON_BENCH : owned(s, 'glass') > GLASSES_ON_BENCH;
}

/** How many objects of a voice stand in its area (forks and glasses: those past the bench). */
export function inArea(s: GameState, id: VoiceId): number {
  const n = owned(s, id);
  if (id === 'fork') return Math.max(0, n - FORKS_ON_BENCH);
  if (id === 'glass') return Math.max(0, n - GLASSES_ON_BENCH);
  return n;
}

/** The objects of an area laid out: their box (sized to what is there) and each one's cell. */
export interface AreaLayout {
  /** The box the objects fill (the rug or rack is drawn around it). */
  box: Rect;
  cols: number;
  rows: number;
  /** Cell size (cm) after packing. */
  cw: number;
  ch: number;
  /** Object scale (1 = natural size). */
  s: number;
  n: number;
  /** Fill from the right / from the bottom (towards the bench). */
  fromRight: boolean;
  fromBottom: boolean;
}

const layouts = new Map<string, AreaLayout>();

/** Lay out n objects of a voice in its area (cached per count). */
export function areaLayout(id: VoiceId, n: number): AreaLayout | null {
  const key = AREA_OF[id];
  if (!key || n <= 0) return null;
  const ck = `${id}:${n}`;
  const hit = layouts.get(ck);
  if (hit) return hit;
  let area = AREAS[key];
  if (id === 'pipe') area = { ...area, y1: area.y1 - ORGAN_CONSOLE_H };
  const cell = CELL[id]!;
  const count = Math.min(n, AREA_CAP);
  const p = pack(area, cell[0], cell[1], count);
  const cols = Math.min(count, p.cols);
  const rows = Math.ceil(count / cols);
  const w = cols * p.cw;
  const h = rows * p.ch;
  const [ax, ay] = ANCHOR[key];
  const x0 = area.x0 + (area.x1 - area.x0 - w) * ax;
  const y0 = area.y0 + (area.y1 - area.y0 - h) * ay;
  const out: AreaLayout = {
    box: { x0, x1: x0 + w, y0, y1: y0 + h },
    cols, rows, cw: p.cw, ch: p.ch, s: p.s, n: count,
    fromRight: ax === 1,
    fromBottom: ay === 1,
  };
  if (layouts.size > 400) layouts.clear();
  layouts.set(ck, out);
  return out;
}

/** Centre of object i in an area layout. */
export function areaCell(l: AreaLayout, i: number, out: [number, number]): [number, number] {
  let cx = i % l.cols;
  let cy = Math.floor(i / l.cols);
  if (l.fromRight) cx = l.cols - 1 - cx;
  if (l.fromBottom) cy = l.rows - 1 - cy;
  out[0] = l.box.x0 + l.cw * (cx + 0.5);
  out[1] = l.box.y0 + l.ch * (cy + 0.5);
  return out;
}

/** The box an instrument's objects take in the room (null while there are none there). */
export function contentRect(s: GameState, id: VoiceId): Rect | null {
  const l = areaLayout(id, inArea(s, id));
  if (!l) return null;
  if (id === 'pipe') {
    // The organ: its pipes and the console under them.
    const a = AREAS.organ;
    return { x0: Math.min(l.box.x0, -38), x1: Math.max(l.box.x1, 38), y0: l.box.y0, y1: a.y1 };
  }
  return l.box;
}

/** The open areas of the workshop (an area opens with its first object), in a fixed order. */
export function openAreas(s: GameState): VoiceId[] {
  const out: VoiceId[] = [];
  for (const id of ['string', 'bowl', 'pipe', 'bell', 'fork', 'glass'] as VoiceId[]) if (inArea(s, id) > 0) out.push(id);
  return out;
}

/**
 * What the camera frames in the workshop: the bench, and every corner that holds something,
 * sized to what is there. The camera pulls back when a corner gets its first object and as it
 * fills, never for an empty corner.
 */
export function roomBounds(s: GameState): Rect {
  let r: Rect = { ...BENCH };
  for (const id of openAreas(s)) {
    const c = contentRect(s, id);
    if (c) r = union(r, { x0: c.x0 - 8, x1: c.x1 + 8, y0: c.y0 - 8, y1: c.y1 + 8 });
  }
  // The door (the light that shows Stage 2 progress) opens with the first big bell.
  if (owned(s, 'bell') > 0) r = union(r, AREAS.door);
  const pad = Math.max(10, (r.x1 - r.x0) * 0.02);
  // Room at the top for the labels that sit above the top corners.
  const top = r.y0 < BENCH.y0 - 1 ? Math.max(14, (r.y1 - r.y0) * 0.05) : 6;
  return { x0: r.x0 - pad, x1: r.x1 + pad, y0: r.y0 - pad - top, y1: r.y1 + pad };
}

/** The camera's frame for each view. Earth and sky are centred on the plate. */
export function viewBounds(s: GameState, view: View = viewFor(s)): Rect {
  if (view === 'room') return roomBounds(s);
  if (view === 'earth') {
    // The globe and the ring of workshop lights around it; each Earth instrument widens it a little.
    let n = 0;
    for (const id of EARTH_VOICES) if (revealed(s, id)) n++;
    const rx = 300 * (1.62 + 0.04 * n);
    return { x0: -rx, x1: rx, y0: -300 * 1.18, y1: 300 * 1.18 };
  }
  const R = skyDiscRadius(s);
  const rx = Math.max(SUN_R * 2.6, R * 1.06);
  return { x0: -rx, x1: rx, y0: -Math.max(SUN_R * 1.7, R * 0.62), y1: Math.max(SUN_R * 1.7, R * 0.62) };
}

export const EARTH_R = 300;
export const SUN_R = 160;

/** Outer radius of the galaxy disc in stage 3: it grows as you go deeper. */
export function skyDiscRadius(s: Pick<GameState, 'depth' | 'maxDepth'>): number {
  const d = Math.max(0, Math.min(110, s.depth ?? 0));
  return SUN_R * (3.0 + 4.2 * Math.pow(d / 57, 0.85));
}

/** Plate square in world units for a view (centre + side). */
export function plateFor(view: View): { x: number; y: number; size: number } {
  if (view === 'room') return PLATE;
  if (view === 'earth') return { x: 0, y: 0, size: EARTH_R * 2 };
  return { x: 0, y: 0, size: SUN_R * 2 };
}

// ---------------------------------------------------------------- packing objects into an area

export interface Packing {
  cols: number;
  rows: number;
  /** Scale applied to the base cell (1 = the object's natural size, < 1 = packed tighter). */
  s: number;
  cw: number;
  ch: number;
  /** Left of the first column (centred in the area). */
  ox: number;
}

/** Lay n objects with base cell (cw, ch) into an area, shrinking them when it is full. */
export function pack(area: Rect, cw: number, ch: number, n: number): Packing {
  const w = area.x1 - area.x0;
  const h = area.y1 - area.y0;
  let s = 1;
  const count = Math.max(1, n);
  if (count * cw * ch > w * h) s = Math.sqrt((w * h) / (count * cw * ch));
  let cols = 1;
  let rows = 1;
  for (let k = 0; k < 40; k++) {
    cols = Math.max(1, Math.floor(w / (cw * s)));
    rows = Math.ceil(count / cols);
    if (rows * ch * s <= h + 1e-6) break;
    s *= 0.97;
  }
  const used = cols * cw * s;
  return { cols, rows, s, cw: cw * s, ch: ch * s, ox: area.x0 + (w - used) / 2 };
}

/** Centre of item i in a packing. */
export function cellAt(p: Packing, area: Rect, i: number, out: [number, number]): [number, number] {
  const cx = i % p.cols;
  const cy = Math.floor(i / p.cols);
  out[0] = p.ox + p.cw * (cx + 0.5);
  out[1] = area.y0 + p.ch * (cy + 0.5);
  return out;
}
