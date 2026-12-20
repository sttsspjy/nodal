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

export const HARP = make(11, 30, (g) => {
  const body = new Path2D();
  body.moveTo(3.2, 2);
  body.quadraticCurveTo(8.6, 6, 8.2, 26.5);
  body.quadraticCurveTo(5.6, 28.6, 3.0, 26.6);
  body.quadraticCurveTo(2.2, 14, 3.2, 2);
  body.closePath();
  shadow(g, 0.9, 0.8, 1.0, 0.55);
  g.fillStyle = '#000';
  g.fill(body);
  noShadow(g);
  const w = g.createLinearGradient(2, 0, 9, 0);
  w.addColorStop(0, '#5E3A1C');
  w.addColorStop(0.45, '#C58F4E');
  w.addColorStop(0.7, '#9A6532');
  w.addColorStop(1, '#4F3016');
  g.fillStyle = w;
  g.fill(body);
  g.strokeStyle = 'rgba(255,230,190,0.55)';
  g.lineWidth = 0.09;
  for (let i = 0; i < 7; i++) {
    const x = 3.9 + i * 0.6;
    g.beginPath();
    g.moveTo(x, 4 + i * 0.6);
    g.lineTo(x - 0.1, 25.5);
    g.stroke();
  }
  g.beginPath();
  g.arc(3.3, 2.1, 0.9, 0, TAU);
  g.fillStyle = '#E9C88E';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 0.15;
  g.stroke(body);
});

export const BOWL = make(16, 16, (g) => {
  const c = 8;
  g.beginPath();
  g.roundRect(1.2, 1.2, 13.6, 13.6, 2.4);
  g.fillStyle = '#1B2232';
  g.fill();
  shadow(g, 1.2, 0.8, 1.0, 0.6);
  g.beginPath();
  g.arc(c, c, 6, 0, TAU);
  g.fillStyle = '#000';
  g.fill();
  noShadow(g);
  const b = g.createRadialGradient(c - 1.4, c - 1.6, 0.2, c, c, 6);
  b.addColorStop(0, '#E3B874');
  b.addColorStop(0.35, '#8C5E28');
  b.addColorStop(0.78, '#5A3B17');
  b.addColorStop(0.86, '#EBCB8E');
  b.addColorStop(0.95, '#A2733A');
  b.addColorStop(1, '#5B3C18');
  g.beginPath();
  g.arc(c, c, 6, 0, TAU);
  g.fillStyle = b;
  g.fill();
  g.beginPath();
  g.arc(c, c, 5.3, Math.PI * 1.05, Math.PI * 1.5);
  g.strokeStyle = 'rgba(255,240,210,0.7)';
  g.lineWidth = 0.3;
  g.lineCap = 'round';
  g.stroke();
});

export const BELL = make(26, 26, (g) => {
  const c = 13;
  shadow(g, 1.8, 1.4, 1.8, 0.6);
  g.beginPath();
  g.arc(c, c, 11, 0, TAU);
  g.fillStyle = '#000';
  g.fill();
  noShadow(g);
  const b = g.createRadialGradient(c - 3, c - 3.4, 0.5, c, c, 11);
  b.addColorStop(0, '#F2D39A');
  b.addColorStop(0.3, '#B8813F');
  b.addColorStop(0.7, '#6E4A1F');
  b.addColorStop(0.92, '#D7A660');
  b.addColorStop(1, '#5B3D17');
  g.beginPath();
  g.arc(c, c, 11, 0, TAU);
  g.fillStyle = b;
  g.fill();
  for (const rr of [4.2, 6.8]) {
    g.beginPath();
    g.arc(c, c, rr, 0, TAU);
    g.strokeStyle = 'rgba(40,24,8,0.35)';
    g.lineWidth = 0.25;
    g.stroke();
  }
  g.beginPath();
  g.roundRect(c - 1.6, c - 0.9, 3.2, 1.8, 0.8);
  g.fillStyle = '#3A2610';
  g.fill();
  g.beginPath();
  g.arc(c, c, 9.6, Math.PI * 1.05, Math.PI * 1.45);
  g.strokeStyle = 'rgba(255,244,220,0.65)';
  g.lineWidth = 0.45;
  g.lineCap = 'round';
  g.stroke();
});

/** An organ pipe seen from above: a polished tin ring with its dark mouth. */
export const PIPE = make(9, 9, (g) => {
  const c = 4.5;
  const d = 3.8;
  g.beginPath();
  g.arc(c + 0.7, c + 1.0, d, 0, TAU);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fill();
  const gr = g.createRadialGradient(c - d * 0.3, c - d * 0.3, 0, c, c, d);
  gr.addColorStop(0, '#F1F4F9');
  gr.addColorStop(0.6, '#A3ADBD');
  gr.addColorStop(1, '#5A6474');
  g.beginPath();
  g.arc(c, c, d, 0, TAU);
  g.fillStyle = gr;
  g.fill();
  g.beginPath();
  g.arc(c, c, d * 0.55, 0, TAU);
  g.fillStyle = 'rgba(12,16,24,0.78)';
  g.fill();
  g.beginPath();
  g.arc(c, c, d, Math.PI * 1.1, Math.PI * 1.5);
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 0.4;
  g.stroke();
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
