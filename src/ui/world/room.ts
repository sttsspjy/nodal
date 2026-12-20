// Stage 1: the workshop, seen from above at night. The plate sits on a bench under a lamp; the
// forks and glasses stand in trays beside it; each new instrument gets its own corner of the
// room. Drawn in centimetres (the caller sets the transform); every object is a sprite stamp.

import type { GameState, VoiceId } from '../../game';
import {
  AREAS, BENCH, FORK_TRAY, GLASS_TRAY, FORKS_ON_BENCH, GLASSES_ON_BENCH, PLATE, ROOM,
  owned, revealed, inArea, areaLayout, areaCell, contentRect, type Rect,
} from './layout';
import { FORK, GLASS, HARP, BOWL, BELL, PIPE, CONSOLE, level, type Sprite } from './sprites';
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
  for (const wx of [-200, 0, 200]) {
    const gr = g.createLinearGradient(0, ROOM.y0, 0, ROOM.y0 + 190);
    gr.addColorStop(0, 'rgba(157,192,242,0.07)');
    gr.addColorStop(1, 'rgba(157,192,242,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(wx - 42, ROOM.y0);
    g.lineTo(wx + 42, ROOM.y0);
    g.lineTo(wx + 92, ROOM.y0 + 190);
    g.lineTo(wx - 8, ROOM.y0 + 190);
    g.fill();
  }
  // The lamp over the bench lights the middle of the room.
  const pool = g.createRadialGradient(0, 0, 30, 0, 0, 380);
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
  for (const wx of [-200, 0, 200]) {
    g.fillStyle = 'rgba(157,192,242,0.12)';
    g.fillRect(wx - 42, ROOM.y0 - 8, 84, 3);
  }
}

/**
 * A rug (or rack) under an instrument's objects, sized to what is there, with a lamp that
 * brightens at each milestone.
 */
function station(g: CanvasRenderingContext2D, box: Rect, ms: number, ppc: number, flash: number): void {
  const pad = 6;
  const x0 = box.x0 - pad;
  const y0 = box.y0 - pad;
  const w = box.x1 - box.x0 + pad * 2;
  const h = box.y1 - box.y0 + pad * 2;
  g.beginPath();
  g.roundRect(x0, y0, w, h, 8);
  g.fillStyle = 'rgba(22,30,46,0.86)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1 / ppc;
  g.stroke();
  const mx = x0 + w / 2;
  const my = y0 + h / 2;
  const rr = Math.max(w, h) * 0.8;
  const a = Math.min(0.22, 0.035 + 0.035 * ms) + 0.25 * flash;
  const gl = g.createRadialGradient(mx, my, 0, mx, my, rr);
  gl.addColorStop(0, `rgba(255,214,150,${a})`);
  gl.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = gl;
  g.fillRect(mx - rr, my - rr, rr * 2, rr * 2);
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

const SPRITE: Partial<Record<VoiceId, Sprite>> = { fork: FORK, glass: GLASS, string: HARP, bowl: BOWL, bell: BELL, pipe: PIPE };

/** Each object's size in its cell (fraction of the cell it fills at scale 1). */
const SCALE: Partial<Record<VoiceId, number>> = { fork: 1.05, glass: 1.0, string: 0.92, bowl: 0.9, bell: 0.88, pipe: 1.0 };

function areaObjects(g: CanvasRenderingContext2D, f: RoomFrame, id: VoiceId, from: number, n: number): void {
  const l = areaLayout(id, n);
  if (!l) return;
  const sp = SPRITE[id]!;
  const base = (SCALE[id] ?? 1) * l.s;
  for (let i = 0; i < l.n; i++) {
    areaCell(l, i, tmp);
    const s = base * landing(f.arrivals, id, from + i, f.now);
    put(g, sp, f.ppc, tmp[0], tmp[1], s, 0);
  }
}

/** The organ: a case of pipes sized to what is in it, the console under it facing the bench. */
function organ(g: CanvasRenderingContext2D, f: RoomFrame, n: number): void {
  const l = areaLayout('pipe', n);
  if (!l) return;
  const ar = AREAS.organ;
  const box = l.box;
  const caseR: Rect = { x0: Math.min(box.x0, -38) - 4, x1: Math.max(box.x1, 38) + 4, y0: box.y0 - 4, y1: ar.y1 - 15 };
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 14 * f.ppc;
  g.shadowOffsetY = 5 * f.ppc;
  g.beginPath();
  g.roundRect(caseR.x0, caseR.y0, caseR.x1 - caseR.x0, caseR.y1 - caseR.y0, 3);
  g.fillStyle = '#2B1D12';
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,220,170,0.14)';
  g.lineWidth = Math.max(0.4, 1 / f.ppc);
  g.stroke();
  // A windchest under each rank of pipes.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let r = 0; r < l.rows; r++) g.fillRect(caseR.x0 + 2, box.y0 + (r + 1) * l.ch - 1.2, caseR.x1 - caseR.x0 - 4, 1.4);
  // Pipes stand on their windchest: tall in the middle of each rank, shorter towards the ends.
  const mid = (box.x0 + box.x1) / 2;
  const half = Math.max(1, (box.x1 - box.x0) / 2);
  for (let i = 0; i < l.n; i++) {
    areaCell(l, i, tmp);
    const k = 1 - 0.38 * Math.min(1, Math.abs(tmp[0] - mid) / half);
    const s = l.s * k * landing(f.arrivals, 'pipe', i, f.now);
    const bottom = tmp[1] + l.ch / 2 - 1.2;
    put(g, PIPE, f.ppc, tmp[0], bottom - (PIPE.h * s) / 2, s, 0);
  }
  put(g, CONSOLE, f.ppc, 0, ar.y1 - 8, 1, 0);
}

function door(g: CanvasRenderingContext2D, p: number): void {
  const ar = AREAS.door;
  const dx = (ar.x0 + ar.x1) / 2;
  const gr = g.createLinearGradient(0, ROOM.y1, 0, ROOM.y1 - 100);
  gr.addColorStop(0, `rgba(95,201,185,${0.1 + 0.2 * p})`);
  gr.addColorStop(1, 'rgba(95,201,185,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(dx - 34, ROOM.y1);
  g.lineTo(dx + 34, ROOM.y1);
  g.lineTo(dx + 70, ROOM.y1 - 100);
  g.lineTo(dx - 70, ROOM.y1 - 100);
  g.fill();
  g.fillStyle = `rgba(150,235,220,${0.45 + 0.4 * p})`;
  g.fillRect(dx - 34, ROOM.y1 - 2, 68, 5);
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
      g.roundRect(FORK_TRAY.x0 + cx * fcw + fcw / 2 - 2.2, FORK_TRAY.y0 + cy * fch + fch / 2 - 9, 4.4, 18, 1.8);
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
    put(g, GLASS, ppc, GLASS_TRAY.x0 + (cx + 0.5) * gcw, GLASS_TRAY.y0 + (cy + 0.5) * gch, 1.04 * landing(f.arrivals, 'glass', i, f.now));
  }
  // The bow lies along the front edge.
  g.save();
  g.translate(-50, 56);
  g.rotate(-0.03);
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

  // Corners of the room: a corner appears with its first object, its rug sized to what is there.
  const ms = (id: VoiceId) => milestonesReached(owned(s, id));
  const fl = (id: VoiceId) => clamp(f.flash[id] ?? 0, 0, 1);
  for (const id of ['string', 'bowl', 'bell', 'fork', 'glass'] as VoiceId[]) {
    const box = contentRect(s, id);
    if (box) station(g, box, ms(id), ppc, fl(id));
  }
  if (inArea(s, 'fork') > 0) areaObjects(g, f, 'fork', FORKS_ON_BENCH, inArea(s, 'fork'));
  if (inArea(s, 'glass') > 0) areaObjects(g, f, 'glass', GLASSES_ON_BENCH, inArea(s, 'glass'));
  areaObjects(g, f, 'string', 0, owned(s, 'string'));
  areaObjects(g, f, 'bowl', 0, owned(s, 'bowl'));
  areaObjects(g, f, 'bell', 0, owned(s, 'bell'));
  if (owned(s, 'pipe') > 0) {
    organ(g, f, owned(s, 'pipe'));
    // The organ's lamp brightens with its milestones too.
    const box = contentRect(s, 'pipe');
    if (box && (ms('pipe') > 0 || fl('pipe') > 0)) {
      const mx = (box.x0 + box.x1) / 2;
      const my = (box.y0 + box.y1) / 2;
      const rr = Math.max(box.x1 - box.x0, box.y1 - box.y0) * 0.8;
      const a = Math.min(0.18, 0.03 * ms('pipe')) + 0.25 * fl('pipe');
      const gl = g.createRadialGradient(mx, my, 0, mx, my, rr);
      gl.addColorStop(0, `rgba(255,214,150,${a})`);
      gl.addColorStop(1, 'rgba(255,214,150,0)');
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = gl;
      g.fillRect(mx - rr, my - rr, rr * 2, rr * 2);
      g.globalCompositeOperation = 'source-over';
    }
  }
  if (owned(s, 'bell') > 0) door(g, f.stageProgress);

  bench(g, f);

  // The lamp over the bench.
  g.globalCompositeOperation = 'lighter';
  const lg = g.createRadialGradient(8, -6, 0, 8, -6, 160);
  lg.addColorStop(0, 'rgba(255,214,160,0.09)');
  lg.addColorStop(1, 'rgba(255,214,160,0)');
  g.fillStyle = lg;
  g.fillRect(-170, -170, 340, 340);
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
  const from = id === 'fork' ? FORKS_ON_BENCH : id === 'glass' ? GLASSES_ON_BENCH : 0;
  const l = areaLayout(id, inArea(s, id));
  if (!l) return null;
  return areaCell(l, Math.max(0, Math.min(l.n - 1, i - from)), out);
}
