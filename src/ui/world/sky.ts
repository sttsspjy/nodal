// Stage 3: space. The plate is the Sun (a sphere); the Earth goes round it; every workshop and
// Earth instrument you own is a light in the disc around it (drawn by the lights layer), and
// the deeper you go the wider the disc grows, until it reads as a galaxy. Each Sun you own adds
// a streamer to the corona; pulsars sweep their beams; the black hole waits at depth 57.

import type { GameState } from '../../game';
import { SUN_R, owned, revealed, skyDiscRadius } from './layout';
import { TAU, hash, pop, smooth, rng } from './math';
import { beam, glowDot } from './sprites';
import { smallEarth } from './earth';

export interface SkyFrame {
  s: GameState;
  /** World units per CSS pixel. */
  px: number;
  now: number;
  bornSun: Float64Array | null;
  bornPulsar: Float64Array | null;
}

let streamer: ReturnType<typeof beam> | null = null;
let pulsarBeam: ReturnType<typeof beam> | null = null;
let star: ReturnType<typeof glowDot> | null = null;
let band: HTMLCanvasElement | null = null;

/** The Milky Way: a soft band of dust and light, built once. */
export function milkyWay(): HTMLCanvasElement {
  if (band) return band;
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 560;
  const g = c.getContext('2d')!;
  const r = rng(31);
  g.translate(450, 280);
  g.rotate(-0.42);
  for (let i = 0; i < 2200; i++) {
    const x = (r() - 0.5) * 1100;
    const y = (r() + r() + r() - 1.5) * 80;
    const s = r() * 30 + 4;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    const a = 0.04 * r();
    gr.addColorStop(0, `rgba(200,214,240,${a})`);
    gr.addColorStop(1, 'rgba(200,214,240,0)');
    g.fillStyle = gr;
    g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < 900; i++) {
    const x = (r() - 0.5) * 1100;
    const y = (r() + r() - 1) * 56;
    g.fillStyle = `rgba(6,8,14,${0.16 * r()})`;
    g.fillRect(x, y, 14 * r(), 3 * r());
  }
  band = c;
  return c;
}

/** Where the black hole sits (world units), relative to the disc. */
export function blackHoleAt(s: GameState): [number, number] {
  const R = skyDiscRadius(s);
  return [R * 0.78, -R * 0.42];
}

/** Earth's orbit radius around the Sun. */
export const EARTH_ORBIT = SUN_R * 1.9 + 40;

export function earthPos(time: number): [number, number] {
  const a = -0.9 + time * 0.03;
  return [Math.cos(a) * EARTH_ORBIT, Math.sin(a) * EARTH_ORBIT * 0.42];
}

export function drawSkyStatic(g: CanvasRenderingContext2D, f: SkyFrame): void {
  const Rs = SUN_R;
  // The corona's glow.
  const co = g.createRadialGradient(0, 0, Rs * 0.9, 0, 0, Rs * 2.4);
  co.addColorStop(0, 'rgba(255,170,90,0.30)');
  co.addColorStop(0.35, 'rgba(255,150,70,0.08)');
  co.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = co;
  g.beginPath();
  g.arc(0, 0, Rs * 2.4, 0, TAU);
  g.fill();
  // Earth's orbit, seen at the same tilt as the disc.
  g.beginPath();
  g.ellipse(0, 0, EARTH_ORBIT, EARTH_ORBIT * 0.42, 0, 0, TAU);
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.lineWidth = f.px;
  g.stroke();
  // The black hole: a marked place until it is yours.
  if (!revealed(f.s, 'perseus')) {
    const [bx, by] = blackHoleAt(f.s);
    g.save();
    g.setLineDash([4 * f.px, 6 * f.px]);
    g.beginPath();
    g.arc(bx, by, 26 * f.px, 0, TAU);
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    g.lineWidth = 1.2 * f.px;
    g.stroke();
    g.restore();
  }
}

export function drawSkyMoving(g: CanvasRenderingContext2D, f: SkyFrame, time: number): void {
  const Rs = SUN_R;
  const px = f.px;
  streamer ??= beam('255,196,130');
  pulsarBeam ??= beam('214,226,245', 128, 12);
  star ??= glowDot('235,244,255');
  // One streamer in the corona per Sun you own.
  const nsun = Math.min(180, owned(f.s, 'sun'));
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < nsun; i++) {
    const a = i * 2.399963 + 0.3;
    const age = f.bornSun && i < f.bornSun.length ? (f.now - f.bornSun[i]) / 1.0 : 9;
    const s = pop(age);
    const L = (16 + 60 * hash(i * 5) * hash(i * 7 + 1)) * s * (1 + 0.12 * Math.sin(time * 0.9 + i));
    const w = 6 + 4 * hash(i);
    g.save();
    g.translate(Math.cos(a) * Rs * 0.97, Math.sin(a) * Rs * 0.97);
    g.rotate(a);
    g.globalAlpha = 0.55 + (age < 1 ? 0.45 * (1 - age) : 0);
    g.drawImage(streamer as CanvasImageSource, 0, -w / 2, L, w);
    g.restore();
  }
  g.globalAlpha = 1;
  // Pulsars far out in the disc, sweeping their beams.
  const np = Math.min(48, owned(f.s, 'pulsar'));
  const R = skyDiscRadius(f.s);
  for (let i = 0; i < np; i++) {
    const a = hash(i * 3 + 1) * TAU;
    const d = 0.55 + 0.4 * hash(i * 3 + 2);
    const x = Math.cos(a) * R * d;
    const y = Math.sin(a) * R * d * 0.42;
    const age = f.bornPulsar && i < f.bornPulsar.length ? (f.now - f.bornPulsar[i]) / 1.0 : 9;
    const s = pop(age);
    // The first two dozen sweep a beam; the rest are bright points (a sky full of beams is noise).
    if (i < 24) {
      const ba = time * (1.2 + hash(i) * 1.5) + i;
      const L = (np > 12 ? 40 : 56) * px * s;
      const bw = 6 * px;
      g.globalAlpha = 0.5 + (age < 1 ? 0.5 * (1 - age) : 0);
      g.save();
      g.translate(x, y);
      g.rotate(ba);
      g.drawImage(pulsarBeam as CanvasImageSource, 0, -bw / 2, L, bw);
      g.rotate(Math.PI);
      g.drawImage(pulsarBeam as CanvasImageSource, 0, -bw / 2, L, bw);
      g.restore();
      g.globalAlpha = 1;
    }
    const ds = 7 * px * (1 + (age < 1 ? 1.5 * (1 - age) : 0));
    g.drawImage(star as CanvasImageSource, x - ds, y - ds, ds * 2, ds * 2);
  }
  g.globalCompositeOperation = 'source-over';
  // The black hole, once it is yours: an accretion ring around a dark heart.
  if (revealed(f.s, 'perseus')) {
    const [bx, by] = blackHoleAt(f.s);
    const k = 1 + Math.min(1, owned(f.s, 'perseus') / 10) * 0.4;
    g.save();
    g.translate(bx, by);
    g.scale(k * px, k * px);
    const lg = g.createRadialGradient(0, 0, 12, 0, 0, 54);
    lg.addColorStop(0, 'rgba(255,196,136,0.22)');
    lg.addColorStop(1, 'rgba(255,196,136,0)');
    g.fillStyle = lg;
    g.beginPath();
    g.arc(0, 0, 54, 0, TAU);
    g.fill();
    // The accretion disc: its far half behind the hole, its near half in front, and the far
    // side bent over the top by the hole's gravity.
    const tilt = -0.18;
    const shimmer = 0.85 + 0.15 * Math.sin(time * 1.7);
    const disc = (from: number, to: number) => {
      for (const [w, a] of [[7, 0.14], [3, 0.42], [1.1, 0.95]] as const) {
        g.beginPath();
        g.ellipse(0, 0, 40, 8, tilt, from, to);
        g.strokeStyle = `rgba(255,214,160,${a * shimmer})`;
        g.lineWidth = w;
        g.stroke();
      }
    };
    g.lineCap = 'round';
    disc(Math.PI, TAU);
    g.beginPath();
    g.arc(0, 0, 15.5, Math.PI * 1.08, Math.PI * 1.92);
    g.strokeStyle = 'rgba(255,226,186,0.5)';
    g.lineWidth = 2.2;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 12.5, 0, TAU);
    g.fillStyle = '#000';
    g.fill();
    g.strokeStyle = 'rgba(255,232,196,0.75)';
    g.lineWidth = 0.8;
    g.stroke();
    disc(0, Math.PI);
    g.restore();
  }
  // The Earth on its orbit (in front of the Sun's glow, behind the Sun when it passes).
  const [ex, ey] = earthPos(time);
  smallEarth(g, ex, ey, Math.max(12 * px, Rs * 0.09), px);
}

/** 0..1: how much of the Milky Way shows behind the disc (it rises as you go deeper). */
export function bandAlpha(s: GameState): number {
  return 0.25 + 0.75 * smooth((s.depth - 4) / 34);
}
