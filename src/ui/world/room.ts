// Stage 1: the workshop, seen from above at night. The plate sits on a bench under a lamp; the
// forks and glasses stand in trays beside it; each new instrument gets its own corner of the
// room. Drawn in centimetres (the caller sets the transform); every object is a sprite stamp.

import type { GameState, VoiceId } from '../../game';
import {
  AREAS, BENCH, CELL, FORK_TRAY, GLASS_TRAY, FORKS_ON_BENCH, GLASSES_ON_BENCH, PLATE, ROOM, AREA_CAP,
  owned, revealed, wallInUse, pack, cellAt, type Rect, type Packing,
} from './layout';
import { FORK, GLASS, HARP, BOWL, BELL, PIPE, level, type Sprite } from './sprites';
import { TAU, rng, pop, clamp } from './math';
import { milestonesReached } from './milestones';

/** Landing animations: the time (s) each object index of a voice arrived. */
export interface Arrivals {
  /** Wall-clock seconds of arrival per index; objects older than POP_S are settled. */
  at: Partial<Record<VoiceId, Float64Array>>;
}

export const POP_S = 0.75;

const tmp: [number, number] = [0, 0];

/** Scale of a landing object at `now` (1 = settled). */
function landing(arr: Arrivals, id: VoiceId, i: number, now: number): number {
  const a = arr.at[id];
  if (!a || i >= a.length) return 1;
  const t = (now - a[i]) / POP_S;
  return t >= 1 ? 1 : t <= 0 ? 0.001 : pop(t);
}

function put(g: CanvasRenderingContext2D, sp: Sprite, ppc: number, x: number, y: number, s: number, rot = 0): void {
  if (s <= 0.01) return;
  const img = level(sp, ppc * s);
  const w = sp.w * s;
  const h = sp.h * s;
  if (rot) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.drawImage(img as CanvasImageSource, -w / 2, -h / 2, w, h);
    g.restore();
  } else {
    g.drawImage(img as CanvasImageSource, x - w / 2, y - h / 2, w, h);
  }
}

// ---------------------------------------------------------------- floor and walls

function floor(g: CanvasRenderingContext2D, ppc: number, view: Rect): void {
  g.fillStyle = '#0D1320';
  g.fillRect(ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0);
  // Planks, 16 cm wide, with staggered joints. Only the rows on screen.
  const r = rng(4);
  const y0 = Math.max(ROOM.y0, Math.floor((view.y0 - ROOM.y0) / 16) * 16 + ROOM.y0);
  const y1 = Math.min(ROOM.y1, view.y1);
  const hair = Math.max(0.6, 1 / ppc);
  for (let y = ROOM.y0; y < y1; y += 16) {
    const shade = 0.006 + r() * 0.012;
    let x = ROOM.x0 - r() * 120;
    const joints: number[] = [];
    while (x < ROOM.x1) {
      x += 120 + r() * 180;
      joints.push(x);
    }
    if (y + 16 < y0) continue;
    g.fillStyle = `rgba(255,255,255,${shade})`;
    g.fillRect(ROOM.x0, y, ROOM.x1 - ROOM.x0, 15);
    g.fillStyle = 'rgba(0,0,0,0.24)';
    g.fillRect(ROOM.x0, y + 15, ROOM.x1 - ROOM.x0, hair);
    for (const jx of joints) if (jx < ROOM.x1) g.fillRect(jx, y, hair, 15);
  }
}

function walls(g: CanvasRenderingContext2D, ppc: number): void {
  // Moonlight through three windows on the top wall.
  for (const wx of [-260, 0, 260]) {
    const gr = g.createLinearGradient(0, ROOM.y0, 0, ROOM.y0 + 260);
    gr.addColorStop(0, 'rgba(157,192,242,0.075)');
    gr.addColorStop(1, 'rgba(157,192,242,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(wx - 60, ROOM.y0);
    g.lineTo(wx + 60, ROOM.y0);
    g.lineTo(wx + 120, ROOM.y0 + 260);
    g.lineTo(wx - 20, ROOM.y0 + 260);
    g.fill();
  }
  // The lamp over the bench lights the middle of the room.
  const pool = g.createRadialGradient(0, 0, 40, 0, 0, 560);
  pool.addColorStop(0, 'rgba(255,214,160,0.11)');
  pool.addColorStop(0.5, 'rgba(255,214,160,0.035)');
  pool.addColorStop(1, 'rgba(255,214,160,0)');
  g.fillStyle = pool;
  g.fillRect(ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0);
  g.fillStyle = '#080C14';
  g.fillRect(ROOM.x0 - 30, ROOM.y0 - 30, ROOM.x1 - ROOM.x0 + 60, 30);
  g.fillRect(ROOM.x0 - 30, ROOM.y1, ROOM.x1 - ROOM.x0 + 60, 30);
  g.fillRect(ROOM.x0 - 30, ROOM.y0, 30, ROOM.y1 - ROOM.y0);
  g.fillRect(ROOM.x1, ROOM.y0, 30, ROOM.y1 - ROOM.y0);
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  g.lineWidth = 1.2 / ppc;
  g.strokeRect(ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0);
  for (const wx of [-260, 0, 260]) {
    g.fillStyle = 'rgba(157,192,242,0.24)';
    g.fillRect(wx - 60, ROOM.y0 - 12, 120, 5);
  }
}

/** A rug under an instrument's corner, with a lamp that brightens at each milestone. */
function station(g: CanvasRenderingContext2D, area: Rect, ms: number, ppc: number, flash: number): void {
  g.beginPath();
  g.roundRect(area.x0 - 8, area.y0 - 8, area.x1 - area.x0 + 16, area.y1 - area.y0 + 16, 12);
  g.fillStyle = 'rgba(22,30,46,0.86)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1 / ppc;
  g.stroke();
  const mx = (area.x0 + area.x1) / 2;
  const my = (area.y0 + area.y1) / 2;
  const rr = Math.max(area.x1 - area.x0, area.y1 - area.y0) * 0.75;
  const a = Math.min(0.22, 0.035 + 0.035 * ms) + 0.25 * flash;
  const gl = g.createRadialGradient(mx, my, 0, mx, my, rr);
  gl.addColorStop(0, `rgba(255,214,150,${a})`);
  gl.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = gl;
  g.fillRect(mx - rr, my - rr, rr * 2, rr * 2);
}

/** A dashed outline where the next instrument will go. */
function promised(g: CanvasRenderingContext2D, area: Rect, ppc: number): void {
  g.save();
  g.setLineDash([6 / ppc, 7 / ppc]);
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = 1.3 / ppc;
  g.beginPath();
  g.roundRect(area.x0 - 8, area.y0 - 8, area.x1 - area.x0 + 16, area.y1 - area.y0 + 16, 12);
  g.stroke();
  g.restore();
}

// ---------------------------------------------------------------- the room

export interface RoomFrame {
  s: GameState;
  /** Device pixels per centimetre. */
  ppc: number;
  /** Visible world rect (for culling). */
  view: Rect;
  now: number;
  arrivals: Arrivals;
  /** 0..1 per area: a milestone flash. */
  flash: Partial<Record<VoiceId, number>>;
  /** The next instrument to unlock, if it lives in the workshop. */
  next: VoiceId | null;
  /** Progress to Stage 2 (0..1), for the light at the door. */
  stageProgress: number;
}

const packs: Partial<Record<VoiceId, { n: number; p: Packing }>> = {};
function packFor(id: VoiceId, area: Rect, n: number): Packing {
  const c = packs[id];
  if (c && c.n === n) return c.p;
  const cell = CELL[id]!;
  const p = pack(area, cell[0], cell[1], n);
  packs[id] = { n, p };
  return p;
}

const SPRITE: Partial<Record<VoiceId, Sprite>> = { fork: FORK, glass: GLASS, string: HARP, bowl: BOWL, bell: BELL, pipe: PIPE };
const SCALE: Partial<Record<VoiceId, number>> = { fork: 1.05, glass: 1.0, string: 1.0, bowl: 1.0, bell: 0.94, pipe: 1.0 };

function areaObjects(g: CanvasRenderingContext2D, f: RoomFrame, id: VoiceId, area: Rect, from: number, n: number): void {
  if (n <= 0) return;
  const sp = SPRITE[id]!;
  const count = Math.min(n, AREA_CAP);
  const p = packFor(id, area, count);
  const base = (SCALE[id] ?? 1) * p.s;
  for (let i = 0; i < count; i++) {
    cellAt(p, area, i, tmp);
    const s = base * landing(f.arrivals, id, from + i, f.now);
    const rot = id === 'bell' ? Math.sin(i * 1.7) * 0.25 : id === 'string' ? 0 : 0;
    put(g, sp, f.ppc, tmp[0], tmp[1], s, rot);
  }
}

function organ(g: CanvasRenderingContext2D, f: RoomFrame, n: number): void {
  const ar = AREAS.organ;
  // The console faces the bench.
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 10 * f.ppc;
  g.shadowOffsetY = 4 * f.ppc;
  g.beginPath();
  g.roundRect(-50, ar.y1 - 16, 100, 26, 3);
  g.fillStyle = '#3A2716';
  g.fill();
  g.restore();
  g.fillStyle = '#E9E4DA';
  g.fillRect(-44, ar.y1, 88, 6);
  g.fillStyle = '#121212';
  for (let k = 0; k < 22; k++) {
    if (k % 7 === 2 || k % 7 === 6) continue;
    g.fillRect(-44 + k * 4 + 2.6, ar.y1, 2, 3.6);
  }
  if (n <= 0) return;
  // The case, sized to the pipes it holds.
  const pipes: Rect = { x0: ar.x0 + 6, x1: ar.x1 - 6, y0: ar.y0 + 6, y1: ar.y1 - 22 };
  const count = Math.min(n, AREA_CAP);
  const p = packFor('pipe', pipes, count);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 14 * f.ppc;
  g.shadowOffsetY = 5 * f.ppc;
  g.beginPath();
  g.roundRect(ar.x0, ar.y0, ar.x1 - ar.x0, Math.min(ar.y1 - ar.y0 - 18, p.rows * p.ch + 12), 4);
  g.fillStyle = '#2B1D12';
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,220,170,0.12)';
  g.lineWidth = 0.6;
  g.stroke();
  // Big pipes in the middle of each row, smaller towards the ends.
  for (let i = 0; i < count; i++) {
    cellAt(p, pipes, i, tmp);
    const mid = (pipes.x0 + pipes.x1) / 2;
    const k = 1 - 0.35 * Math.min(1, Math.abs(tmp[0] - mid) / ((pipes.x1 - pipes.x0) / 2));
    put(g, PIPE, f.ppc, tmp[0], tmp[1], p.s * k * landing(f.arrivals, 'pipe', i, f.now));
  }
}

function door(g: CanvasRenderingContext2D, p: number): void {
  const ar = AREAS.door;
  const dx = (ar.x0 + ar.x1) / 2;
  const gr = g.createLinearGradient(0, ROOM.y1, 0, ROOM.y1 - 150);
  gr.addColorStop(0, `rgba(95,201,185,${0.1 + 0.2 * p})`);
  gr.addColorStop(1, 'rgba(95,201,185,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(dx - 44, ROOM.y1);
  g.lineTo(dx + 44, ROOM.y1);
  g.lineTo(dx + 92, ROOM.y1 - 150);
  g.lineTo(dx - 92, ROOM.y1 - 150);
  g.fill();
  g.fillStyle = `rgba(150,235,220,${0.45 + 0.4 * p})`;
  g.fillRect(dx - 44, ROOM.y1 - 2, 88, 6);
}

function bench(g: CanvasRenderingContext2D, f: RoomFrame): void {
  const { ppc } = f;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = 40 * Math.min(ppc, 6);
  g.shadowOffsetX = 6 * ppc;
  g.shadowOffsetY = 10 * ppc;
  g.beginPath();
  g.roundRect(BENCH.x0, BENCH.y0, BENCH.x1 - BENCH.x0, BENCH.y1 - BENCH.y0, 4);
  g.fillStyle = '#1C2434';
  g.fill();
  g.restore();
  const bg = g.createLinearGradient(BENCH.x0, BENCH.y0, BENCH.x1, BENCH.y1);
  bg.addColorStop(0, '#2A3449');
  bg.addColorStop(1, '#171E2C');
  g.beginPath();
  g.roundRect(BENCH.x0, BENCH.y0, BENCH.x1 - BENCH.x0, BENCH.y1 - BENCH.y0, 4);
  g.fillStyle = bg;
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.10)';
  g.lineWidth = Math.max(0.5, 1 / ppc);
  g.stroke();
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = BENCH.y0 + 6; y < BENCH.y1; y += 9) g.fillRect(BENCH.x0 + 2, y, BENCH.x1 - BENCH.x0 - 4, Math.max(0.4, 0.8 / ppc));
  for (const tr of [FORK_TRAY, GLASS_TRAY]) {
    g.beginPath();
    g.roundRect(tr.x0, tr.y0, tr.x1 - tr.x0, tr.y1 - tr.y0, 3);
    g.fillStyle = '#131A27';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = Math.max(0.35, 1 / ppc);
    g.stroke();
  }
  const s = f.s;
  const nf = Math.min(owned(s, 'fork'), FORKS_ON_BENCH);
  const ng = Math.min(owned(s, 'glass'), GLASSES_ON_BENCH);
  const fcw = (FORK_TRAY.x1 - FORK_TRAY.x0) / FORK_TRAY.cols;
  const fch = (FORK_TRAY.y1 - FORK_TRAY.y0) / FORK_TRAY.rows;
  const gcw = (GLASS_TRAY.x1 - GLASS_TRAY.x0) / GLASS_TRAY.cols;
  const gch = (GLASS_TRAY.y1 - GLASS_TRAY.y0) / GLASS_TRAY.rows;
  // Empty places still to fill, when close enough to see them.
  if (ppc > 1.1) {
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = Math.max(0.3, 1 / ppc);
    for (let i = nf; i < FORKS_ON_BENCH; i++) {
      const cx = i % FORK_TRAY.cols;
      const cy = Math.floor(i / FORK_TRAY.cols);
      g.beginPath();
      g.roundRect(FORK_TRAY.x0 + cx * fcw + fcw / 2 - 2.2, FORK_TRAY.y0 + cy * fch + fch / 2 - 8.5, 4.4, 17, 1.8);
      g.stroke();
    }
    if (revealed(s, 'glass')) {
      for (let i = ng; i < GLASSES_ON_BENCH; i++) {
        const cx = i % GLASS_TRAY.cols;
        const cy = Math.floor(i / GLASS_TRAY.cols);
        g.beginPath();
        g.arc(GLASS_TRAY.x0 + (cx + 0.5) * gcw, GLASS_TRAY.y0 + (cy + 0.5) * gch, 3.9, 0, TAU);
        g.stroke();
      }
    }
  }
  for (let i = 0; i < nf; i++) {
    const cx = i % FORK_TRAY.cols;
    const cy = Math.floor(i / FORK_TRAY.cols);
    put(g, FORK, ppc, FORK_TRAY.x0 + (cx + 0.5) * fcw, FORK_TRAY.y0 + (cy + 0.5) * fch, 1.18 * landing(f.arrivals, 'fork', i, f.now));
  }
  for (let i = 0; i < ng; i++) {
    const cx = i % GLASS_TRAY.cols;
    const cy = Math.floor(i / GLASS_TRAY.cols);
    put(g, GLASS, ppc, GLASS_TRAY.x0 + (cx + 0.5) * gcw, GLASS_TRAY.y0 + (cy + 0.5) * gch, 1.15 * landing(f.arrivals, 'glass', i, f.now));
  }
  // The bow lies along the front edge.
  g.save();
  g.translate(-52, 62);
  g.rotate(-0.04);
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.fillRect(1, 2.2, 110, 1.6);
  g.fillStyle = '#4A2A18';
  g.fillRect(0, 0, 110, 1.1);
  g.fillStyle = '#E8E1D2';
  g.fillRect(4, 1.6, 100, 0.7);
  g.fillStyle = '#121212';
  g.fillRect(2, -0.8, 7, 3.4);
  g.fillStyle = '#C9CED8';
  g.fillRect(9, -0.4, 1.2, 2.6);
  g.restore();
  // The plate's footprint: a soft shadow; the plate itself is drawn by the WebGL plate on top.
  const pr = PLATE.size / 2;
  const sh = g.createRadialGradient(PLATE.x + 3, PLATE.y + 5, pr * 0.7, PLATE.x + 3, PLATE.y + 5, pr * 1.35);
  sh.addColorStop(0, 'rgba(0,0,0,0.45)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.fillRect(PLATE.x - pr * 1.5, PLATE.y - pr * 1.5, pr * 3, pr * 3);
}

/** Draw the whole workshop. The caller has set the transform to centimetres. */
export function drawRoom(g: CanvasRenderingContext2D, f: RoomFrame): void {
  const { s, ppc } = f;
  g.fillStyle = '#070A11';
  g.fillRect(f.view.x0 - 10, f.view.y0 - 10, f.view.x1 - f.view.x0 + 20, f.view.y1 - f.view.y0 + 20);
  floor(g, ppc, f.view);
  walls(g, ppc);

  // Corners of the room: open ones get a rug and their objects; the next one a dashed outline.
  const ms = (id: VoiceId) => milestonesReached(owned(s, id));
  const fl = (id: VoiceId) => clamp(f.flash[id] ?? 0, 0, 1);
  if (revealed(s, 'string')) station(g, AREAS.harp, ms('string'), ppc, fl('string'));
  // (the harp's place is still out of frame while it is next: no outline yet)
  if (revealed(s, 'bowl')) station(g, AREAS.bowl, ms('bowl'), ppc, fl('bowl'));
  else if (f.next === 'bowl') promised(g, AREAS.bowl, ppc);
  if (revealed(s, 'bell')) station(g, AREAS.bell, ms('bell'), ppc, fl('bell'));
  else if (f.next === 'bell') promised(g, AREAS.bell, ppc);
  if (wallInUse(s, 'fork')) station(g, AREAS.forkWall, ms('fork'), ppc, fl('fork'));
  if (wallInUse(s, 'glass')) station(g, AREAS.glassWall, ms('glass'), ppc, fl('glass'));
  if (!revealed(s, 'pipe') && f.next === 'pipe') promised(g, AREAS.organ, ppc);

  if (wallInUse(s, 'fork')) areaObjects(g, f, 'fork', AREAS.forkWall, FORKS_ON_BENCH, owned(s, 'fork') - FORKS_ON_BENCH);
  if (wallInUse(s, 'glass')) areaObjects(g, f, 'glass', AREAS.glassWall, GLASSES_ON_BENCH, owned(s, 'glass') - GLASSES_ON_BENCH);
  if (revealed(s, 'string')) areaObjects(g, f, 'string', AREAS.harp, 0, owned(s, 'string'));
  if (revealed(s, 'bowl')) areaObjects(g, f, 'bowl', AREAS.bowl, 0, owned(s, 'bowl'));
  if (revealed(s, 'bell')) areaObjects(g, f, 'bell', AREAS.bell, 0, owned(s, 'bell'));
  if (revealed(s, 'pipe')) organ(g, f, owned(s, 'pipe'));
  if (revealed(s, 'bell')) door(g, f.stageProgress);

  bench(g, f);

  // The lamp over the bench.
  g.globalCompositeOperation = 'lighter';
  const lg = g.createRadialGradient(10, -6, 0, 10, -6, 180);
  lg.addColorStop(0, 'rgba(255,214,160,0.09)');
  lg.addColorStop(1, 'rgba(255,214,160,0)');
  g.fillStyle = lg;
  g.fillRect(-190, -190, 380, 380);
  g.globalCompositeOperation = 'source-over';
}

/** Where an object of a voice lands (centre, cm), for the sparkle on arrival. */
export function slotOf(s: GameState, id: VoiceId, i: number, out: [number, number]): [number, number] | null {
  if (id === 'fork' && i < FORKS_ON_BENCH) {
    const cw = (FORK_TRAY.x1 - FORK_TRAY.x0) / FORK_TRAY.cols;
    const ch = (FORK_TRAY.y1 - FORK_TRAY.y0) / FORK_TRAY.rows;
    out[0] = FORK_TRAY.x0 + ((i % FORK_TRAY.cols) + 0.5) * cw;
    out[1] = FORK_TRAY.y0 + (Math.floor(i / FORK_TRAY.cols) + 0.5) * ch;
    return out;
  }
  if (id === 'glass' && i < GLASSES_ON_BENCH) {
    const cw = (GLASS_TRAY.x1 - GLASS_TRAY.x0) / GLASS_TRAY.cols;
    const ch = (GLASS_TRAY.y1 - GLASS_TRAY.y0) / GLASS_TRAY.rows;
    out[0] = GLASS_TRAY.x0 + ((i % GLASS_TRAY.cols) + 0.5) * cw;
    out[1] = GLASS_TRAY.y0 + (Math.floor(i / GLASS_TRAY.cols) + 0.5) * ch;
    return out;
  }
  const areaKey = id === 'fork' ? 'forkWall' : id === 'glass' ? 'glassWall' : id === 'string' ? 'harp' : id === 'pipe' ? 'organ' : id === 'bell' ? 'bell' : id === 'bowl' ? 'bowl' : null;
  if (!areaKey) return null;
  const area = AREAS[areaKey];
  const from = id === 'fork' ? FORKS_ON_BENCH : id === 'glass' ? GLASSES_ON_BENCH : 0;
  const n = Math.min(AREA_CAP, owned(s, id) - from);
  if (n <= 0) return null;
  const cell = CELL[id]!;
  const p = pack(area, cell[0], cell[1], n);
  return cellAt(p, area, Math.min(n - 1, i - from), out);
}
