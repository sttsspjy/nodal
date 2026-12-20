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

// Value noise for the Milky Way (2D lattice, smooth interpolation).
function lattice(ix: number, iy: number, seed: number): number {
  return hash(ix * 374761393 + iy * 668265263 + seed * 1274126177);
}
function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy, seed);
  const b = lattice(ix + 1, iy, seed);
  const c = lattice(ix, iy + 1, seed);
  const d = lattice(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x: number, y: number, seed: number, oct: number): number {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  for (let o = 0; o < oct; o++) {
    v += amp * vnoise(x * f, y * f, seed + o * 17);
    f *= 2.03;
    amp *= 0.5;
  }
  return v;
}

export const BAND_W = 1280;
export const BAND_H = 800;

/**
 * The Milky Way: a soft band of light with dark dust lanes, computed per pixel (no stacked
 * low-alpha gradients, so no 8-bit blocks) and dithered so the faint gradients do not band.
 * Additive: black where there is no band. Built in slices of rows (see buildMilkyWay), so the
 * world can make it at idle before space is needed without dropping frames.
 */
interface BandBuild {
  c: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  img: ImageData;
  j: number;
  r: () => number;
  /** Along the band (u, in steps of 1/TAB_K): wobble of the centre line, width, brightness. */
  wob: Float32Array;
  wid: Float32Array;
  mid: Float32Array;
}
const TAB_K = 1024;
const TAB_U = 1.2;
let building: BandBuild | null = null;

function bandRows(b: BandBuild, rows: number): void {
  const W = BAND_W;
  const H = BAND_H;
  const d = b.img.data;
  const r = b.r;
  const ca = Math.cos(-0.42);
  const sa = Math.sin(-0.42);
  const j1 = Math.min(H, b.j + rows);
  for (let j = b.j; j < j1; j++) {
    for (let i = 0; i < W; i++) {
      // Band coordinates: u along the band, v across it (in units of the short side).
      const x = (i - W / 2) / H;
      const y = (j - H / 2) / H;
      const u = x * ca - y * sa;
      const v = x * sa + y * ca;
      const ti = Math.max(0, Math.min(b.wob.length - 2, (u + TAB_U) * TAB_K));
      const t0 = ti | 0;
      const tf = ti - t0;
      const vv = v - (b.wob[t0] + (b.wob[t0 + 1] - b.wob[t0]) * tf);
      const k = (j * W + i) * 4;
      const n = r() + r() - 1; // triangular dither, one 8-bit step
      let L = 0;
      let mid = 0;
      // Beyond about half the short side the band is below one 8-bit step: dither and specks only.
      if (vv * vv < 0.25) {
        const width = b.wid[t0] + (b.wid[t0 + 1] - b.wid[t0]) * tf;
        mid = b.mid[t0] + (b.mid[t0 + 1] - b.mid[t0]) * tf;
        const w2 = width * width;
        const core = Math.exp(-(vv * vv) / w2);
        const halo = Math.exp(-(vv * vv) / (w2 * 5));
        const cloud = fbm(u * 5.5, vv * 9, 3, 4);
        L = core * (0.35 + 0.9 * cloud * cloud) + halo * 0.18 * cloud;
        // Dust lanes: dark filaments along the middle of the band.
        const env = Math.exp(-(vv * vv) / (w2 * 0.45));
        if (env > 0.01) {
          const lane = fbm(u * 7 + 11, vv * 22, 13, 4);
          L *= Math.max(0.1, 1 - Math.max(0, lane - 0.48) * 3.2 * env);
        }
        // Brighter, warmer towards the middle of the band.
        L *= 0.55 + 0.6 * mid;
        // Fine grain: the band is made of unresolved stars, not smoke.
        L *= 0.8 + 0.4 * vnoise(i * 0.45, j * 0.45, 29);
      }
      const coreK = L > 0 ? Math.min(1, L) : 0;
      const sp = r() < 0.0035 * (0.2 + coreK) ? 30 + 60 * r() : 0;
      d[k] = Math.max(0, Math.min(255, L * (78 + 30 * mid) + n + sp));
      d[k + 1] = Math.max(0, Math.min(255, L * (86 + 14 * mid) + n + sp));
      d[k + 2] = Math.max(0, Math.min(255, L * (108 - 8 * mid) + n + sp));
      d[k + 3] = 255;
    }
  }
  b.j = j1;
}

function startBand(): BandBuild {
  const c = document.createElement('canvas');
  c.width = BAND_W;
  c.height = BAND_H;
  const g = c.getContext('2d')!;
  const N = Math.ceil(2 * TAB_U * TAB_K) + 2;
  const wob = new Float32Array(N);
  const wid = new Float32Array(N);
  const mid = new Float32Array(N);
  for (let t = 0; t < N; t++) {
    const u = t / TAB_K - TAB_U;
    wob[t] = (fbm(u * 1.6, 3.1, 5, 3) - 0.5) * 0.12;
    wid[t] = 0.12 + 0.05 * fbm(u * 2.2, 7.7, 9, 2);
    mid[t] = Math.exp(-(u * u) / 0.5);
  }
  return { c, g, img: g.createImageData(BAND_W, BAND_H), j: 0, r: rng(31), wob, wid, mid };
}

/**
 * Build some rows of the Milky Way (about `ms` milliseconds' worth). Returns true once it is
 * finished. The world calls it from idle callbacks.
 */
export function buildMilkyWay(ms = 8): boolean {
  if (band) return true;
  building ??= startBand();
  const b = building;
  const t0 = performance.now();
  while (b.j < BAND_H && performance.now() - t0 < ms) bandRows(b, 16);
  if (b.j < BAND_H) return false;
  b.g.putImageData(b.img, 0, 0);
  band = b.c;
  building = null;
  return true;
}

let standIn = false;
let blank: HTMLCanvasElement | null = null;

/** While on, milkyWay() hands out a small blank picture instead of building the real one (GPU warm-up). */
export function useBandStandIn(on: boolean): void {
  standIn = on;
  if (!on) blank = null;
}

export function milkyWay(): HTMLCanvasElement {
  if (band) return band;
  if (standIn) {
    // Same size and kind as the real one (pixels put from memory), so the GPU prepares the same path.
    if (!blank) {
      blank = document.createElement('canvas');
      blank.width = BAND_W;
      blank.height = BAND_H;
      const g = blank.getContext('2d')!;
      g.putImageData(g.createImageData(BAND_W, BAND_H), 0, 0);
    }
    return blank;
  }
  buildMilkyWay(1e9);
  return band!;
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
  // The Sun's light: a wide warm halo, then the corona hugging the limb (brighter than anything
  // on the disc, so the Sun reads as a star, not a ball).
  g.globalCompositeOperation = 'lighter';
  const far = g.createRadialGradient(0, 0, Rs * 0.9, 0, 0, Rs * 6);
  far.addColorStop(0, 'rgba(255,176,96,0.22)');
  far.addColorStop(0.2, 'rgba(255,150,70,0.07)');
  far.addColorStop(0.55, 'rgba(255,140,60,0.018)');
  far.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = far;
  g.beginPath();
  g.arc(0, 0, Rs * 6, 0, TAU);
  g.fill();
  const co = g.createRadialGradient(0, 0, Rs * 0.97, 0, 0, Rs * 2.1);
  co.addColorStop(0, 'rgba(255,236,196,0.95)');
  co.addColorStop(0.05, 'rgba(255,214,150,0.62)');
  co.addColorStop(0.16, 'rgba(255,184,110,0.26)');
  co.addColorStop(0.42, 'rgba(255,160,80,0.07)');
  co.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = co;
  g.beginPath();
  g.arc(0, 0, Rs * 2.1, 0, TAU);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  // The Sun's body under the plate: the plate draws the real surface over it, but while the plate
  // is hidden (the middle of a stage move) this is what shows, so it glows the same way.
  const body = g.createRadialGradient(-Rs * 0.08, -Rs * 0.1, 0, 0, 0, Rs);
  body.addColorStop(0, 'rgb(255,247,222)');
  body.addColorStop(0.45, 'rgb(255,222,150)');
  body.addColorStop(0.8, 'rgb(250,170,78)');
  body.addColorStop(1, 'rgb(214,108,36)');
  g.fillStyle = body;
  g.beginPath();
  g.arc(0, 0, Rs, 0, TAU);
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
  // The black hole, once it is yours: a dark shadow inside a thin photon ring, an accretion
  // disc with a hot inner edge (brighter on the side turning towards us), and the far side of
  // the disc bent over the top and under the bottom of the hole by its gravity.
  if (revealed(f.s, 'perseus')) {
    const [bx, by] = blackHoleAt(f.s);
    const k = 1 + Math.min(1, owned(f.s, 'perseus') / 10) * 0.4;
    g.save();
    g.translate(bx, by);
    g.scale(k * px, k * px);
    g.globalCompositeOperation = 'lighter';
    const lg = g.createRadialGradient(0, 0, 10, 0, 0, 70);
    lg.addColorStop(0, 'rgba(255,196,136,0.20)');
    lg.addColorStop(0.4, 'rgba(255,170,100,0.06)');
    lg.addColorStop(1, 'rgba(255,170,100,0)');
    g.fillStyle = lg;
    g.beginPath();
    g.arc(0, 0, 70, 0, TAU);
    g.fill();
    const tilt = -0.16;
    const shimmer = 0.9 + 0.1 * Math.sin(time * 1.7);
    g.lineCap = 'round';
    // The disc: rings from the hot inner edge (white-gold) out to a dim orange rim. The side
    // turning towards us (left) is brighter than the side turning away.
    const disc = (from: number, to: number, a0: number) => {
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const rr = 17 + t * 30;
        const gC = Math.round(240 - 96 * t);
        const bC = Math.round(210 - 150 * t);
        const a = (a0 * (1 - t) * (1 - t) * 0.95 + 0.035) * shimmer;
        g.lineWidth = i === 0 ? 2.7 : 3.6;
        // left half, then right half (dimmer)
        const mid = from < Math.PI ? Math.PI / 2 : Math.PI * 1.5;
        g.beginPath();
        g.ellipse(0, 0, rr, rr * 0.2, tilt, from < Math.PI ? mid : from, from < Math.PI ? to : mid);
        g.strokeStyle = `rgba(255,${gC},${bC},${a})`;
        g.stroke();
        g.beginPath();
        g.ellipse(0, 0, rr, rr * 0.2, tilt, from < Math.PI ? from : mid, from < Math.PI ? mid : to);
        g.strokeStyle = `rgba(255,${gC},${bC},${a * 0.55})`;
        g.stroke();
      }
    };
    disc(Math.PI, TAU, 0.75);
    // The lensed image of the far side: an arc over the top of the shadow, a fainter one under it.
    for (const [w, a] of [[7, 0.1], [3.2, 0.32], [1.3, 0.9]] as const) {
      g.beginPath();
      g.ellipse(0, -1.5, 18.5, 16.5, tilt * 0.4, Math.PI * 1.04, Math.PI * 1.96);
      g.strokeStyle = `rgba(255,228,184,${a * shimmer})`;
      g.lineWidth = w;
      g.stroke();
    }
    g.beginPath();
    g.ellipse(0, 1.2, 16, 13.5, tilt * 0.4, Math.PI * 0.1, Math.PI * 0.9);
    g.strokeStyle = `rgba(255,210,160,${0.32 * shimmer})`;
    g.lineWidth = 1.1;
    g.stroke();
    g.globalCompositeOperation = 'source-over';
    // The shadow and its photon ring.
    g.beginPath();
    g.arc(0, 0, 12.5, 0, TAU);
    g.fillStyle = '#000';
    g.fill();
    g.globalCompositeOperation = 'lighter';
    g.beginPath();
    g.arc(0, 0, 13.2, 0, TAU);
    g.strokeStyle = 'rgba(255,240,214,0.85)';
    g.lineWidth = 0.9;
    g.stroke();
    // The near half of the disc, in front of the shadow.
    disc(0, Math.PI, 1);
    g.globalCompositeOperation = 'source-over';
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
