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

export const ROOM: Rect = { x0: -580, x1: 580, y0: -272, y1: 272 };
export const BENCH: Rect = { x0: -145, x1: 145, y0: -75, y1: 75 };
/** The plate on the bench: centre and side length. */
export const PLATE = { x: 0, y: -2, size: 84 };
export const FORK_TRAY = { x0: -137, x1: -56, y0: -56, y1: 56, cols: 8, rows: 4 };
export const GLASS_TRAY = { x0: 56, x1: 137, y0: -56, y1: 56, cols: 6, rows: 8 };
export const FORKS_ON_BENCH = FORK_TRAY.cols * FORK_TRAY.rows; // 32
export const GLASSES_ON_BENCH = GLASS_TRAY.cols * GLASS_TRAY.rows; // 48

export const AREAS: Record<'forkWall' | 'glassWall' | 'harp' | 'organ' | 'bell' | 'bowl' | 'door', Rect> = {
  forkWall: { x0: -556, x1: -424, y0: -246, y1: 246 },
  glassWall: { x0: 424, x1: 556, y0: -246, y1: 246 },
  harp: { x0: -400, x1: -170, y0: -250, y1: -112 },
  organ: { x0: -130, x1: 130, y0: -258, y1: -124 },
  bell: { x0: 170, x1: 400, y0: -250, y1: -112 },
  bowl: { x0: -400, x1: -170, y0: 112, y1: 250 },
  door: { x0: 170, x1: 400, y0: 112, y1: 250 },
};

/** Which area holds each workshop instrument (forks and glasses: the walls, past the bench). */
export const AREA_OF: Partial<Record<VoiceId, keyof typeof AREAS>> = {
  fork: 'forkWall',
  glass: 'glassWall',
  string: 'harp',
  pipe: 'organ',
  bell: 'bell',
  bowl: 'bowl',
};

/** Base cell (cm) of one object in its area: width, height. */
export const CELL: Partial<Record<VoiceId, [number, number]>> = {
  fork: [5.2, 19],
  glass: [10, 10],
  string: [11, 31],
  bowl: [16, 16],
  bell: [25, 25],
  pipe: [9, 13.5],
};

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

/** The open areas of the workshop, in the order they open. */
export function openAreas(s: GameState): (keyof typeof AREAS)[] {
  const out: (keyof typeof AREAS)[] = [];
  if (revealed(s, 'string')) out.push('harp');
  if (revealed(s, 'bowl')) out.push('bowl');
  if (revealed(s, 'pipe')) out.push('organ');
  if (revealed(s, 'bell')) out.push('bell', 'door');
  if (wallInUse(s, 'fork')) out.push('forkWall');
  if (wallInUse(s, 'glass')) out.push('glassWall');
  return out;
}

/**
 * What the camera frames in the workshop: the plate and the fork tray at first, the whole bench
 * once the glass arrives, then every open area.
 */
export function roomBounds(s: GameState): Rect {
  let r: Rect = revealed(s, 'glass') ? { ...BENCH } : { x0: BENCH.x0, x1: PLATE.size / 2 + 12, y0: BENCH.y0, y1: BENCH.y1 };
  for (const a of openAreas(s)) r = union(r, AREAS[a]);
  // Once the room has opened, the camera also shows where the next instrument will go.
  if (revealed(s, 'string')) {
    const next = WORKSHOP.find((id) => !revealed(s, id));
    const a = next ? AREA_OF[next] : undefined;
    if (a) r = union(r, AREAS[a]);
    if (next === 'bell') r = union(r, AREAS.door);
    // Keep the bench in the middle of the frame: the room opens out to both sides.
    const half = Math.max(-r.x0, r.x1);
    r = { ...r, x0: -half, x1: half };
  }
  const pad = Math.max(14, (r.x1 - r.x0) * 0.035);
  // Extra room at the top for the labels that sit above each corner.
  return { x0: r.x0 - pad, x1: r.x1 + pad, y0: r.y0 - pad - Math.max(10, (r.y1 - r.y0) * 0.07), y1: r.y1 + pad };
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
