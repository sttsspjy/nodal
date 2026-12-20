// The workshop's objects, seen from above with the lamp at the upper left. Each is drawn once
// into an offscreen canvas per level of detail (pixels per centimetre) and then stamped with
// drawImage, so a room with a thousand forks costs a thousand blits, not a thousand paths.

import { TAU } from './math';

type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export interface Sprite {
  /** Size in centimetres. */
  w: number;
  h: number;
  levels: (HTMLCanvasElement | OffscreenCanvas | null)[];
  paint: Paint;
}

/** Pixels per centimetre of each level, largest first. */
const LEVELS = [16, 6, 2.5, 1];

function canvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function make(w: number, h: number, paint: Paint): Sprite {
  return { w, h, levels: LEVELS.map(() => null), paint };
}

/** The canvas of a sprite for a scale of `pxPerCm` device pixels per centimetre. */
export function level(sp: Sprite, pxPerCm: number): HTMLCanvasElement | OffscreenCanvas {
  let k = 0;
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (LEVELS[i] >= pxPerCm * 0.9) {
      k = i;
      break;
    }
  }
  let c = sp.levels[k];
  if (!c) {
    const px = LEVELS[k];
    c = canvas(Math.max(2, Math.ceil(sp.w * px)), Math.max(2, Math.ceil(sp.h * px)));
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.scale(px, px);
    sp.paint(g, sp.w, sp.h);
    sp.levels[k] = c;
  }
  return c;
}

// ---------------------------------------------------------------- materials

function steel(g: CanvasRenderingContext2D, x0: number, x1: number): CanvasGradient {
  const s = g.createLinearGradient(x0, 0, x1, 0);
  s.addColorStop(0, '#5B6679');
  s.addColorStop(0.35, '#E8EEF7');
  s.addColorStop(0.6, '#9AA5B8');
  s.addColorStop(1, '#465062');
  return s;
}
function shadow(g: CanvasRenderingContext2D, blur: number, dx: number, dy: number, a: number): void {
  // shadowBlur is in device pixels and ignores the transform: scale it by the current scale.
  const m = g.getTransform();
  g.shadowColor = `rgba(0,0,0,${a})`;
  g.shadowBlur = blur * m.a;
  g.shadowOffsetX = dx * m.a;
  g.shadowOffsetY = dy * m.d;
}
function noShadow(g: CanvasRenderingContext2D): void {
  g.shadowColor = 'transparent';
  g.shadowBlur = 0;
  g.shadowOffsetX = 0;
  g.shadowOffsetY = 0;
}

// ---------------------------------------------------------------- objects

export const FORK = make(6, 17, (g) => {
  const tines = new Path2D();
  tines.roundRect(1.55, 1.2, 0.75, 8.6, 0.37);
  tines.roundRect(3.7, 1.2, 0.75, 8.6, 0.37);
  const u = new Path2D();
  u.arc(3, 9.6, 1.45, 0, Math.PI);
  u.arc(3, 9.6, 0.7, Math.PI, 0, true);
  u.closePath();
  const stem = new Path2D();
  stem.roundRect(2.6, 10.6, 0.8, 4.4, 0.3);
  stem.arc(3, 15.3, 0.55, 0, TAU);
  shadow(g, 0.5, 0.45, 0.6, 0.55);
  g.fillStyle = '#000';
  g.fill(tines);
  g.fill(u);
  g.fill(stem);
  noShadow(g);
  g.fillStyle = steel(g, 1.5, 4.5);
  g.fill(tines);
  g.fill(u);
  g.fill(stem);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 0.12;
  g.stroke(tines);
});

export const GLASS = make(10, 10, (g) => {
  const c = 5;
  const r = 3.7;
  shadow(g, 1.1, 0.8, 1.0, 0.4);
  g.beginPath();
  g.arc(c, c, r * 0.9, 0, TAU);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fill();
  noShadow(g);
  const b = g.createRadialGradient(c - 1.2, c - 1.2, 0.2, c, c, r);
  b.addColorStop(0, 'rgba(230,240,255,0.16)');
  b.addColorStop(0.75, 'rgba(200,220,250,0.07)');
  b.addColorStop(1, 'rgba(235,244,255,0.28)');
  g.beginPath();
  g.arc(c, c, r, 0, TAU);
  g.fillStyle = b;
  g.fill();
  const w = g.createRadialGradient(c + 0.4, c + 0.5, 0.2, c + 0.3, c + 0.4, 2.5);
  w.addColorStop(0, 'rgba(157,192,242,0.30)');
  w.addColorStop(1, 'rgba(157,192,242,0.12)');
  g.beginPath();
  g.arc(c + 0.3, c + 0.4, 2.5, 0, TAU);
  g.fillStyle = w;
  g.fill();
  g.strokeStyle = 'rgba(220,235,255,0.30)';
  g.lineWidth = 0.14;
  g.stroke();
  g.beginPath();
  g.arc(c, c, r - 0.7, Math.PI * 0.05, Math.PI * 0.55);
  g.strokeStyle = 'rgba(255,248,230,0.45)';
  g.lineWidth = 0.5;
  g.lineCap = 'round';
  g.stroke();
  g.beginPath();
  g.arc(c, c, r, 0, TAU);
  g.strokeStyle = 'rgba(244,248,255,0.9)';
  g.lineWidth = 0.22;
  g.stroke();
  g.beginPath();
  g.arc(c, c, r - 0.9, Math.PI * 1.1, Math.PI * 1.4);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 0.38;
  g.stroke();
  g.beginPath();
  g.arc(c - 1.6, c - 1.5, 0.28, 0, TAU);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fill();
});

// The bigger instruments stand upright, seen from the front, so each reads by its outline even
// at a few pixels: a harp's triangle of frame and strings, a bell's flared shoulder, a singing
// bowl's wide low rim, an organ pipe's tall body with its mouth.

function bronze(g: CanvasRenderingContext2D, x0: number, x1: number): CanvasGradient {
  const b = g.createLinearGradient(x0, 0, x1, 0);
  b.addColorStop(0, '#4A3012');
  b.addColorStop(0.18, '#8A5D27');
  b.addColorStop(0.36, '#EBC88A');
  b.addColorStop(0.5, '#B9853E');
  b.addColorStop(0.8, '#6E4A1F');
  b.addColorStop(1, '#3E2810');
  return b;
}

/** A concert harp from the front: column, curved neck, slanted soundboard, strings between. */
export const HARP = make(16, 28, (g) => {
  // The frame: column on the left, neck across the top, soundboard down the diagonal.
  const column = new Path2D();
  column.moveTo(1.6, 4.4);
  column.lineTo(3.4, 4.4);
  column.lineTo(3.3, 25.6);
  column.lineTo(1.7, 25.6);
  column.closePath();
  const neck = new Path2D();
  neck.moveTo(1.4, 4.6);
  neck.bezierCurveTo(4.2, 0.6, 8.6, 4.6, 11.4, 3.2);
  neck.bezierCurveTo(13.4, 2.2, 15.0, 3.0, 15.0, 5.4);
  neck.bezierCurveTo(15.0, 7.0, 13.6, 7.6, 12.6, 7.0);
  neck.bezierCurveTo(9.6, 5.8, 6.6, 7.6, 3.4, 6.6);
  neck.closePath();
  const board = new Path2D();
  board.moveTo(13.0, 6.2);
  board.lineTo(15.0, 6.8);
  board.lineTo(6.6, 26.4);
  board.lineTo(3.2, 26.0);
  board.closePath();
  const foot = new Path2D();
  foot.roundRect(0.8, 25.2, 7.4, 2.2, 0.9);
  const crown = new Path2D();
  crown.arc(2.5, 4.0, 1.25, 0, TAU);

  shadow(g, 0.9, 0.7, 0.9, 0.6);
  g.fillStyle = '#000';
  for (const p of [column, neck, board, foot]) g.fill(p);
  noShadow(g);

  // Strings: between the neck and the soundboard (clipped to the open triangle).
  const open = new Path2D();
  open.moveTo(3.4, 6.4);
  open.bezierCurveTo(6.6, 7.4, 9.6, 5.6, 13.2, 6.6);
  open.lineTo(4.4, 26.0);
  open.lineTo(3.4, 26.0);
  open.closePath();
  g.save();
  g.clip(open);
  for (let i = 0; i < 9; i++) {
    const x = 4.1 + i * 1.08;
    g.fillStyle = i % 3 === 0 ? 'rgba(214,120,96,0.85)' : 'rgba(246,236,214,0.85)';
    g.fillRect(x, 3, 0.16, 24);
  }
  g.restore();

  const wood = g.createLinearGradient(0, 0, 16, 28);
  wood.addColorStop(0, '#E2B06A');
  wood.addColorStop(0.45, '#B67B3C');
  wood.addColorStop(1, '#6B4219');
  g.fillStyle = wood;
  g.fill(board);
  g.fill(neck);
  const col = g.createLinearGradient(1.6, 0, 3.4, 0);
  col.addColorStop(0, '#8A5A28');
  col.addColorStop(0.45, '#F0CD8C');
  col.addColorStop(1, '#7A4E22');
  g.fillStyle = col;
  g.fill(column);
  g.fillStyle = '#5A3818';
  g.fill(foot);
  g.fillStyle = '#F2D59C';
  g.fill(crown);
  g.strokeStyle = 'rgba(255,236,200,0.55)';
  g.lineWidth = 0.18;
  g.stroke(neck);
  g.beginPath();
  g.moveTo(13.6, 7.0);
  g.lineTo(5.0, 26.0);
  g.strokeStyle = 'rgba(255,230,190,0.45)';
  g.lineWidth = 0.2;
  g.stroke();
});

/** A singing bowl, seen a little from above: a wide, low bronze bowl on a small cushion. */
export const BOWL = make(20, 15, (g) => {
  const cx = 10;
  const rimY = 5.2;
  const rx = 8.6;
  const ry = 2.5;
  // cushion
  g.beginPath();
  g.ellipse(cx, 12.6, 7.6, 1.9, 0, 0, TAU);
  g.fillStyle = '#2B3448';
  g.fill();
  g.beginPath();
  g.ellipse(cx, 12.2, 7.0, 1.4, 0, Math.PI, TAU);
  g.strokeStyle = 'rgba(255,255,255,0.10)';
  g.lineWidth = 0.25;
  g.stroke();
  const body = new Path2D();
  body.moveTo(cx - rx, rimY);
  body.bezierCurveTo(cx - rx + 0.2, 10.6, cx - 4.2, 12.4, cx, 12.4);
  body.bezierCurveTo(cx + 4.2, 12.4, cx + rx - 0.2, 10.6, cx + rx, rimY);
  body.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI, true);
  body.closePath();
  shadow(g, 1.0, 0.6, 0.9, 0.55);
  g.fillStyle = '#000';
  g.fill(body);
  noShadow(g);
  g.fillStyle = bronze(g, cx - rx, cx + rx);
  g.fill(body);
  // inside of the bowl: dark at the back, lit at the front lip
  const inner = g.createLinearGradient(0, rimY - ry, 0, rimY + ry);
  inner.addColorStop(0, '#2A1A08');
  inner.addColorStop(0.6, '#6A4519');
  inner.addColorStop(1, '#C8964F');
  g.beginPath();
  g.ellipse(cx, rimY, rx - 0.7, ry - 0.5, 0, 0, TAU);
  g.fillStyle = inner;
  g.fill();
  // rim
  g.beginPath();
  g.ellipse(cx, rimY, rx, ry, 0, 0, TAU);
  g.strokeStyle = 'rgba(255,232,186,0.85)';
  g.lineWidth = 0.32;
  g.stroke();
  // a band round the body, and a glint
  g.beginPath();
  g.ellipse(cx, 8.4, rx - 0.9, 2.1, 0, 0.15, Math.PI - 0.15);
  g.strokeStyle = 'rgba(40,24,8,0.4)';
  g.lineWidth = 0.22;
  g.stroke();
  g.beginPath();
  g.ellipse(cx - 3.4, 8.6, 0.9, 1.9, -0.25, 0, TAU);
  g.fillStyle = 'rgba(255,244,220,0.35)';
  g.fill();
});

/** A church bell from the front: crown, shoulder, waist flaring to a heavy lip, clapper below. */
export const BELL = make(24, 27, (g) => {
  const body = new Path2D();
  body.moveTo(7.6, 6.2);
  body.bezierCurveTo(7.6, 3.8, 9.6, 3.2, 12, 3.2);
  body.bezierCurveTo(14.4, 3.2, 16.4, 3.8, 16.4, 6.2);
  body.bezierCurveTo(16.4, 12.8, 17.6, 17.4, 21.8, 20.8);
  body.bezierCurveTo(23.0, 21.8, 22.8, 23.0, 21.2, 23.3);
  body.bezierCurveTo(15.0, 24.5, 9.0, 24.5, 2.8, 23.3);
  body.bezierCurveTo(1.2, 23.0, 1.0, 21.8, 2.2, 20.8);
  body.bezierCurveTo(6.4, 17.4, 7.6, 12.8, 7.6, 6.2);
  body.closePath();
  const crown = new Path2D();
  crown.roundRect(10.2, 0.8, 3.6, 3.0, 1.2);
  // clapper
  g.beginPath();
  g.arc(12, 24.6, 1.35, 0, TAU);
  g.fillStyle = '#2E1E0C';
  g.fill();
  shadow(g, 1.4, 1.0, 1.4, 0.6);
  g.fillStyle = '#000';
  g.fill(body);
  g.fill(crown);
  noShadow(g);
  g.fillStyle = '#5A3C18';
  g.fill(crown);
  g.fillStyle = bronze(g, 1.4, 22.6);
  g.fill(body);
  // sound bow: the thick band above the lip, and the lip's edge
  g.save();
  g.clip(body);
  g.beginPath();
  g.moveTo(1, 19.6);
  g.bezierCurveTo(8, 21.0, 16, 21.0, 23, 19.6);
  g.strokeStyle = 'rgba(40,22,6,0.45)';
  g.lineWidth = 0.35;
  g.stroke();
  g.beginPath();
  g.moveTo(1, 21.2);
  g.bezierCurveTo(8, 22.6, 16, 22.6, 23, 21.2);
  g.strokeStyle = 'rgba(255,232,186,0.55)';
  g.lineWidth = 0.3;
  g.stroke();
  g.beginPath();
  g.moveTo(5.6, 8.2);
  g.bezierCurveTo(9.6, 9.0, 14.4, 9.0, 18.4, 8.2);
  g.strokeStyle = 'rgba(40,22,6,0.35)';
  g.lineWidth = 0.25;
  g.stroke();
  g.restore();
  // highlight down the left of the waist
  g.beginPath();
  g.moveTo(9.3, 5.6);
  g.bezierCurveTo(9.2, 12, 8.2, 16.6, 5.2, 20.2);
  g.strokeStyle = 'rgba(255,246,222,0.6)';
  g.lineWidth = 0.5;
  g.lineCap = 'round';
  g.stroke();
});

/** An organ pipe from the front: a tall tin body with its mouth, on a conical foot. */
export const PIPE = make(5, 30, (g) => {
  const body = new Path2D();
  body.rect(0.7, 0.8, 3.6, 21.4);
  const foot = new Path2D();
  foot.moveTo(0.7, 22.2);
  foot.lineTo(4.3, 22.2);
  foot.lineTo(2.9, 29.6);
  foot.lineTo(2.1, 29.6);
  foot.closePath();
  shadow(g, 0.6, 0.5, 0.6, 0.55);
  g.fillStyle = '#000';
  g.fill(body);
  g.fill(foot);
  noShadow(g);
  const tin = g.createLinearGradient(0.7, 0, 4.3, 0);
  tin.addColorStop(0, '#4A5466');
  tin.addColorStop(0.32, '#F2F5FA');
  tin.addColorStop(0.55, '#A9B3C4');
  tin.addColorStop(1, '#3C4555');
  g.fillStyle = tin;
  g.fill(body);
  g.fill(foot);
  // the mouth: a dark slot under an arched upper lip
  g.beginPath();
  g.moveTo(1.3, 22.0);
  g.lineTo(1.3, 20.2);
  g.quadraticCurveTo(2.5, 19.1, 3.7, 20.2);
  g.lineTo(3.7, 22.0);
  g.closePath();
  g.fillStyle = '#10151F';
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillRect(0.7, 0.8, 3.6, 0.35);
});

/** The organ's console: two keyboards in a wooden desk, stop knobs either side. */
export const CONSOLE = make(76, 16, (g) => {
  const desk = new Path2D();
  desk.roundRect(0.5, 0.5, 75, 15, 1.6);
  shadow(g, 2.2, 0, 1.6, 0.6);
  g.fillStyle = '#000';
  g.fill(desk);
  noShadow(g);
  const wood = g.createLinearGradient(0, 0, 0, 16);
  wood.addColorStop(0, '#5A3A1E');
  wood.addColorStop(1, '#2E1D0E');
  g.fillStyle = wood;
  g.fill(desk);
  g.strokeStyle = 'rgba(255,220,170,0.18)';
  g.lineWidth = 0.3;
  g.stroke(desk);
  for (const [y, h] of [[3.2, 4.6], [8.6, 5.0]] as const) {
    g.fillStyle = '#EDE8DD';
    g.fillRect(9, y, 58, h);
    g.fillStyle = '#16181D';
    for (let k = 0; k < 29; k++) {
      if (k % 7 === 2 || k % 7 === 6) continue;
      g.fillRect(9 + k * 2 + 1.4, y, 1.1, h * 0.6);
    }
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(9, y + h - 0.4, 58, 0.4);
  }
  for (const x of [3, 5.6, 70.4, 73]) {
    for (const y of [4, 7.5, 11]) {
      g.beginPath();
      g.arc(x, y, 0.9, 0, TAU);
      g.fillStyle = (x + y) % 2 > 1 ? '#E9E2D2' : '#C9A46A';
      g.fill();
    }
  }
});

/** A soft round light, white: tinted by the caller with globalCompositeOperation or filters. */
export function glowDot(rgb: string, size = 64): HTMLCanvasElement | OffscreenCanvas {
  const c = canvas(size, size);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const h = size / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(0.18, `rgba(${rgb},0.45)`);
  gr.addColorStop(0.5, `rgba(${rgb},0.08)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}

/** A soft wedge of light pointing right from the left-middle (corona streamers, pulsar beams). */
export function beam(rgb: string, w = 128, h = 16): HTMLCanvasElement | OffscreenCanvas {
  const c = canvas(w, h);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, `rgba(${rgb},0.9)`);
  gr.addColorStop(0.35, `rgba(${rgb},0.35)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(0, h * 0.2);
  g.lineTo(w, h * 0.5 - 0.5);
  g.lineTo(w, h * 0.5 + 0.5);
  g.lineTo(0, h * 0.8);
  g.closePath();
  g.fill();
  return c;
}
